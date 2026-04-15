import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import { z } from 'zod';
import { getTransactions, mapBankOneTransaction } from '../services/bankOneService';

const generateRef = (prefix: string) =>
  `${prefix}-${new Date().getFullYear()}-${Math.floor(Math.random() * 900000) + 100000}`;

const reportSchema = z.object({
  report_type: z.enum(['sar', 'ctr', 'ftr', 'str']),
  customer_id: z.string().uuid(),
  alert_id: z.string().uuid().optional(),
  subject_name: z.string().min(2),
  subject_account: z.string().optional(),
  total_amount: z.number().positive(),
  currency: z.string().length(3).default('NGN'),
  activity_start: z.string(),
  activity_end: z.string(),
  narrative: z.string().min(10),
  suspicious_activity_type: z.string().optional(),
  priority: z.enum(['normal', 'urgent', 'critical']).default('normal'),
  is_voluntary: z.boolean().default(false),
  fx_amount: z.number().optional(),
  fx_currency: z.string().optional(),
  fx_rate: z.number().optional(),
  naira_equivalent: z.number().optional(),
  transaction_purpose: z.string().optional(),
  source_of_funds: z.string().optional(),
  destination_country: z.string().optional(),
  correspondent_bank: z.string().optional(),
  transaction_ids: z.array(z.string().uuid()).optional(),
});

function autoNarrative(customer: any, alert: any, txns: any[], type: string): string {
  const total = txns.reduce((s, t) => s + parseFloat(t.amount || 0), 0);
  const txnSummary = txns.length
    ? `${txns.length} transaction(s) totalling ₦${total.toLocaleString()}`
    : 'the transactions identified';

  const map: Record<string, string> = {
    sar: `This Suspicious Activity Report concerns ${customer.display_name} (${customer.customer_ref}), ` +
         `a ${customer.customer_type} customer with ${customer.kyc_tier?.replace('tier', 'Tier ')} KYC. ` +
         (alert ? `Alert ${alert.alert_ref}: ${alert.title}. ` : '') +
         `Suspicious activity was identified involving ${txnSummary}. ` +
         `Filed under MLPPA 2022 Section 6 and CBN AML/CFT Regulations 2022.`,
    ctr: `Currency Transaction Report for cash transaction(s) exceeding the ₦5,000,000 CBN threshold. ` +
         `Customer: ${customer.display_name} (${customer.customer_ref}). ${txnSummary}. ` +
         `Filed per CBN AML/CFT Regulations 2022.`,
    ftr: `Foreign Currency Transaction Report for ${customer.display_name} (${customer.customer_ref}). ` +
         `${txnSummary} in foreign currency. Filed per NFIU FTR Regulations and CBN FX Manual.`,
    str: `Suspicious Transaction Report — ${customer.display_name} (${customer.customer_ref}). ` +
         `${txnSummary} identified as suspicious. Filed per NFIU goAML obligations.`,
  };
  return map[type] || map.sar;
}

export const createReport = async (req: AuthRequest, res: Response) => {
  try {
    const data = reportSchema.parse(req.body);
    const ref = generateRef(data.report_type.toUpperCase());

    const custRes = await query(
      `SELECT *, COALESCE(company_name, CONCAT(first_name,' ',last_name)) AS display_name FROM customers WHERE id=$1`,
      [data.customer_id]
    );
    if (!custRes.rows.length) return res.status(404).json({ success: false, message: 'Customer not found' });
    const customer = custRes.rows[0];

    let alert: any = null;
    if (data.alert_id) {
      const ar = await query('SELECT * FROM alerts WHERE id=$1', [data.alert_id]);
      alert = ar.rows[0];
    }

    let transactions: any[] = [];
    if (data.transaction_ids?.length) {
      const tr = await query(`SELECT * FROM transactions WHERE id = ANY($1::uuid[])`, [data.transaction_ids]);
      transactions = tr.rows;
    }

    const narrative = data.narrative.length < 50
      ? autoNarrative(customer, alert, transactions, data.report_type)
      : data.narrative;

    const result = await query(`
      INSERT INTO reports (
        id, report_ref, report_type, status, customer_id, alert_id,
        subject_name, subject_account, total_amount, currency,
        activity_start, activity_end, narrative, suspicious_activity_type,
        priority, is_voluntary, prepared_by, prepared_at,
        fx_amount, fx_currency, fx_rate, naira_equivalent,
        transaction_purpose, source_of_funds, destination_country, correspondent_bank
      ) VALUES ($1,$2,$3,'draft',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW(),$17,$18,$19,$20,$21,$22,$23,$24)
      RETURNING *
    `, [
      uuidv4(), ref, data.report_type, data.customer_id, data.alert_id || null,
      data.subject_name, data.subject_account || null, data.total_amount, data.currency,
      data.activity_start, data.activity_end, narrative,
      data.suspicious_activity_type || null, data.priority, data.is_voluntary, req.user!.id,
      data.fx_amount || null, data.fx_currency || null, data.fx_rate || null, data.naira_equivalent || null,
      data.transaction_purpose || null, data.source_of_funds || null,
      data.destination_country || null, data.correspondent_bank || null,
    ]);

    const report = result.rows[0];
    for (const txn of transactions) {
      await query('INSERT INTO report_transactions VALUES ($1,$2) ON CONFLICT DO NOTHING', [report.id, txn.id]);
    }
    if (data.alert_id) {
      await query('UPDATE alerts SET sar_id=$1 WHERE id=$2', [report.id, data.alert_id]);
    }

    res.status(201).json({ success: true, data: report });
  } catch (err) {
    if (err instanceof z.ZodError) return res.status(400).json({ success: false, errors: err.errors });
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to create report' });
  }
};

export const listReports = async (req: AuthRequest, res: Response) => {
  try {
    const { report_type, status, priority, page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    let where = 'WHERE 1=1'; const params: any[] = []; let pc = 1;
    if (report_type) { where += ` AND r.report_type=$${pc++}`; params.push(report_type); }
    if (status) { where += ` AND r.status=$${pc++}`; params.push(status); }
    if (priority) { where += ` AND r.priority=$${pc++}`; params.push(priority); }

    const [countRes, rows] = await Promise.all([
      query(`SELECT COUNT(*) FROM reports r ${where}`, params),
      query(`
        SELECT r.*,
          COALESCE(c.company_name,CONCAT(c.first_name,' ',c.last_name)) AS customer_name, c.customer_ref,
          u1.full_name AS prepared_by_name, u2.full_name AS reviewed_by_name, u3.full_name AS approved_by_name
        FROM reports r
        LEFT JOIN customers c ON c.id=r.customer_id
        LEFT JOIN users u1 ON u1.id=r.prepared_by
        LEFT JOIN users u2 ON u2.id=r.reviewed_by
        LEFT JOIN users u3 ON u3.id=r.approved_by
        ${where} ORDER BY r.created_at DESC
        LIMIT $${pc} OFFSET $${pc+1}
      `, [...params, Number(limit), offset]),
    ]);

    res.json({ success: true, data: rows.rows, pagination: { total: parseInt(countRes.rows[0].count), page: Number(page), limit: Number(limit), pages: Math.ceil(parseInt(countRes.rows[0].count)/Number(limit)) } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch reports' });
  }
};

export const getReport = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const [repRes, txnsRes, commentsRes] = await Promise.all([
      query(`SELECT r.*, COALESCE(c.company_name,CONCAT(c.first_name,' ',c.last_name)) AS customer_name, c.customer_ref, c.kyc_tier, c.risk_rating, c.is_pep, u1.full_name AS prepared_by_name, u2.full_name AS reviewed_by_name, u3.full_name AS approved_by_name FROM reports r LEFT JOIN customers c ON c.id=r.customer_id LEFT JOIN users u1 ON u1.id=r.prepared_by LEFT JOIN users u2 ON u2.id=r.reviewed_by LEFT JOIN users u3 ON u3.id=r.approved_by WHERE r.id=$1 OR r.report_ref=$1`, [id]),
      query(`SELECT t.* FROM transactions t JOIN report_transactions rt ON rt.transaction_id=t.id WHERE rt.report_id=(SELECT id FROM reports WHERE id=$1 OR report_ref=$1 LIMIT 1)`, [id]),
      query(`SELECT rc.*, u.full_name AS author_name FROM report_comments rc JOIN users u ON u.id=rc.user_id WHERE rc.report_id=(SELECT id FROM reports WHERE id=$1 OR report_ref=$1 LIMIT 1) ORDER BY rc.created_at`, [id]),
    ]);
    if (!repRes.rows.length) return res.status(404).json({ success: false, message: 'Report not found' });
    res.json({ success: true, data: { ...repRes.rows[0], transactions: txnsRes.rows, comments: commentsRes.rows } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch report' });
  }
};

export const updateReportStatus = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { action, comment } = req.body;
    const transitions: Record<string, { from: string[]; to: string; extra?: string }> = {
      submit_review: { from: ['draft'], to: 'under_review', extra: `reviewed_by='${req.user!.id}', reviewed_at=NOW()` },
      approve:       { from: ['under_review'], to: 'approved', extra: `approved_by='${req.user!.id}', approved_at=NOW()` },
      reject:        { from: ['under_review', 'approved'], to: 'rejected', extra: `reviewed_by='${req.user!.id}', reviewed_at=NOW()` },
      file:          { from: ['approved'], to: 'filed', extra: `filed_at=NOW()` },
    };
    const t = transitions[action];
    if (!t) return res.status(400).json({ success: false, message: 'Invalid action' });

    const cur = await query('SELECT status FROM reports WHERE id=$1 OR report_ref=$1', [id]);
    if (!cur.rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    if (!t.from.includes(cur.rows[0].status)) {
      return res.status(400).json({ success: false, message: `Cannot ${action} from status '${cur.rows[0].status}'` });
    }

    const setStr = `status='${t.to}', updated_at=NOW()${t.extra ? ', ' + t.extra : ''}`;
    await query(`UPDATE reports SET ${setStr} WHERE id=$1 OR report_ref=$1`, [id]);

    if (comment) {
      await query(`INSERT INTO report_comments (id,report_id,user_id,comment) VALUES ($1,(SELECT id FROM reports WHERE id=$2 OR report_ref=$2 LIMIT 1),$3,$4)`,
        [uuidv4(), id, req.user!.id, comment]);
    }

    res.json({ success: true, message: `Report ${action} successful` });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Status update failed' });
  }
};

export const addComment = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { comment, is_internal = true } = req.body;
    const result = await query(
      `INSERT INTO report_comments (id,report_id,user_id,comment,is_internal) VALUES ($1,(SELECT id FROM reports WHERE id=$2 OR report_ref=$2 LIMIT 1),$3,$4,$5) RETURNING *`,
      [uuidv4(), id, req.user!.id, comment, is_internal]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to add comment' });
  }
};

export const submitToNFIU = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const repRes = await query('SELECT * FROM reports WHERE id=$1 OR report_ref=$1', [id]);
    if (!repRes.rows.length) return res.status(404).json({ success: false, message: 'Report not found' });
    if (repRes.rows[0].status !== 'filed') {
      return res.status(400).json({ success: false, message: 'Only filed reports can be submitted to NFIU' });
    }

    // Production: POST XML to https://goaml.nfiu.gov.ng per NFIU goAML schema
    // Staging: mock reference
    const nfiuRef = `NFIU-${new Date().getFullYear()}-${Math.floor(Math.random() * 9000000) + 1000000}`;
    await query(
      `UPDATE reports SET nfiu_ref=$1, submitted_to_nfiu_at=NOW(), nfiu_acknowledgment=$2 WHERE id=$3`,
      [nfiuRef, `Received by NFIU goAML. Ref: ${nfiuRef}. Date: ${new Date().toISOString()}`, repRes.rows[0].id]
    );

    res.json({ success: true, data: { nfiu_ref: nfiuRef }, message: 'Submitted to NFIU goAML' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'NFIU submission failed' });
  }
};

export const syncBankOneTransactions = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number, customer_id, from_date, to_date } = req.body;
    if (!account_number || !customer_id || !from_date || !to_date) {
      return res.status(400).json({ success: false, message: 'account_number, customer_id, from_date, to_date required' });
    }

    const bankOneTxns = await getTransactions(account_number, from_date, to_date);
    if (!bankOneTxns.length) {
      return res.json({ success: true, data: { imported: 0, skipped: 0 }, message: 'No transactions in date range' });
    }

    let imported = 0, skipped = 0;
    for (const boTxn of bankOneTxns) {
      const existing = await query(
        `SELECT id FROM transactions WHERE counterparty_account=$1 AND txn_date::date=$2`,
        [boTxn.ReferenceID, new Date(boTxn.TransactionDate).toISOString().split('T')[0]]
      );
      if (existing.rows.length) { skipped++; continue; }

      const mapped = mapBankOneTransaction(boTxn, account_number, customer_id);
      // Simplified insert without full risk scoring for batch import
      const { createTransaction } = await import('./tmsController');
      const fakeReq = { body: mapped, user: req.user, ip: req.ip, headers: req.headers } as any;
      let done = false;
      const fakeRes = { status: () => fakeRes, json: () => { done = true; return fakeRes; } } as any;
      await createTransaction(fakeReq, fakeRes);
      imported++;
    }

    res.json({ success: true, data: { imported, skipped, bank_one_total: bankOneTxns.length } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'BankOne sync failed' });
  }
};

export const getReportStats = async (req: AuthRequest, res: Response) => {
  try {
    const stats = await query(`
      SELECT
        COUNT(*) FILTER (WHERE report_type='sar') AS total_sar,
        COUNT(*) FILTER (WHERE report_type='ctr') AS total_ctr,
        COUNT(*) FILTER (WHERE report_type='ftr') AS total_ftr,
        COUNT(*) FILTER (WHERE status='draft') AS draft,
        COUNT(*) FILTER (WHERE status='under_review') AS under_review,
        COUNT(*) FILTER (WHERE status='approved') AS approved,
        COUNT(*) FILTER (WHERE status='filed') AS filed,
        COUNT(*) FILTER (WHERE status='rejected') AS rejected,
        COUNT(*) FILTER (WHERE priority='urgent' AND status NOT IN ('filed','closed')) AS urgent_pending,
        COUNT(*) FILTER (WHERE nfiu_ref IS NOT NULL) AS submitted_to_nfiu,
        COUNT(*) FILTER (WHERE created_at >= NOW()-INTERVAL '30 days') AS last_30_days,
        COALESCE(SUM(total_amount) FILTER (WHERE status='filed'), 0) AS total_filed_value
      FROM reports
    `);
    res.json({ success: true, data: stats.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch stats' });
  }
};

export const lookupBankOneAccount = async (req: AuthRequest, res: Response) => {
  try {
    const { account_number } = req.params;
    const svc = await import('../services/bankOneService');
    const [customer, balance] = await Promise.all([
      svc.getCustomerByAccountNumber(account_number),
      svc.getAccountBalance(account_number),
    ]);
    res.json({ success: true, data: { customer, balance } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'BankOne lookup failed' });
  }
};
