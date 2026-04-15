import { Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';
import * as bankOne from '../services/bankOneService';

// ── Regulatory Dashboard ──────────────────────────────────────
export const getRegulatoryDashboard = async (req: AuthRequest, res: Response) => {
  try {
    const [kyc, aml, sar, screening, txn, trend, risk] = await Promise.all([
      query(`SELECT COUNT(*) total, COUNT(*) FILTER(WHERE kyc_status='approved') approved, COUNT(*) FILTER(WHERE kyc_status='pending') pending, COUNT(*) FILTER(WHERE kyc_status='edd_required') edd, COUNT(*) FILTER(WHERE is_pep=TRUE) pep, ROUND(COUNT(*) FILTER(WHERE kyc_status='approved')::numeric/NULLIF(COUNT(*),0)*100,1) approval_rate FROM customers`),
      query(`SELECT COUNT(*) total, COUNT(*) FILTER(WHERE status='open') open, COUNT(*) FILTER(WHERE status='closed_false_positive') fp, COUNT(*) FILTER(WHERE status='closed_sar_filed') escalated, AVG(EXTRACT(EPOCH FROM(COALESCE(resolved_at,NOW())-created_at))/3600) avg_hours FROM alerts WHERE created_at>=NOW()-INTERVAL '30 days'`),
      query(`SELECT COUNT(*) FILTER(WHERE report_type='sar' AND status='filed') sar, COUNT(*) FILTER(WHERE report_type='ctr' AND status='filed') ctr, COUNT(*) FILTER(WHERE report_type='ftr' AND status='filed') ftr, COUNT(*) FILTER(WHERE status='draft') pending, COUNT(*) FILTER(WHERE nfiu_ref IS NOT NULL) nfiu_submitted FROM reports WHERE created_at>=NOW()-INTERVAL '90 days'`),
      query(`SELECT COUNT(DISTINCT customer_id) screened, COUNT(*) FILTER(WHERE result='confirmed_match') confirmed, COUNT(*) FILTER(WHERE result='possible_match' AND reviewed_at IS NULL) pending_review FROM screening_results WHERE created_at>=NOW()-INTERVAL '30 days'`),
      query(`SELECT COUNT(*) total, COALESCE(SUM(naira_equivalent),0) volume, COUNT(*) FILTER(WHERE is_flagged=TRUE) flagged, COUNT(*) FILTER(WHERE is_ctr_eligible=TRUE) ctr_eligible FROM transactions WHERE txn_date>=NOW()-INTERVAL '30 days'`),
      query(`SELECT TO_CHAR(DATE_TRUNC('month',txn_date),'Mon YY') month, COUNT(*) count, COALESCE(SUM(naira_equivalent),0) volume, COUNT(*) FILTER(WHERE is_flagged=TRUE) flagged FROM transactions WHERE txn_date>=NOW()-INTERVAL '6 months' GROUP BY DATE_TRUNC('month',txn_date) ORDER BY 1`),
      query(`SELECT risk_rating, COUNT(*) count FROM customers GROUP BY risk_rating`),
    ]);

    const kycRate = parseFloat(kyc.rows[0].approval_rate || 0);
    const fp = parseInt(aml.rows[0].fp || 0);
    const closed = fp + parseInt(aml.rows[0].escalated || 0);
    const fpRate = closed > 0 ? (fp / closed) * 100 : 0;
    const amlScore = Math.max(0, 100 - Math.min(fpRate * 2, 30));
    const sarScore = parseInt(sar.rows[0].pending || 0) > 10 ? 80 : 100;
    const overall = Math.round(kycRate * 0.4 + amlScore * 0.35 + sarScore * 0.25);

    res.json({ success: true, data: {
      kyc: kyc.rows[0], aml: aml.rows[0], sar: sar.rows[0],
      screening: screening.rows[0], transactions: txn.rows[0],
      monthly_trend: trend.rows, risk_portfolio: risk.rows,
      compliance_score: { overall, kyc: Math.round(kycRate), aml: Math.round(amlScore), sar: sarScore, benchmark: 85, status: overall >= 85 ? 'compliant' : 'at_risk' },
    }});
  } catch (err) { console.error(err); res.status(500).json({ success: false, message: 'Dashboard failed' }); }
};

// ── BankOne Status (both APIs) ────────────────────────────────
export const getBankOneStatus = async (req: AuthRequest, res: Response) => {
  try {
    const health = await bankOne.bankOneHealthCheck();
    const sync = await query(`SELECT COUNT(*) FILTER(WHERE created_at>=NOW()-INTERVAL '24 hours') synced_today, MAX(created_at) last_sync FROM transactions WHERE counterparty_account IS NOT NULL`);
    res.json({ success: true, data: {
      health,
      sync: sync.rows[0],
      core_base_url: process.env.BANKONE_ENV === 'production' ? 'http://api.mybankone.com/BankOneWebAPI/api' : 'http://staging.mybankone.com/BankOneWebAPI/api',
      channels_base_url: process.env.BANKONE_ENV === 'production' ? 'https://api.mybankone.com/thirdpartyapiservice/apiservice' : 'https://staging.mybankone.com/thirdpartyapiservice/apiservice',
      institution_code: bankOne.BANKONE_INSTITUTION_CODE || '(not set)',
      nibss_code: bankOne.BANKONE_NIBSS_CODE || '(not set)',
      core_apis: ['Account/CreateCustomerAndAccount','Account/GetTransactions','Account/BankOneBalanceEnquiry','Account/GetActiveSavingsAccountsByCustomerID','Account/GenerateStatement','Account/UpdateAccountTier','Customer/GetByAccountNo','Customer/UpdateCustomer','Loan/GetLoansByCustomerId','Loan/GetLoanRepaymentSchedule','FixedDeposit/GetByAccountNumber','StandingOrder/GetByDebitAccountNumber','Cards/GetCustomerCards'],
      channels_apis: ['CoreTransactions/Credit','CoreTransactions/Debit','CoreTransactions/Reversal','CoreTransactions/TransactionStatusConfirmation','Transfer/NameEnquiry','Transfer/IntraBankTransfer','Cards/HotlistCustomerCard'],
    }});
  } catch (err) { res.status(500).json({ success: false, message: 'Status check failed' }); }
};

// ── Regulatory Submissions ────────────────────────────────────
export const listSubmissions = async (req: AuthRequest, res: Response) => {
  try {
    const rows = await query(`SELECT rs.*, u.full_name submitted_by_name FROM regulatory_submissions rs LEFT JOIN users u ON u.id=rs.submitted_by ORDER BY rs.created_at DESC LIMIT 100`);
    res.json({ success: true, data: rows.rows });
  } catch (err) { res.status(500).json({ success: false, message: 'Failed' }); }
};

export const createSubmission = async (req: AuthRequest, res: Response) => {
  try {
    const { regulator, report_period, report_category, notes } = req.body;
    const ref = `SUB-${new Date().getFullYear()}-${Math.floor(Math.random()*90000)+10000}`;
    const r = await query(`INSERT INTO regulatory_submissions (id,submission_ref,regulator,report_period,report_category,status,submitted_by,submitted_at,notes) VALUES ($1,$2,$3,$4,$5,'submitted',$6,NOW(),$7) RETURNING *`, [uuidv4(),ref,regulator,report_period,report_category||null,req.user!.id,notes||null]);
    res.status(201).json({ success: true, data: r.rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: 'Failed' }); }
};

// ── Audit Logs ────────────────────────────────────────────────
export const getAuditLogs = async (req: AuthRequest, res: Response) => {
  try {
    const { user_id, entity_type, action, page=1, limit=50 } = req.query;
    const offset = (Number(page)-1)*Number(limit);
    let where='WHERE 1=1'; const params: any[]=[]; let pc=1;
    if (user_id){where+=` AND al.user_id=$${pc++}`;params.push(user_id);}
    if (entity_type){where+=` AND al.entity_type=$${pc++}`;params.push(entity_type);}
    if (action){where+=` AND al.action ILIKE $${pc++}`;params.push(`%${action}%`);}
    const [cnt,rows]=await Promise.all([
      query(`SELECT COUNT(*) FROM audit_logs al ${where}`,params),
      query(`SELECT al.*,u.full_name user_name,u.role FROM audit_logs al LEFT JOIN users u ON u.id=al.user_id ${where} ORDER BY al.created_at DESC LIMIT $${pc} OFFSET $${pc+1}`,[...params,Number(limit),offset]),
    ]);
    res.json({success:true,data:rows.rows,pagination:{total:parseInt(cnt.rows[0].count),page:Number(page),limit:Number(limit)}});
  } catch(err){res.status(500).json({success:false,message:'Failed'});}
};
