import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';

const txnSchema = z.object({
  account_id: z.string().uuid().optional(),
  customer_id: z.string().uuid(),
  txn_type: z.enum(['credit','debit','transfer','cash_deposit','cash_withdrawal','wire_transfer','fx']),
  amount: z.number().positive(),
  currency: z.string().length(3).default('NGN'),
  naira_equivalent: z.number().positive().optional(),
  counterparty_name: z.string().optional(),
  counterparty_account: z.string().optional(),
  counterparty_bank: z.string().optional(),
  counterparty_country: z.string().length(3).optional(),
  narration: z.string().optional(),
  channel: z.string().optional(),
  branch_code: z.string().optional(),
  txn_date: z.string().optional(),
});

const generateRef = (prefix: string) =>
  `${prefix}-${new Date().getFullYear()}-${Math.floor(Math.random()*900000)+100000}`;

// ── Risk Scoring Engine ───────────────────────────────────────
async function scoreTransaction(txn: any): Promise<{ score: number; risk_level: string; flags: string[] }> {
  let score = 0;
  const flags: string[] = [];
  const amount = txn.naira_equivalent || txn.amount;

  // Amount thresholds
  if (amount >= 50_000_000) { score += 40; flags.push('very_large_amount'); }
  else if (amount >= 10_000_000) { score += 25; flags.push('large_amount'); }
  else if (amount >= 5_000_000) { score += 15; flags.push('ctr_threshold'); }

  // Cash transactions
  if (['cash_deposit','cash_withdrawal'].includes(txn.txn_type)) {
    score += 10; flags.push('cash_transaction');
  }

  // Wire transfers
  if (txn.txn_type === 'wire_transfer') { score += 10; flags.push('wire_transfer'); }

  // High-risk countries (FATF blacklist/greylist)
  const highRisk = ['IR','KP','SY','MM','YE','LY','SO','SD'];
  if (txn.counterparty_country && highRisk.includes(txn.counterparty_country)) {
    score += 35; flags.push('high_risk_jurisdiction');
  }

  // Round number (structuring signal)
  if (amount % 1_000_000 === 0 && amount >= 1_000_000) {
    score += 5; flags.push('round_amount');
  }

  // Customer risk
  try {
    const cust = await query('SELECT risk_rating, is_pep FROM customers WHERE id = $1', [txn.customer_id]);
    if (cust.rows.length) {
      const c = cust.rows[0];
      if (c.risk_rating === 'high') { score += 20; flags.push('high_risk_customer'); }
      else if (c.risk_rating === 'medium') { score += 10; }
      if (c.is_pep) { score += 15; flags.push('pep_customer'); }
    }
  } catch {}

  // Velocity check (last 24h)
  try {
    const vel = await query(
      `SELECT COUNT(*) as cnt, COALESCE(SUM(amount),0) as total
       FROM transactions WHERE customer_id=$1 AND txn_date >= NOW()-INTERVAL '24 hours'`,
      [txn.customer_id]
    );
    const { cnt, total } = vel.rows[0];
    if (parseInt(cnt) > 10) { score += 20; flags.push('high_velocity'); }
    if (parseFloat(total) + amount > 20_000_000) { score += 15; flags.push('daily_aggregate_breach'); }
  } catch {}

  const risk_level = score >= 70 ? 'critical' : score >= 50 ? 'high' : score >= 30 ? 'medium' : 'low';
  return { score: Math.min(score, 100), risk_level, flags };
}

// ── Rule Engine ───────────────────────────────────────────────
async function runRules(txnId: string, txn: any, scoring: any) {
  const rules = await query('SELECT * FROM monitoring_rules WHERE is_active=TRUE AND rule_engine=\'rule_based\'');
  const nairaAmt = txn.naira_equivalent || txn.amount;
  const alerts: any[] = [];

  for (const rule of rules.rows) {
    const p = rule.parameters;
    let triggered = false;
    let title = '';

    switch (rule.alert_type) {
      case 'large_cash':
        if (nairaAmt >= (p.threshold || 5_000_000) && p.transaction_types?.includes(txn.txn_type)) {
          triggered = true; title = `CTR: Cash transaction of ₦${(nairaAmt/1e6).toFixed(1)}M`;
        }
        break;

      case 'structuring':
        // Check for multiple transactions just below threshold
        const strRes = await query(
          `SELECT COUNT(*) as cnt FROM transactions
           WHERE customer_id=$1 AND amount BETWEEN $2 AND $3
           AND txn_date >= NOW()-INTERVAL '${p.window_hours || 48} hours'
           AND id != $4`,
          [txn.customer_id, (p.threshold||4_900_000)*0.8, p.threshold||4_900_000, txnId]
        );
        if (parseInt(strRes.rows[0].cnt) >= (p.min_count||3)-1 && nairaAmt < (p.threshold||4_900_000)) {
          triggered = true; title = `Potential structuring — ${strRes.rows[0].cnt} sub-threshold txns`;
        }
        break;

      case 'velocity':
        const velRes = await query(
          `SELECT COUNT(*) as cnt FROM transactions
           WHERE customer_id=$1 AND txn_type='transfer'
           AND txn_date >= NOW()-INTERVAL '${p.window_hours||24} hours'`,
          [txn.customer_id]
        );
        if (parseInt(velRes.rows[0].cnt) >= (p.max_count||10)) {
          triggered = true; title = `High velocity: ${velRes.rows[0].cnt} transfers in ${p.window_hours}hrs`;
        }
        break;

      case 'unusual_pattern':
        if (p.applies_to_pep) {
          const pepRes = await query('SELECT is_pep FROM customers WHERE id=$1', [txn.customer_id]);
          if (pepRes.rows[0]?.is_pep && nairaAmt >= (p.threshold||2_000_000)) {
            triggered = true; title = `PEP high-value transaction: ₦${(nairaAmt/1e6).toFixed(1)}M`;
          }
        }
        if (p.high_risk_countries?.includes(txn.counterparty_country)) {
          triggered = true; title = `Wire to high-risk jurisdiction: ${txn.counterparty_country}`;
        }
        break;
    }

    if (triggered) {
      alerts.push({
        rule_id: rule.id,
        alert_type: rule.alert_type,
        risk_level: scoring.risk_level,
        risk_score: scoring.score,
        title,
        description: `Rule: ${rule.name}. Transaction: ${txnId}`,
      });
    }
  }

  // Auto-flag if high/critical from scoring
  if (scoring.risk_level === 'critical' || scoring.risk_level === 'high') {
    if (!alerts.length) {
      alerts.push({
        rule_id: null,
        alert_type: 'unusual_pattern',
        risk_level: scoring.risk_level,
        risk_score: scoring.score,
        title: `Risk score ${scoring.score}/100 — Flags: ${scoring.flags.join(', ')}`,
        description: `Auto-flagged by risk engine`,
      });
    }
  }

  return alerts;
}

// ── CREATE TRANSACTION ────────────────────────────────────────
export const createTransaction = async (req: AuthRequest, res: Response) => {
  try {
    const data = txnSchema.parse(req.body);
    const ref = generateRef('TXN');
    const nairaEq = data.naira_equivalent || data.amount;
    const isCTR = ['cash_deposit','cash_withdrawal'].includes(data.txn_type) && nairaEq >= 5_000_000;

    const scoring = await scoreTransaction({ ...data, naira_equivalent: nairaEq });
    const isFlagged = scoring.risk_level === 'high' || scoring.risk_level === 'critical';

    const result = await query(`
      INSERT INTO transactions (
        id,txn_ref,account_id,customer_id,txn_type,amount,currency,naira_equivalent,
        status,risk_level,risk_score,counterparty_name,counterparty_account,
        counterparty_bank,counterparty_country,narration,channel,branch_code,
        is_flagged,is_ctr_eligible,flagged_at,txn_date
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'completed',$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
      RETURNING *
    `, [
      uuidv4(), ref, data.account_id||null, data.customer_id,
      data.txn_type, data.amount, data.currency, nairaEq,
      scoring.risk_level, scoring.score,
      data.counterparty_name||null, data.counterparty_account||null,
      data.counterparty_bank||null, data.counterparty_country||null,
      data.narration||null, data.channel||null, data.branch_code||null,
      isFlagged, isCTR,
      isFlagged ? new Date() : null,
      data.txn_date ? new Date(data.txn_date) : new Date(),
    ]);

    const txn = result.rows[0];

    // Run rule engine and create alerts
    const alertDefs = await runRules(txn.id, { ...data, naira_equivalent: nairaEq }, scoring);
    const createdAlerts = [];
    for (const a of alertDefs) {
      const alertRef = generateRef('ALT');
      const alertResult = await query(`
        INSERT INTO alerts (id,alert_ref,customer_id,transaction_id,rule_id,alert_type,
          status,risk_level,risk_score,title,description)
        VALUES ($1,$2,$3,$4,$5,$6,'open',$7,$8,$9,$10) RETURNING id,alert_ref,alert_type,risk_level,title
      `, [uuidv4(),alertRef,data.customer_id,txn.id,a.rule_id,a.alert_type,a.risk_level,a.risk_score,a.title,a.description]);
      await query('INSERT INTO alert_transactions VALUES ($1,$2)', [alertResult.rows[0].id, txn.id]);
      createdAlerts.push(alertResult.rows[0]);
    }

    // Auto-create CTR draft
    if (isCTR) {
      await query(`
        INSERT INTO reports (id,report_ref,report_type,status,customer_id,alert_id,
          subject_name,total_amount,currency,narrative,prepared_by)
        VALUES ($1,$2,'ctr','draft',$3,NULL,'Pending',$4,$5,$6,$7)
      `, [
        uuidv4(), generateRef('CTR'), data.customer_id,
        nairaEq, data.currency,
        `Auto-generated CTR for ${data.txn_type} of ₦${(nairaEq/1e6).toFixed(2)}M. Reference: ${ref}`,
        req.user!.id,
      ]);
    }

    res.status(201).json({
      success: true,
      data: { transaction: txn, risk: scoring, alerts: createdAlerts, ctr_triggered: isCTR },
    });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ success: false, errors: err.errors });
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to process transaction' });
  }
};

// ── LIST TRANSACTIONS ─────────────────────────────────────────
export const listTransactions = async (req: AuthRequest, res: Response) => {
  try {
    const { search, txn_type, risk_level, status, is_flagged, customer_id, page=1, limit=20 } = req.query;
    const offset = (Number(page)-1)*Number(limit);
    let where = 'WHERE 1=1'; const params: any[] = []; let pc = 1;

    if (search) { where += ` AND (t.txn_ref ILIKE $${pc} OR t.counterparty_name ILIKE $${pc} OR t.narration ILIKE $${pc})`; params.push(`%${search}%`); pc++; }
    if (txn_type) { where += ` AND t.txn_type=$${pc++}`; params.push(txn_type); }
    if (risk_level) { where += ` AND t.risk_level=$${pc++}`; params.push(risk_level); }
    if (status) { where += ` AND t.status=$${pc++}`; params.push(status); }
    if (is_flagged === 'true') { where += ` AND t.is_flagged=TRUE`; }
    if (customer_id) { where += ` AND t.customer_id=$${pc++}`; params.push(customer_id); }

    const [countRes, rows] = await Promise.all([
      query(`SELECT COUNT(*) FROM transactions t ${where}`, params),
      query(`
        SELECT t.*,
          COALESCE(c.company_name, CONCAT(c.first_name,' ',c.last_name)) AS customer_name,
          c.customer_ref
        FROM transactions t
        LEFT JOIN customers c ON c.id=t.customer_id
        ${where}
        ORDER BY t.txn_date DESC
        LIMIT $${pc} OFFSET $${pc+1}
      `, [...params, Number(limit), offset]),
    ]);

    res.json({
      success: true, data: rows.rows,
      pagination: { total: parseInt(countRes.rows[0].count), page: Number(page), limit: Number(limit), pages: Math.ceil(parseInt(countRes.rows[0].count)/Number(limit)) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch transactions' });
  }
};

// ── GET TRANSACTION ───────────────────────────────────────────
export const getTransaction = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [txnRes, alertsRes] = await Promise.all([
      query(`
        SELECT t.*,
          COALESCE(c.company_name,CONCAT(c.first_name,' ',c.last_name)) AS customer_name,
          c.customer_ref, c.kyc_tier, c.risk_rating AS customer_risk
        FROM transactions t LEFT JOIN customers c ON c.id=t.customer_id
        WHERE t.id=$1 OR t.txn_ref=$1
      `, [id]),
      query(`
        SELECT a.id,a.alert_ref,a.alert_type,a.risk_level,a.status,a.title,a.created_at
        FROM alerts a
        JOIN alert_transactions at2 ON at2.alert_id=a.id
        WHERE at2.transaction_id=(SELECT id FROM transactions WHERE id=$1 OR txn_ref=$1 LIMIT 1)
      `, [id]),
    ]);
    if (!txnRes.rows.length) return res.status(404).json({ success: false, message: 'Transaction not found' });
    res.json({ success: true, data: { ...txnRes.rows[0], alerts: alertsRes.rows } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch transaction' });
  }
};

// ── LIST ALERTS ───────────────────────────────────────────────
export const listAlerts = async (req: AuthRequest, res: Response) => {
  try {
    const { status, risk_level, alert_type, assigned_to, page=1, limit=20 } = req.query;
    const offset = (Number(page)-1)*Number(limit);
    let where = 'WHERE 1=1'; const params: any[] = []; let pc = 1;

    if (status) { where += ` AND a.status=$${pc++}`; params.push(status); }
    if (risk_level) { where += ` AND a.risk_level=$${pc++}`; params.push(risk_level); }
    if (alert_type) { where += ` AND a.alert_type=$${pc++}`; params.push(alert_type); }
    if (assigned_to === 'me') { where += ` AND a.assigned_to=$${pc++}`; params.push(req.user!.id); }

    const [countRes, rows] = await Promise.all([
      query(`SELECT COUNT(*) FROM alerts a ${where}`, params),
      query(`
        SELECT a.*,
          COALESCE(c.company_name,CONCAT(c.first_name,' ',c.last_name)) AS customer_name,
          c.customer_ref, u.full_name AS assigned_to_name,
          t.txn_ref, t.amount, t.txn_type
        FROM alerts a
        LEFT JOIN customers c ON c.id=a.customer_id
        LEFT JOIN users u ON u.id=a.assigned_to
        LEFT JOIN transactions t ON t.id=a.transaction_id
        ${where}
        ORDER BY a.created_at DESC
        LIMIT $${pc} OFFSET $${pc+1}
      `, [...params, Number(limit), offset]),
    ]);

    res.json({
      success: true, data: rows.rows,
      pagination: { total: parseInt(countRes.rows[0].count), page: Number(page), limit: Number(limit), pages: Math.ceil(parseInt(countRes.rows[0].count)/Number(limit)) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch alerts' });
  }
};

// ── GET ALERT ─────────────────────────────────────────────────
export const getAlert = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [alertRes, txnsRes] = await Promise.all([
      query(`
        SELECT a.*,
          COALESCE(c.company_name,CONCAT(c.first_name,' ',c.last_name)) AS customer_name,
          c.customer_ref, c.kyc_tier, c.risk_rating AS customer_risk, c.is_pep,
          u1.full_name AS assigned_to_name, u2.full_name AS resolved_by_name
        FROM alerts a
        LEFT JOIN customers c ON c.id=a.customer_id
        LEFT JOIN users u1 ON u1.id=a.assigned_to
        LEFT JOIN users u2 ON u2.id=a.resolved_by
        WHERE a.id=$1 OR a.alert_ref=$1
      `, [id]),
      query(`
        SELECT t.* FROM transactions t
        JOIN alert_transactions at2 ON at2.transaction_id=t.id
        WHERE at2.alert_id=(SELECT id FROM alerts WHERE id=$1 OR alert_ref=$1 LIMIT 1)
      `, [id]),
    ]);
    if (!alertRes.rows.length) return res.status(404).json({ success: false, message: 'Alert not found' });
    res.json({ success: true, data: { ...alertRes.rows[0], transactions: txnsRes.rows } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch alert' });
  }
};

// ── UPDATE ALERT ──────────────────────────────────────────────
export const updateAlert = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action, resolution_note, assigned_to } = req.body;

    const statusMap: Record<string, string> = {
      assign: 'under_review',
      escalate: 'escalated',
      close_fp: 'closed_false_positive',
      file_sar: 'closed_sar_filed',
    };

    const updates: string[] = ['updated_at=NOW()'];
    const params: any[] = [];
    let pc = 1;

    if (action && statusMap[action]) {
      updates.push(`status=$${pc++}`); params.push(statusMap[action]);
      if (action === 'assign') { updates.push(`assigned_to=$${pc++}`, `assigned_at=NOW()`); params.push(assigned_to || req.user!.id); }
      if (['close_fp','file_sar'].includes(action)) {
        updates.push(`resolved_by=$${pc++}`, `resolved_at=NOW()`); params.push(req.user!.id);
      }
    }
    if (resolution_note) { updates.push(`resolution_note=$${pc++}`); params.push(resolution_note); }

    params.push(id);
    const result = await query(`UPDATE alerts SET ${updates.join(',')} WHERE id=$${pc} RETURNING *`, params);
    if (!result.rows.length) return res.status(404).json({ success: false, message: 'Alert not found' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update alert' });
  }
};

// ── TMS STATS ─────────────────────────────────────────────────
export const getTMSStats = async (req: AuthRequest, res: Response) => {
  try {
    const [txnStats, alertStats] = await Promise.all([
      query(`
        SELECT
          COUNT(*) AS total_today,
          COUNT(*) FILTER (WHERE is_flagged=TRUE) AS flagged_today,
          COUNT(*) FILTER (WHERE is_ctr_eligible=TRUE) AS ctr_today,
          COALESCE(SUM(naira_equivalent),0) AS volume_today,
          COUNT(*) FILTER (WHERE risk_level='high') AS high_risk_today,
          COUNT(*) FILTER (WHERE risk_level='critical') AS critical_today
        FROM transactions WHERE txn_date>=NOW()-INTERVAL '24 hours'
      `),
      query(`
        SELECT
          COUNT(*) FILTER (WHERE status='open') AS open_alerts,
          COUNT(*) FILTER (WHERE status='under_review') AS in_review,
          COUNT(*) FILTER (WHERE risk_level IN ('high','critical') AND status='open') AS urgent,
          COUNT(*) FILTER (WHERE created_at>=NOW()-INTERVAL '24 hours') AS new_today
        FROM alerts
      `),
    ]);
    res.json({ success: true, data: { ...txnStats.rows[0], ...alertStats.rows[0] } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch TMS stats' });
  }
};
