import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';

const generateRef = (prefix: string) =>
  `${prefix}-${new Date().getFullYear()}-${Math.floor(Math.random() * 900000) + 100000}`;

// ── Fuzzy name similarity (trigram-style, no external deps) ──
function nameSimilarity(a: string, b: string): number {
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const na = normalize(a);
  const nb = normalize(b);
  if (na === nb) return 100;

  // Token overlap
  const tokensA = new Set(na.split(/\s+/));
  const tokensB = new Set(nb.split(/\s+/));
  const intersection = [...tokensA].filter(t => tokensB.has(t));
  const tokenScore = (intersection.length * 2) / (tokensA.size + tokensB.size) * 100;

  // Character-level bigrams
  const bigrams = (s: string) => {
    const bg = new Set<string>();
    for (let i = 0; i < s.length - 1; i++) bg.add(s.slice(i, i + 2));
    return bg;
  };
  const bgA = bigrams(na.replace(/\s/g, ''));
  const bgB = bigrams(nb.replace(/\s/g, ''));
  const bgInter = [...bgA].filter(b => bgB.has(b));
  const bigramScore = bgA.size + bgB.size > 0 ? (bgInter.length * 2) / (bgA.size + bgB.size) * 100 : 0;

  return Math.max(tokenScore, bigramScore);
}

// ── Screen a name against watchlist ──────────────────────────
async function screenName(name: string, customerId?: string): Promise<any[]> {
  const results: any[] = [];

  // Use PostgreSQL trigram similarity for DB-level matching
  const watchlistRes = await query(`
    SELECT id, entry_name, aliases, list_type, list_source, date_of_birth,
           nationality, category, designation_date
    FROM watchlist_entries
    WHERE is_active = TRUE
      AND (
        similarity(entry_name, $1) > 0.3
        OR EXISTS (
          SELECT 1 FROM unnest(aliases) alias WHERE similarity(alias, $1) > 0.3
        )
      )
    ORDER BY similarity(entry_name, $1) DESC
    LIMIT 20
  `, [name]);

  for (const entry of watchlistRes.rows) {
    // Compute match score
    let score = nameSimilarity(name, entry.entry_name);

    // Check aliases too
    if (entry.aliases) {
      for (const alias of entry.aliases) {
        const aliasScore = nameSimilarity(name, alias);
        if (aliasScore > score) score = aliasScore;
      }
    }

    if (score >= 70) {
      const result = score >= 90 ? 'confirmed_match' : 'possible_match';
      const screenRef = generateRef('SCR');

      const screenRes = await query(`
        INSERT INTO screening_results (
          id, screen_ref, customer_id, watchlist_id, result,
          match_score, matched_name, matched_field, list_type
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT DO NOTHING
        RETURNING *
      `, [
        uuidv4(), screenRef, customerId || null, entry.id,
        result, Math.round(score), entry.entry_name, 'name', entry.list_type,
      ]);

      results.push({
        ...screenRes.rows[0],
        entry_name: entry.entry_name,
        list_type: entry.list_type,
        list_source: entry.list_source,
        category: entry.category,
        designation_date: entry.designation_date,
      });
    }
  }

  return results;
}

// ── SCREEN CUSTOMER ───────────────────────────────────────────
export const screenCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const custRes = await query(`
      SELECT id, customer_type, first_name, last_name, company_name,
             bvn, nin, date_of_birth
      FROM customers WHERE id = $1 OR customer_ref = $1
    `, [id]);

    if (!custRes.rows.length) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const c = custRes.rows[0];
    const displayName = c.customer_type === 'corporate'
      ? c.company_name
      : `${c.first_name} ${c.last_name}`;

    const matches = await screenName(displayName, c.id);

    // If confirmed match — update customer flags
    const hasConfirmed = matches.some(m => m.result === 'confirmed_match');
    const hasPEP = matches.some(m => m.list_type === 'pep');
    const hasSanctions = matches.some(m => ['ofac','un','eu','cbn','interpol','giaba'].includes(m.list_type));

    if (hasConfirmed) {
      await query(`
        UPDATE customers SET
          is_pep = CASE WHEN $1 THEN TRUE ELSE is_pep END,
          is_sanctioned = CASE WHEN $2 THEN TRUE ELSE is_sanctioned END,
          risk_rating = 'high',
          updated_at = NOW()
        WHERE id = $3
      `, [hasPEP, hasSanctions, c.id]);

      // Create alert for confirmed match
      if (hasSanctions) {
        await query(`
          INSERT INTO alerts (id, alert_ref, customer_id, alert_type, status, risk_level, risk_score, title, description)
          VALUES ($1,$2,$3,'sanctions_match','open','critical',95,$4,$5)
        `, [
          uuidv4(), generateRef('ALT'), c.id,
          `SANCTIONS MATCH: ${displayName} — confirmed watchlist hit`,
          `Confirmed sanctions match during screening. Immediate review required.`,
        ]);
      } else if (hasPEP) {
        await query(`
          INSERT INTO alerts (id, alert_ref, customer_id, alert_type, status, risk_level, risk_score, title, description)
          VALUES ($1,$2,$3,'pep_match','open','high',75,$4,$5)
        `, [
          uuidv4(), generateRef('ALT'), c.id,
          `PEP MATCH: ${displayName} — politically exposed person identified`,
          `PEP match detected during screening. Enhanced due diligence required.`,
        ]);
      }
    }

    res.json({
      success: true,
      data: {
        customer_id: c.id,
        name_screened: displayName,
        matches_found: matches.length,
        confirmed_matches: matches.filter(m => m.result === 'confirmed_match').length,
        possible_matches: matches.filter(m => m.result === 'possible_match').length,
        is_pep: hasPEP && hasConfirmed,
        is_sanctioned: hasSanctions && hasConfirmed,
        results: matches,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Screening failed' });
  }
};

// ── LIST SCREENING RESULTS ─────────────────────────────────────
export const listScreeningResults = async (req: AuthRequest, res: Response) => {
  try {
    const { result, list_type, reviewed, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    let where = 'WHERE 1=1'; const params: any[] = []; let pc = 1;

    if (result) { where += ` AND sr.result = $${pc++}`; params.push(result); }
    if (list_type) { where += ` AND sr.list_type = $${pc++}`; params.push(list_type); }
    if (reviewed === 'false') { where += ` AND sr.reviewed_at IS NULL`; }
    if (reviewed === 'true') { where += ` AND sr.reviewed_at IS NOT NULL`; }

    const [countRes, rows] = await Promise.all([
      query(`SELECT COUNT(*) FROM screening_results sr ${where}`, params),
      query(`
        SELECT sr.*,
          COALESCE(c.company_name, CONCAT(c.first_name,' ',c.last_name)) AS customer_name,
          c.customer_ref, c.is_pep, c.is_sanctioned,
          w.entry_name AS watchlist_name, w.list_source, w.category,
          u.full_name AS reviewed_by_name
        FROM screening_results sr
        LEFT JOIN customers c ON c.id = sr.customer_id
        LEFT JOIN watchlist_entries w ON w.id = sr.watchlist_id
        LEFT JOIN users u ON u.id = sr.reviewed_by
        ${where}
        ORDER BY sr.created_at DESC
        LIMIT $${pc} OFFSET $${pc + 1}
      `, [...params, Number(limit), offset]),
    ]);

    res.json({
      success: true, data: rows.rows,
      pagination: {
        total: parseInt(countRes.rows[0].count), page: Number(page),
        limit: Number(limit), pages: Math.ceil(parseInt(countRes.rows[0].count) / Number(limit)),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch screening results' });
  }
};

// ── REVIEW SCREENING RESULT ───────────────────────────────────
export const reviewScreeningResult = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { is_false_positive, review_notes } = req.body;

    const result = await query(`
      UPDATE screening_results SET
        reviewed_by = $1, reviewed_at = NOW(),
        is_false_positive = $2, review_notes = $3,
        result = CASE WHEN $2 THEN 'cleared' ELSE result END
      WHERE id = $4 RETURNING *
    `, [req.user!.id, !!is_false_positive, review_notes || null, id]);

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Result not found' });

    // If cleared, update customer
    if (is_false_positive) {
      await query(`
        UPDATE customers SET
          is_pep = FALSE, is_sanctioned = FALSE,
          risk_rating = 'low', updated_at = NOW()
        WHERE id = (SELECT customer_id FROM screening_results WHERE id = $1)
      `, [id]);
    }

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Review failed' });
  }
};

// ── BATCH SCREEN ALL CUSTOMERS ────────────────────────────────
export const batchScreen = async (req: AuthRequest, res: Response) => {
  try {
    // Get unscreened customers (no screening result in last 30 days)
    const custRes = await query(`
      SELECT c.id, c.customer_type, c.first_name, c.last_name, c.company_name
      FROM customers c
      WHERE c.kyc_status = 'approved'
        AND NOT EXISTS (
          SELECT 1 FROM screening_results sr
          WHERE sr.customer_id = c.id
            AND sr.created_at >= NOW() - INTERVAL '30 days'
        )
      LIMIT 50
    `);

    const results = { screened: 0, matches: 0, errors: 0 };

    for (const c of custRes.rows) {
      try {
        const name = c.customer_type === 'corporate'
          ? c.company_name
          : `${c.first_name} ${c.last_name}`;
        const matches = await screenName(name, c.id);
        results.screened++;
        results.matches += matches.filter(m => m.result !== 'no_match').length;
      } catch {
        results.errors++;
      }
    }

    res.json({ success: true, data: results, message: `Batch screening complete: ${results.screened} customers screened` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Batch screening failed' });
  }
};

// ── WATCHLIST MANAGEMENT ──────────────────────────────────────
export const listWatchlist = async (req: AuthRequest, res: Response) => {
  try {
    const { list_type, search, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    let where = 'WHERE is_active = TRUE'; const params: any[] = []; let pc = 1;

    if (list_type) { where += ` AND list_type = $${pc++}`; params.push(list_type); }
    if (search) { where += ` AND entry_name ILIKE $${pc++}`; params.push(`%${search}%`); }

    const [countRes, rows] = await Promise.all([
      query(`SELECT COUNT(*) FROM watchlist_entries ${where}`, params),
      query(`SELECT * FROM watchlist_entries ${where} ORDER BY entry_name LIMIT $${pc} OFFSET $${pc + 1}`,
        [...params, Number(limit), offset]),
    ]);

    res.json({
      success: true, data: rows.rows,
      pagination: { total: parseInt(countRes.rows[0].count), page: Number(page), limit: Number(limit) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch watchlist' });
  }
};

export const addWatchlistEntry = async (req: AuthRequest, res: Response) => {
  try {
    const { list_type, list_source, entry_name, aliases, date_of_birth, nationality, category, designation_date } = req.body;

    if (!list_type || !entry_name) {
      return res.status(400).json({ success: false, message: 'list_type and entry_name required' });
    }

    const result = await query(`
      INSERT INTO watchlist_entries (id, list_type, list_source, entry_name, aliases, date_of_birth, nationality, category, designation_date)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *
    `, [uuidv4(), list_type, list_source || null, entry_name, aliases || null, date_of_birth || null, nationality || null, category || null, designation_date || null]);

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add entry' });
  }
};

// ── SCREENING STATS ───────────────────────────────────────────
export const getScreeningStats = async (req: AuthRequest, res: Response) => {
  try {
    const stats = await query(`
      SELECT
        COUNT(*) AS total_screenings,
        COUNT(*) FILTER (WHERE result = 'confirmed_match') AS confirmed_matches,
        COUNT(*) FILTER (WHERE result = 'possible_match') AS possible_matches,
        COUNT(*) FILTER (WHERE result = 'cleared') AS cleared,
        COUNT(*) FILTER (WHERE result = 'possible_match' AND reviewed_at IS NULL) AS pending_review,
        COUNT(*) FILTER (WHERE list_type = 'pep') AS pep_hits,
        COUNT(*) FILTER (WHERE list_type = 'ofac') AS ofac_hits,
        COUNT(*) FILTER (WHERE list_type = 'un') AS un_hits,
        COUNT(*) FILTER (WHERE list_type = 'cbn') AS cbn_hits,
        COUNT(*) FILTER (WHERE is_false_positive = TRUE) AS false_positives,
        COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '24 hours') AS screened_today
      FROM screening_results
    `);

    const watchlistCount = await query(`
      SELECT list_type, COUNT(*) as count
      FROM watchlist_entries WHERE is_active = TRUE
      GROUP BY list_type ORDER BY list_type
    `);

    res.json({ success: true, data: { ...stats.rows[0], watchlist_counts: watchlistCount.rows } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
};

// ── PEP RECORDS ───────────────────────────────────────────────
export const addPEPRecord = async (req: AuthRequest, res: Response) => {
  try {
    const { customer_id, pep_type, position, organisation, country, start_date, end_date, is_current, source } = req.body;

    const result = await query(`
      INSERT INTO pep_records (id, customer_id, pep_type, position, organisation, country, start_date, end_date, is_current, source, verified_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *
    `, [uuidv4(), customer_id, pep_type || 'domestic', position, organisation, country || 'NGA',
      start_date || null, end_date || null, is_current !== false, source || null, req.user!.id]);

    // Flag customer as PEP
    await query('UPDATE customers SET is_pep = TRUE, risk_rating = \'high\', updated_at = NOW() WHERE id = $1', [customer_id]);

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add PEP record' });
  }
};
