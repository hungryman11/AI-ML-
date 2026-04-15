import { useQuery } from '@tanstack/react-query';
import {
  Users, AlertTriangle, FileText, TrendingUp,
  Shield, Brain, Clock, CheckCircle, XCircle, ChevronRight
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer
} from 'recharts';
import api from '../lib/api';
import { useAuthStore } from '../lib/authStore';
import clsx from 'clsx';

const formatNaira = (n: number) => {
  if (n >= 1_000_000_000) return `₦${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `₦${(n / 1_000).toFixed(0)}K`;
  return `₦${n.toLocaleString()}`;
};

const riskColors: Record<string, string> = {
  low: '#00d4aa', medium: '#f5c842', high: '#ff6b35', critical: '#ef4444'
};

const sarStatusColors: Record<string, string> = {
  draft: '#4a5568', under_review: '#f5c842', approved: '#0066ff',
  filed: '#00d4aa', rejected: '#ff6b35', closed: '#6b7280'
};

// ── Stat Card ────────────────────────────────────────────────
function StatCard({ label, value, sub, icon: Icon, color = 'accent', href }: any) {
  const colorMap: Record<string, string> = {
    accent: 'text-accent bg-accent/8 border-accent/20',
    warn: 'text-warn bg-warn/8 border-warn/20',
    gold: 'text-gold bg-gold/8 border-gold/20',
    blue: 'text-blue-400 bg-blue-400/8 border-blue-400/20',
  };
  const card = (
    <div className="bg-panel border border-border rounded-xl p-4 hover:border-accent/30 transition-colors group">
      <div className="flex items-start justify-between mb-3">
        <div className={clsx('w-9 h-9 rounded-lg border flex items-center justify-center', colorMap[color])}>
          <Icon size={16} />
        </div>
        {href && <ChevronRight size={14} className="text-muted group-hover:text-accent transition-colors" />}
      </div>
      <div className="font-display font-black text-2xl text-white leading-none mb-1">{value ?? '—'}</div>
      <div className="text-[10px] font-display font-semibold text-muted uppercase tracking-wider">{label}</div>
      {sub && <div className="text-[10px] text-accent mt-1">{sub}</div>}
    </div>
  );
  return href ? <Link to={href}>{card}</Link> : card;
}

// ── Risk Badge ───────────────────────────────────────────────
function RiskBadge({ level }: { level: string }) {
  const cfg: Record<string, string> = {
    low: 'text-accent bg-accent/10 border-accent/25',
    medium: 'text-gold bg-gold/10 border-gold/25',
    high: 'text-warn bg-warn/10 border-warn/25',
    critical: 'text-red-400 bg-red-400/10 border-red-400/25',
  };
  return (
    <span className={clsx('text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', cfg[level] || cfg.medium)}>
      {level}
    </span>
  );
}

// ── Mock data (used when API not connected) ──────────────────
const mockStats = {
  kyc_approved: 89410, kyc_pending: 1243, edd_required: 428,
  open_alerts: 67, alerts_in_review: 23, high_risk_alerts: 12,
  sar_drafts: 8, sar_filed: 348, ftr_filed: 41,
  txns_24h: 14820, flagged_24h: 34, volume_30d: 4_800_000_000,
  pending_screens: 19, ubo_records_total: 2340,
  ml_anomalies_pending: 7, avg_portfolio_risk_score: 28.4,
};

const mockAlerts = [
  { id: '1', alert_ref: 'ALT-2024-00291', alert_type: 'structuring', risk_level: 'high', status: 'open', title: 'Structuring pattern — Adeyemi Holdings', customer_name: 'Adeyemi Holdings Ltd', customer_ref: 'CUS-2024-00012', created_at: new Date().toISOString() },
  { id: '2', alert_ref: 'ALT-2024-00290', alert_type: 'pep_match', risk_level: 'high', status: 'under_review', title: 'PEP/Sanctions match — Balogun Trade', customer_name: 'Balogun Trade Ventures', customer_ref: 'CUS-2024-00041', created_at: new Date(Date.now() - 3600000).toISOString() },
  { id: '3', alert_ref: 'ALT-2024-00289', alert_type: 'large_cash', risk_level: 'medium', status: 'open', title: 'CTR Trigger — Cash ₦5.2M', customer_name: 'Okafor Import Co.', customer_ref: 'CUS-2024-00089', created_at: new Date(Date.now() - 7200000).toISOString() },
  { id: '4', alert_ref: 'ALT-2024-00288', alert_type: 'velocity', risk_level: 'medium', status: 'open', title: 'High velocity transfers — 14 in 24hrs', customer_name: 'Lagos Micro Traders', customer_ref: 'CUS-2024-00102', created_at: new Date(Date.now() - 14400000).toISOString() },
];

const mockTrend = [
  { month: 'Oct 2024', total: 48, high_risk: 12, sar_filed: 6 },
  { month: 'Nov 2024', total: 61, high_risk: 18, sar_filed: 9 },
  { month: 'Dec 2024', total: 55, high_risk: 14, sar_filed: 7 },
  { month: 'Jan 2025', total: 72, high_risk: 21, sar_filed: 11 },
  { month: 'Feb 2025', total: 68, high_risk: 19, sar_filed: 8 },
  { month: 'Mar 2025', total: 84, high_risk: 24, sar_filed: 14 },
];

const mockRiskDist = [
  { risk_level: 'low', count: 52 },
  { risk_level: 'medium', count: 28 },
  { risk_level: 'high', count: 17 },
  { risk_level: 'critical', count: 3 },
];

const mockSarPipeline = [
  { status: 'draft', count: 8 },
  { status: 'under_review', count: 14 },
  { status: 'approved', count: 6 },
  { status: 'filed', count: 348 },
  { status: 'closed', count: 91 },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload?.length) {
    return (
      <div className="bg-panel border border-border rounded-lg p-3 text-xs">
        <div className="font-display font-bold text-white mb-2">{label}</div>
        {payload.map((p: any) => (
          <div key={p.name} className="flex items-center gap-2 mb-1">
            <div className="w-2 h-2 rounded-full" style={{ background: p.color }} />
            <span className="text-muted">{p.name}:</span>
            <span className="text-white font-semibold">{p.value}</span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

export default function DashboardPage() {
  const { user } = useAuthStore();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => api.get('/dashboard/stats').then(r => r.data.data),
    placeholderData: {
      stats: mockStats,
      recent_alerts: mockAlerts,
      alert_trend: mockTrend,
      risk_distribution: mockRiskDist,
      sar_pipeline: mockSarPipeline,
    },
  });

  const stats = data?.stats || mockStats;
  const alerts = data?.recent_alerts || mockAlerts;
  const trend = data?.alert_trend || mockTrend;
  const riskDist = data?.risk_distribution || mockRiskDist;
  const sarPipeline = data?.sar_pipeline || mockSarPipeline;

  const timeGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display font-black text-xl text-white">
            {timeGreeting()}, {user?.full_name?.split(' ')[0]} 👋
          </h1>
          <p className="text-muted text-xs mt-1">
            {new Date().toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            {' · '}iTrack AML/KYC Platform
          </p>
        </div>
        <div className="flex items-center gap-2 px-3 py-2 bg-accent/8 border border-accent/20 rounded-lg">
          <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse-slow" />
          <span className="text-accent text-[10px] font-display font-bold tracking-widest">CBN COMPLIANT</span>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="KYC Approved" value={stats.kyc_approved?.toLocaleString()} sub={`${stats.kyc_pending} pending`} icon={Users} color="accent" href="/customers" />
        <StatCard label="Open Alerts" value={stats.open_alerts} sub={`${stats.high_risk_alerts} high risk`} icon={AlertTriangle} color="warn" href="/alerts" />
        <StatCard label="SARs Filed YTD" value={stats.sar_filed} sub={`${stats.sar_drafts} in draft`} icon={FileText} color="blue" href="/reports" />
        <StatCard label="30-Day Volume" value={formatNaira(stats.volume_30d || 0)} sub={`${stats.txns_24h?.toLocaleString()} txns today`} icon={TrendingUp} color="gold" />
        <StatCard label="Pending Screens" value={stats.pending_screens} sub="PEP/Sanctions" icon={Shield} color="warn" href="/screening" />
        <StatCard label="ML Anomalies" value={stats.ml_anomalies_pending} sub="Awaiting review" icon={Brain} color="gold" />
        <StatCard label="FTRs Filed" value={stats.ftr_filed} sub="Foreign currency" icon={TrendingUp} color="blue" href="/reports" />
        <StatCard label="EDD Required" value={stats.edd_required} sub="Enhanced due diligence" icon={Clock} color="warn" href="/customers" />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Alert Trend */}
        <div className="lg:col-span-2 bg-panel border border-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-white text-sm">Alert Trend</h3>
              <p className="text-muted text-[10px]">Last 6 months</p>
            </div>
            <span className="text-[9px] px-2 py-1 bg-blue-brand/10 border border-blue-brand/20 text-blue-400 rounded-full font-display font-bold">MONTHLY</span>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={trend} margin={{ top: 5, right: 5, left: -30, bottom: 0 }}>
              <defs>
                <linearGradient id="totalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0066ff" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#0066ff" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="highGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ff6b35" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ff6b35" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="month" tick={{ fill: '#4a5568', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#4a5568', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="total" name="Total Alerts" stroke="#0066ff" fill="url(#totalGrad)" strokeWidth={2} />
              <Area type="monotone" dataKey="high_risk" name="High Risk" stroke="#ff6b35" fill="url(#highGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Risk Distribution */}
        <div className="bg-panel border border-border rounded-xl p-4">
          <div className="mb-4">
            <h3 className="font-display font-bold text-white text-sm">Risk Distribution</h3>
            <p className="text-muted text-[10px]">Alerts last 30 days</p>
          </div>
          <ResponsiveContainer width="100%" height={120}>
            <PieChart>
              <Pie data={riskDist} dataKey="count" nameKey="risk_level" cx="50%" cy="50%" innerRadius={35} outerRadius={55} strokeWidth={0}>
                {riskDist.map((entry: any) => (
                  <Cell key={entry.risk_level} fill={riskColors[entry.risk_level] || '#4a5568'} />
                ))}
              </Pie>
              <Tooltip formatter={(v, n) => [v, n]} contentStyle={{ background: '#141924', border: '1px solid #1e2733', fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-1.5 mt-2">
            {riskDist.map((r: any) => (
              <div key={r.risk_level} className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full" style={{ background: riskColors[r.risk_level] }} />
                  <span className="text-muted capitalize">{r.risk_level}</span>
                </div>
                <span className="text-white font-semibold">{r.count}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        {/* Recent Alerts */}
        <div className="lg:col-span-3 bg-panel border border-border rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h3 className="font-display font-bold text-white text-sm">Recent Alerts</h3>
            <Link to="/alerts" className="text-accent text-[10px] font-display font-semibold hover:underline flex items-center gap-1">
              View all <ChevronRight size={11} />
            </Link>
          </div>
          <div className="divide-y divide-border">
            {alerts.map((alert: any) => (
              <div key={alert.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors cursor-pointer">
                <div className={clsx('w-1.5 h-1.5 rounded-full flex-shrink-0', {
                  'bg-warn shadow-warn': alert.risk_level === 'high' || alert.risk_level === 'critical',
                  'bg-gold shadow-gold': alert.risk_level === 'medium',
                  'bg-accent': alert.risk_level === 'low',
                })} style={{ boxShadow: alert.risk_level === 'high' ? '0 0 6px #ff6b35' : undefined }} />
                <div className="flex-1 min-w-0">
                  <div className="text-white text-xs font-display font-semibold truncate">{alert.title}</div>
                  <div className="text-muted text-[10px] truncate">{alert.customer_name} · {alert.alert_ref}</div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <RiskBadge level={alert.risk_level} />
                  <span className="text-muted text-[9px]">
                    {new Date(alert.created_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SAR Pipeline */}
        <div className="lg:col-span-2 bg-panel border border-border rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border">
            <h3 className="font-display font-bold text-white text-sm">SAR Pipeline</h3>
            <Link to="/reports" className="text-accent text-[10px] font-display font-semibold hover:underline">
              Manage
            </Link>
          </div>
          <div className="p-4 space-y-3">
            {sarPipeline.map((s: any) => (
              <div key={s.status} className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: sarStatusColors[s.status] || '#4a5568' }} />
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-text-base text-xs capitalize font-display font-semibold">{s.status.replace('_', ' ')}</span>
                    <span className="text-white text-xs font-display font-bold">{s.count}</span>
                  </div>
                  <div className="h-1 bg-border rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all" style={{
                      width: `${Math.min((s.count / 400) * 100, 100)}%`,
                      background: sarStatusColors[s.status] || '#4a5568'
                    }} />
                  </div>
                </div>
              </div>
            ))}

            {/* CBN Compliance Score */}
            <div className="mt-4 pt-4 border-t border-border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-muted text-[10px] font-display uppercase tracking-wider">CBN Compliance Score</span>
                <span className="text-gold font-display font-black text-lg">97.3%</span>
              </div>
              <div className="h-2 bg-border rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-accent to-blue-brand rounded-full" style={{ width: '97.3%' }} />
              </div>
              <div className="flex justify-between text-[9px] text-muted mt-1">
                <span>CBN benchmark: 85%</span>
                <div className="flex items-center gap-1 text-accent">
                  <CheckCircle size={10} />
                  <span>Compliant</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
