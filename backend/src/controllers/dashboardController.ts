import { Response } from 'express';
import { query } from '../config/db';
import { AuthRequest } from '../middleware/auth';

export const getDashboardStats = async (req: AuthRequest, res: Response) => {
  try {
    const stats = await query('SELECT * FROM v_dashboard_stats');

    const recentAlerts = await query(`
      SELECT a.id, a.alert_ref, a.alert_type, a.risk_level, a.status, a.title,
             a.created_at,
             COALESCE(c.company_name, CONCAT(c.first_name, ' ', c.last_name)) AS customer_name,
             c.customer_ref
      FROM alerts a
      LEFT JOIN customers c ON c.id = a.customer_id
      ORDER BY a.created_at DESC
      LIMIT 10
    `);

    const recentTransactions = await query(`
      SELECT t.id, t.txn_ref, t.txn_type, t.amount, t.currency, t.status,
             t.risk_level, t.is_flagged, t.txn_date,
             COALESCE(c.company_name, CONCAT(c.first_name, ' ', c.last_name)) AS customer_name
      FROM transactions t
      LEFT JOIN customers c ON c.id = t.customer_id
      ORDER BY t.txn_date DESC
      LIMIT 10
    `);

    // Monthly alert trend (last 6 months)
    const alertTrend = await query(`
      SELECT
        TO_CHAR(DATE_TRUNC('month', created_at), 'Mon YYYY') AS month,
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE risk_level = 'high' OR risk_level = 'critical') AS high_risk,
        COUNT(*) FILTER (WHERE status = 'closed_sar_filed') AS sar_filed
      FROM alerts
      WHERE created_at >= NOW() - INTERVAL '6 months'
      GROUP BY DATE_TRUNC('month', created_at)
      ORDER BY DATE_TRUNC('month', created_at)
    `);

    // Risk distribution
    const riskDistribution = await query(`
      SELECT risk_level, COUNT(*) AS count
      FROM alerts
      WHERE created_at >= NOW() - INTERVAL '30 days'
      GROUP BY risk_level
    `);

    // SAR pipeline
    const sarPipeline = await query(`
      SELECT status, COUNT(*) AS count
      FROM reports
      WHERE report_type IN ('sar', 'str')
      GROUP BY status
    `);

    // KYC breakdown
    const kycBreakdown = await query(`
      SELECT kyc_tier, kyc_status, COUNT(*) AS count
      FROM customers
      GROUP BY kyc_tier, kyc_status
      ORDER BY kyc_tier, kyc_status
    `);

    res.json({
      success: true,
      data: {
        stats: stats.rows[0],
        recent_alerts: recentAlerts.rows,
        recent_transactions: recentTransactions.rows,
        alert_trend: alertTrend.rows,
        risk_distribution: riskDistribution.rows,
        sar_pipeline: sarPipeline.rows,
        kyc_breakdown: kycBreakdown.rows,
      },
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard stats' });
  }
};

export const getSystemHealth = async (req: AuthRequest, res: Response) => {
  try {
    const dbCheck = await query('SELECT NOW() AS db_time');
    res.json({
      success: true,
      data: {
        status: 'healthy',
        db: 'connected',
        db_time: dbCheck.rows[0].db_time,
        version: '3.4.0',
        environment: process.env.NODE_ENV,
      },
    });
  } catch (error) {
    res.status(503).json({ success: false, message: 'System health check failed' });
  }
};
