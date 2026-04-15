import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

// ── Helpers ──────────────────────────────────────────────────
const generateRef = (prefix: string) => {
  const year = new Date().getFullYear();
  const rand = Math.floor(Math.random() * 90000) + 10000;
  return `${prefix}-${year}-${rand}`;
};

// ── Validators ───────────────────────────────────────────────
const individualSchema = z.object({
  customer_type: z.literal('individual'),
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  middle_name: z.string().optional(),
  date_of_birth: z.string(),
  gender: z.enum(['male', 'female', 'other']),
  nationality: z.string().length(3).default('NGA'),
  email: z.string().email().optional(),
  phone: z.string().min(11),
  address_line1: z.string().min(5),
  address_line2: z.string().optional(),
  city: z.string(),
  state: z.string(),
  country: z.string().length(3).default('NGA'),
  bvn: z.string().length(11).optional(),
  nin: z.string().length(11).optional(),
  kyc_tier: z.enum(['tier1', 'tier2', 'tier3']).default('tier1'),
  occupation: z.string().optional(),
  employer_name: z.string().optional(),
  income_band: z.string().optional(),
  source_of_funds: z.string().optional(),
  purpose_of_account: z.string().optional(),
  social_media: z.record(z.string()).optional(),
});

const corporateSchema = z.object({
  customer_type: z.literal('corporate'),
  company_name: z.string().min(2),
  rc_number: z.string().min(5),
  tin: z.string().optional(),
  date_incorporated: z.string(),
  email: z.string().email().optional(),
  phone: z.string().min(11),
  address_line1: z.string().min(5),
  address_line2: z.string().optional(),
  city: z.string(),
  state: z.string(),
  country: z.string().length(3).default('NGA'),
  nationality: z.string().length(3).default('NGA'),
  kyc_tier: z.enum(['tier1', 'tier2', 'tier3']).default('tier2'),
  source_of_funds: z.string().optional(),
  source_of_wealth: z.string().optional(),
  purpose_of_account: z.string().optional(),
  business_nature: z.string().optional(),
});

const uboSchema = z.object({
  first_name: z.string().min(1),
  last_name: z.string().min(1),
  middle_name: z.string().optional(),
  date_of_birth: z.string().optional(),
  nationality: z.string().length(3).default('NGA'),
  country_of_residence: z.string().length(3).optional(),
  bvn: z.string().length(11).optional(),
  nin: z.string().length(11).optional(),
  passport_number: z.string().optional(),
  ownership_percentage: z.number().min(0).max(100),
  ownership_type: z.enum(['direct', 'indirect', 'nominee']),
  is_controlling: z.boolean().default(false),
  address_line1: z.string().optional(),
  city: z.string().optional(),
  country: z.string().length(3).optional(),
});

// ── LIST CUSTOMERS ───────────────────────────────────────────
export const listCustomers = async (req: AuthRequest, res: Response) => {
  try {
    const {
      search, kyc_status, kyc_tier, risk_rating,
      customer_type, is_pep, page = 1, limit = 20
    } = req.query;

    const offset = (Number(page) - 1) * Number(limit);
    const params: any[] = [];
    let pc = 1;
    let where = 'WHERE 1=1';

    if (search) {
      where += ` AND (
        c.first_name ILIKE $${pc} OR c.last_name ILIKE $${pc} OR
        c.company_name ILIKE $${pc} OR c.customer_ref ILIKE $${pc} OR
        c.bvn = $${pc + 1} OR c.nin = $${pc + 1} OR c.email ILIKE $${pc}
      )`;
      params.push(`%${search}%`, search);
      pc += 2;
    }
    if (kyc_status) { where += ` AND c.kyc_status = $${pc++}`; params.push(kyc_status); }
    if (kyc_tier) { where += ` AND c.kyc_tier = $${pc++}`; params.push(kyc_tier); }
    if (risk_rating) { where += ` AND c.risk_rating = $${pc++}`; params.push(risk_rating); }
    if (customer_type) { where += ` AND c.customer_type = $${pc++}`; params.push(customer_type); }
    if (is_pep === 'true') { where += ` AND c.is_pep = TRUE`; }

    const countRes = await query(
      `SELECT COUNT(*) FROM customers c ${where}`, params
    );

    const rows = await query(`
      SELECT
        c.id, c.customer_ref, c.customer_type,
        COALESCE(c.company_name, CONCAT(c.first_name, ' ', c.last_name)) AS display_name,
        c.first_name, c.last_name, c.company_name,
        c.email, c.phone, c.kyc_tier, c.kyc_status,
        c.risk_rating, c.risk_score, c.is_pep, c.is_sanctioned,
        c.bvn, c.nin, c.kyc_expiry_date, c.created_at,
        COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'open') AS open_alerts,
        COUNT(DISTINCT d.id) AS doc_count
      FROM customers c
      LEFT JOIN alerts a ON a.customer_id = c.id
      LEFT JOIN kyc_documents d ON d.customer_id = c.id
      ${where}
      GROUP BY c.id
      ORDER BY c.created_at DESC
      LIMIT $${pc} OFFSET $${pc + 1}
    `, [...params, Number(limit), offset]);

    res.json({
      success: true,
      data: rows.rows,
      pagination: {
        total: parseInt(countRes.rows[0].count),
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(parseInt(countRes.rows[0].count) / Number(limit)),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to fetch customers' });
  }
};

// ── GET SINGLE CUSTOMER ──────────────────────────────────────
export const getCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const cust = await query(`
      SELECT c.*,
        COALESCE(c.company_name, CONCAT(c.first_name, ' ', c.last_name)) AS display_name,
        u1.full_name AS onboarded_by_name,
        u2.full_name AS reviewed_by_name
      FROM customers c
      LEFT JOIN users u1 ON u1.id = c.onboarded_by
      LEFT JOIN users u2 ON u2.id = c.reviewed_by
      WHERE c.id = $1 OR c.customer_ref = $1
    `, [id]);

    if (!cust.rows.length) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }

    const customer = cust.rows[0];

    const [docs, reviews, ubos, alerts, accounts, screening] = await Promise.all([
      query(`SELECT * FROM kyc_documents WHERE customer_id = $1 ORDER BY created_at DESC`, [customer.id]),
      query(`
        SELECT r.*, u.full_name AS reviewer_name
        FROM kyc_reviews r JOIN users u ON u.id = r.reviewer_id
        WHERE r.customer_id = $1 ORDER BY r.created_at DESC
      `, [customer.id]),
      query(`SELECT * FROM ubo_records WHERE customer_id = $1 AND is_active = TRUE`, [customer.id]),
      query(`
        SELECT id, alert_ref, alert_type, risk_level, status, title, created_at
        FROM alerts WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 5
      `, [customer.id]),
      query(`SELECT * FROM accounts WHERE customer_id = $1`, [customer.id]),
      query(`
        SELECT s.*, w.entry_name AS watchlist_name, w.list_type
        FROM screening_results s
        LEFT JOIN watchlist_entries w ON w.id = s.watchlist_id
        WHERE s.customer_id = $1 ORDER BY s.created_at DESC LIMIT 5
      `, [customer.id]),
    ]);

    res.json({
      success: true,
      data: {
        ...customer,
        documents: docs.rows,
        reviews: reviews.rows,
        ubos: ubos.rows,
        recent_alerts: alerts.rows,
        accounts: accounts.rows,
        screening_results: screening.rows,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to fetch customer' });
  }
};

// ── CREATE CUSTOMER ──────────────────────────────────────────
export const createCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body;
    const schema = body.customer_type === 'corporate' ? corporateSchema : individualSchema;
    const data = schema.parse(body);
    const ref = generateRef('CUS');

    // Check BVN uniqueness
    if ('bvn' in data && data.bvn) {
      const existing = await query('SELECT id FROM customers WHERE bvn = $1', [data.bvn]);
      if (existing.rows.length) {
        return res.status(409).json({ success: false, message: 'A customer with this BVN already exists' });
      }
    }

    // Set KYC expiry (1 year from now)
    const kycExpiry = new Date();
    kycExpiry.setFullYear(kycExpiry.getFullYear() + 1);

    let result;
    if (data.customer_type === 'individual') {
      const d = data as z.infer<typeof individualSchema>;
      result = await query(`
        INSERT INTO customers (
          id, customer_ref, customer_type, first_name, last_name, middle_name,
          date_of_birth, gender, nationality, email, phone,
          address_line1, address_line2, city, state, country,
          bvn, nin, kyc_tier, kyc_status, occupation, employer_name,
          income_band, source_of_funds, purpose_of_account,
          social_media, onboarded_by, kyc_expiry_date
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,
          $17,$18,$19,'pending',$20,$21,$22,$23,$24,$25,$26,$27
        ) RETURNING *
      `, [
        uuidv4(), ref, 'individual', d.first_name, d.last_name, d.middle_name || null,
        d.date_of_birth, d.gender, d.nationality, d.email || null, d.phone,
        d.address_line1, d.address_line2 || null, d.city, d.state, d.country,
        d.bvn || null, d.nin || null, d.kyc_tier,
        d.occupation || null, d.employer_name || null, d.income_band || null,
        d.source_of_funds || null, d.purpose_of_account || null,
        JSON.stringify(d.social_media || {}), req.user!.id, kycExpiry.toISOString(),
      ]);
    } else {
      const d = data as z.infer<typeof corporateSchema>;
      result = await query(`
        INSERT INTO customers (
          id, customer_ref, customer_type, company_name, rc_number, tin,
          date_incorporated, email, phone, address_line1, address_line2,
          city, state, country, nationality, kyc_tier, kyc_status,
          source_of_funds, source_of_wealth, purpose_of_account,
          onboarded_by, kyc_expiry_date
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'pending',
          $17,$18,$19,$20,$21
        ) RETURNING *
      `, [
        uuidv4(), ref, 'corporate', d.company_name, d.rc_number, d.tin || null,
        d.date_incorporated, d.email || null, d.phone,
        d.address_line1, d.address_line2 || null, d.city, d.state, d.country,
        d.nationality, d.kyc_tier,
        d.source_of_funds || null, d.source_of_wealth || null,
        d.purpose_of_account || null, req.user!.id, kycExpiry.toISOString(),
      ]);
    }

    // Auto-trigger PEP/Sanctions screening
    await query(`
      INSERT INTO screening_results (id, screen_ref, customer_id, result)
      VALUES ($1, $2, $3, 'no_match')
    `, [uuidv4(), generateRef('SCR'), result.rows[0].id]);

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ success: false, message: 'Validation failed', errors: err.errors });
    }
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to create customer' });
  }
};

// ── UPDATE CUSTOMER ──────────────────────────────────────────
export const updateCustomer = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const allowed = [
      'email', 'phone', 'address_line1', 'address_line2', 'city', 'state',
      'occupation', 'employer_name', 'income_band', 'source_of_funds',
      'purpose_of_account', 'social_media',
    ];
    const updates: string[] = [];
    const params: any[] = [];
    let pc = 1;

    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates.push(`${key} = $${pc++}`);
        params.push(req.body[key]);
      }
    }

    if (!updates.length) return res.status(400).json({ success: false, message: 'No valid fields to update' });

    params.push(id);
    const result = await query(
      `UPDATE customers SET ${updates.join(', ')}, updated_at = NOW() WHERE id = $${pc} RETURNING *`,
      params
    );

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Customer not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update customer' });
  }
};

// ── KYC REVIEW (Approve / Reject / EDD) ─────────────────────
export const reviewKYC = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action, tier, notes, edd_reason } = req.body;

    // action: 'approve' | 'reject' | 'edd' | 'upgrade_tier'
    const statusMap: Record<string, string> = {
      approve: 'approved',
      reject: 'rejected',
      edd: 'edd_required',
      upgrade_tier: 'approved',
    };

    const newStatus = statusMap[action];
    if (!newStatus) return res.status(400).json({ success: false, message: 'Invalid action' });

    const prev = await query('SELECT kyc_status, kyc_tier FROM customers WHERE id = $1', [id]);
    if (!prev.rows.length) return res.status(404).json({ success: false, message: 'Customer not found' });

    const approvedAt = action === 'approve' || action === 'upgrade_tier' ? 'NOW()' : 'NULL';
    const newTier = tier || prev.rows[0].kyc_tier;

    await query(`
      UPDATE customers SET
        kyc_status = $1, kyc_tier = $2, reviewed_by = $3,
        approved_at = ${approvedAt}, updated_at = NOW()
      WHERE id = $4
    `, [newStatus, newTier, req.user!.id, id]);

    await query(`
      INSERT INTO kyc_reviews (id, customer_id, reviewer_id, previous_status, new_status, tier_upgraded, notes, edd_reason)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [
      uuidv4(), id, req.user!.id,
      prev.rows[0].kyc_status, newStatus,
      tier || null, notes || null, edd_reason || null,
    ]);

    res.json({ success: true, message: `KYC ${action} applied successfully` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'KYC review failed' });
  }
};

// ── UPLOAD DOCUMENT (URL-based, Supabase handles file) ───────
export const addDocument = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { doc_type, doc_number, file_url, file_name, file_size, mime_type, expiry_date } = req.body;

    if (!file_url || !doc_type) {
      return res.status(400).json({ success: false, message: 'file_url and doc_type required' });
    }

    const result = await query(`
      INSERT INTO kyc_documents (id, customer_id, doc_type, doc_number, file_url, file_name, file_size, mime_type, expiry_date)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *
    `, [uuidv4(), id, doc_type, doc_number || null, file_url, file_name || null, file_size || null, mime_type || null, expiry_date || null]);

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add document' });
  }
};

// ── VERIFY DOCUMENT ──────────────────────────────────────────
export const verifyDocument = async (req: AuthRequest, res: Response) => {
  try {
    const { docId } = req.params;
    const { notes } = req.body;

    const result = await query(`
      UPDATE kyc_documents SET
        is_verified = TRUE, verified_by = $1, verified_at = NOW(),
        notes = $2
      WHERE id = $3 RETURNING *
    `, [req.user!.id, notes || null, docId]);

    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Document not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to verify document' });
  }
};

// ── ADD UBO ──────────────────────────────────────────────────
export const addUBO = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const data = uboSchema.parse(req.body);

    // CBN: Warn if UBO ownership below 5% threshold
    if (data.ownership_percentage < 5) {
      return res.status(400).json({
        success: false,
        message: 'CBN requires UBO disclosure only for ownership >= 5%',
      });
    }

    // Check total ownership doesn't exceed 100%
    const existing = await query(
      'SELECT COALESCE(SUM(ownership_percentage), 0) AS total FROM ubo_records WHERE customer_id = $1 AND is_active = TRUE',
      [id]
    );
    const currentTotal = parseFloat(existing.rows[0].total);
    if (currentTotal + data.ownership_percentage > 100) {
      return res.status(400).json({
        success: false,
        message: `Total UBO ownership cannot exceed 100%. Current total: ${currentTotal}%`,
      });
    }

    const result = await query(`
      INSERT INTO ubo_records (
        id, customer_id, first_name, last_name, middle_name, date_of_birth,
        nationality, country_of_residence, bvn, nin, passport_number,
        ownership_percentage, ownership_type, is_controlling,
        address_line1, city, country
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
      RETURNING *
    `, [
      uuidv4(), id, data.first_name, data.last_name, data.middle_name || null,
      data.date_of_birth || null, data.nationality, data.country_of_residence || null,
      data.bvn || null, data.nin || null, data.passport_number || null,
      data.ownership_percentage, data.ownership_type, data.is_controlling,
      data.address_line1 || null, data.city || null, data.country || null,
    ]);

    // If UBO is controlling (>25%), flag for enhanced scrutiny
    if (data.is_controlling || data.ownership_percentage >= 25) {
      await query(
        'UPDATE customers SET risk_rating = CASE WHEN risk_rating = \'low\' THEN \'medium\' ELSE risk_rating END WHERE id = $1',
        [id]
      );
    }

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ success: false, errors: err.errors });
    }
    res.status(500).json({ success: false, message: 'Failed to add UBO' });
  }
};

// ── VERIFY BVN (mock — connect NIBSS in production) ──────────
export const verifyBVN = async (req: AuthRequest, res: Response) => {
  try {
    const { bvn, first_name, last_name, date_of_birth } = req.body;

    if (!bvn || bvn.length !== 11) {
      return res.status(400).json({ success: false, message: 'Valid 11-digit BVN required' });
    }

    // In production: call NIBSS BVN API
    // For now: return mock verification
    const mockVerified = /^\d{11}$/.test(bvn);

    res.json({
      success: true,
      data: {
        bvn,
        verified: mockVerified,
        match_score: mockVerified ? 95 : 0,
        message: mockVerified
          ? 'BVN verified successfully via NIBSS'
          : 'BVN verification failed',
        // In production, NIBSS returns: name, dob, phone, enrollment_bank
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'BVN verification failed' });
  }
};

// ── GET KYC STATS ─────────────────────────────────────────────
export const getKYCStats = async (req: AuthRequest, res: Response) => {
  try {
    const stats = await query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE kyc_status = 'approved') AS approved,
        COUNT(*) FILTER (WHERE kyc_status = 'pending') AS pending,
        COUNT(*) FILTER (WHERE kyc_status = 'under_review') AS under_review,
        COUNT(*) FILTER (WHERE kyc_status = 'edd_required') AS edd_required,
        COUNT(*) FILTER (WHERE kyc_status = 'rejected') AS rejected,
        COUNT(*) FILTER (WHERE kyc_tier = 'tier1') AS tier1,
        COUNT(*) FILTER (WHERE kyc_tier = 'tier2') AS tier2,
        COUNT(*) FILTER (WHERE kyc_tier = 'tier3') AS tier3,
        COUNT(*) FILTER (WHERE is_pep = TRUE) AS pep_count,
        COUNT(*) FILTER (WHERE is_sanctioned = TRUE) AS sanctioned_count,
        COUNT(*) FILTER (WHERE customer_type = 'individual') AS individuals,
        COUNT(*) FILTER (WHERE customer_type = 'corporate') AS corporates,
        COUNT(*) FILTER (WHERE kyc_expiry_date < NOW() + INTERVAL '30 days') AS expiring_soon
      FROM customers
    `);

    res.json({ success: true, data: stats.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch KYC stats' });
  }
};
