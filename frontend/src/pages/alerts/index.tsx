import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Search, RefreshCw, ChevronRight, Shield, FileText, CheckCircle, ArrowUpRight } from 'lucide-react';
import { useNavigate, Routes, Route, useParams, Link } from 'react-router-dom';
import clsx from 'clsx';
import api from '../../lib/api';
import toast from 'react-hot-toast';

const fmt = (n: number) => n >= 1e6 ? `₦${(n/1e6).toFixed(1)}M` : `₦${n?.toLocaleString()}`;

function Badge({ children, v='muted' }: { children: React.ReactNode; v?: string }) {
  const s: Record<string,string> = { accent:'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25', warn:'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25', gold:'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25', blue:'text-blue-400 bg-blue-400/10 border-blue-400/25', muted:'text-[#4a5568] bg-white/5 border-white/10', red:'text-red-400 bg-red-400/10 border-red-400/25' };
  return <span className={clsx('inline-flex items-center text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', s[v]||s.muted)}>{children}</span>;
}

const riskV: Record<string,string> = { low:'accent', medium:'gold', high:'warn', critical:'red' };
const statusV: Record<string,string> = { open:'warn', under_review:'blue', escalated:'red', closed_false_positive:'muted', closed_sar_filed:'accent' };
const alertTypeIcon: Record<string,string> = { structuring:'🏗️', large_cash:'💵', pep_match:'🛡️', sanctions_match:'⛔', velocity:'⚡', rapid_movement:'🔄', unusual_pattern:'🔍', layering:'🔀', smurfing:'🐟' };

// ── Alert List ────────────────────────────────────────────────
function AlertList() {
  const navigate = useNavigate();
  const [params, setParams] = useState<any>({ page: 1, limit: 20 });
  const setP = (k: string, v: any) => setParams((p: any) => ({ ...p, [k]: v || undefined, page: 1 }));

  const { data: stats } = useQuery({ queryKey: ['tms-stats'], queryFn: () => api.get('/transactions/stats').then(r => r.data.data) });
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['alerts', params],
    queryFn: () => api.get('/alerts', { params }).then(r => r.data),
    placeholderData: (p: any) => p,
  });

  const alerts = data?.data || [];
  const pg = data?.pagination;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display font-black text-xl text-white flex items-center gap-2"><AlertTriangle size={20} className="text-[#ff6b35]" />Alerts & Case Management</h1>
          <p className="text-[#4a5568] text-xs mt-0.5">Rule-triggered + ML detected · Investigation workflows · SAR escalation</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label:'Open Alerts', value:stats?.open_alerts, color:'text-[#ff6b35]' },
          { label:'In Review', value:stats?.in_review, color:'text-blue-400' },
          { label:'Urgent (High+)', value:stats?.urgent, color:'text-red-400' },
          { label:'New Today', value:stats?.new_today, color:'text-[#f5c842]' },
        ].map(s => (
          <div key={s.label} className="bg-[#141924] border border-[#1e2733] rounded-xl p-4">
            <div className={clsx('font-display font-black text-2xl', s.color)}>{s.value ?? '—'}</div>
            <div className="text-[#4a5568] text-[10px] uppercase tracking-wider font-display mt-0.5">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { key:'status', opts:[['','All Status'],['open','Open'],['under_review','In Review'],['escalated','Escalated'],['closed_false_positive','False Positive'],['closed_sar_filed','SAR Filed']] },
          { key:'risk_level', opts:[['','All Risk'],['critical','Critical'],['high','High'],['medium','Medium'],['low','Low']] },
          { key:'alert_type', opts:[['','All Types'],['structuring','Structuring'],['large_cash','Large Cash'],['pep_match','PEP Match'],['velocity','Velocity'],['unusual_pattern','Unusual Pattern']] },
          { key:'assigned_to', opts:[['','All Alerts'],['me','Assigned to Me']] },
        ].map(f => (
          <select key={f.key} onChange={e => setP(f.key, e.target.value)}
            className="bg-[#141924] border border-[#1e2733] rounded-lg px-3 py-2 text-[#c8d5e8] text-xs focus:outline-none focus:border-[#00d4aa]">
            {f.opts.map(([v,l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        {isFetching && <RefreshCw size={14} className="text-[#4a5568] animate-spin" />}
      </div>

      {/* Alert cards */}
      <div className="space-y-2">
        {isLoading && <div className="text-center py-12 text-[#4a5568]">Loading...</div>}
        {alerts.map((a: any) => (
          <div key={a.id} onClick={() => navigate(`/alerts/${a.id}`)}
            className={clsx(
              'bg-[#141924] border rounded-xl p-4 cursor-pointer hover:border-opacity-60 transition-all group',
              a.risk_level === 'critical' ? 'border-red-400/40 hover:border-red-400/70' :
              a.risk_level === 'high' ? 'border-[#ff6b35]/30 hover:border-[#ff6b35]/60' :
              'border-[#1e2733] hover:border-[#00d4aa]/30'
            )}>
            <div className="flex items-start gap-3">
              <div className="text-lg flex-shrink-0 mt-0.5">{alertTypeIcon[a.alert_type] || '⚠️'}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-display font-bold text-white text-sm">{a.title}</span>
                  <Badge v={riskV[a.risk_level]}>{a.risk_level}</Badge>
                  <Badge v={statusV[a.status]||'muted'}>{a.status?.replace(/_/g,' ')}</Badge>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-[#4a5568] flex-wrap">
                  <span>{a.customer_name} · {a.customer_ref}</span>
                  <span>{a.alert_ref}</span>
                  {a.amount && <span>{fmt(parseFloat(a.amount))}</span>}
                  {a.assigned_to_name && <span className="text-blue-400">→ {a.assigned_to_name}</span>}
                  <span className="ml-auto">{new Date(a.created_at).toLocaleString('en-NG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</span>
                </div>
              </div>
              <ChevronRight size={14} className="text-[#4a5568] group-hover:text-[#00d4aa] flex-shrink-0 transition-colors" />
            </div>
          </div>
        ))}
        {!isLoading && alerts.length === 0 && (
          <div className="text-center py-16 border border-dashed border-[#1e2733] rounded-xl">
            <Shield size={32} className="text-[#4a5568] mx-auto mb-3" />
            <p className="text-white font-display font-bold text-sm">No alerts</p>
            <p className="text-[#4a5568] text-xs mt-1">Alerts are auto-generated when transactions trigger monitoring rules.</p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {pg && (
        <div className="flex items-center justify-between text-[10px] text-[#4a5568]">
          <span>Showing {alerts.length} of {pg.total?.toLocaleString()}</span>
          <div className="flex gap-1">
            {Array.from({ length: Math.min(pg.pages, 7) }, (_, i) => i + 1).map(p => (
              <button key={p} onClick={() => setParams((prev: any) => ({ ...prev, page: p }))}
                className={clsx('w-7 h-7 rounded text-[10px] font-display font-bold transition-colors', params.page===p?'bg-[#00d4aa] text-[#0a0d12]':'text-[#4a5568] hover:text-white')}>
                {p}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Alert Detail ──────────────────────────────────────────────
function AlertDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [note, setNote] = useState('');

  const { data: a, isLoading } = useQuery({
    queryKey: ['alert', id],
    queryFn: () => api.get(`/alerts/${id}`).then(r => r.data.data),
  });

  const { mutate: act, isPending } = useMutation({
    mutationFn: (body: any) => api.put(`/alerts/${id}`, body).then(r => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['alert', id] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      qc.invalidateQueries({ queryKey: ['tms-stats'] });
      toast.success('Alert updated');
      setNote('');
    },
    onError: () => toast.error('Action failed'),
  });

  if (isLoading) return <div className="flex justify-center py-20 text-[#4a5568]">Loading...</div>;
  if (!a) return <div className="text-center py-20 text-[#4a5568]">Alert not found</div>;

  const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between py-2 border-b border-[#1e2733] last:border-0">
      <span className="text-[#4a5568] text-[10px] uppercase tracking-wide font-display">{label}</span>
      <span className="text-white text-xs">{value || '—'}</span>
    </div>
  );

  const isOpen = ['open','under_review','escalated'].includes(a.status);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/alerts')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs transition-colors">← Back</button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-lg">{alertTypeIcon[a.alert_type]||'⚠️'}</span>
            <h1 className="font-display font-black text-lg text-white">{a.title}</h1>
            <Badge v={riskV[a.risk_level]}>{a.risk_level}</Badge>
            <Badge v={statusV[a.status]||'muted'}>{a.status?.replace(/_/g,' ')}</Badge>
          </div>
          <p className="text-[#4a5568] text-[10px] mt-0.5">{a.alert_ref} · {a.customer_name} · {a.customer_ref}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {/* Alert info */}
          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Alert Details</h3></div>
            <div className="px-5 py-3">
              <Row label="Alert Type" value={a.alert_type?.replace(/_/g,' ')} />
              <Row label="Risk Score" value={`${a.risk_score?.toFixed(0)||0}/100`} />
              <Row label="Description" value={a.description} />
              <Row label="Assigned To" value={a.assigned_to_name} />
              <Row label="Created" value={new Date(a.created_at).toLocaleString('en-NG')} />
              {a.resolution_note && <Row label="Resolution Note" value={a.resolution_note} />}
            </div>
          </div>

          {/* Linked transactions */}
          {a.transactions?.length > 0 && (
            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Linked Transactions</h3></div>
              <div className="divide-y divide-[#1e2733]">
                {a.transactions.map((t: any) => (
                  <div key={t.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#4a5568] text-[10px]">{t.txn_ref}</span>
                        <Badge v={riskV[t.risk_level]}>{t.risk_level}</Badge>
                        {t.is_ctr_eligible && <Badge v="gold">CTR</Badge>}
                      </div>
                      <div className="text-white font-display font-bold text-xs mt-0.5">
                        ₦{parseFloat(t.naira_equivalent||t.amount).toLocaleString()} · {t.txn_type?.replace('_',' ')}
                      </div>
                    </div>
                    <Link to={`/transactions/${t.id}`} className="text-[#4a5568] hover:text-[#00d4aa] transition-colors">
                      <ArrowUpRight size={14} />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          {isOpen && (
            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Case Actions</h3></div>
              <div className="px-5 py-4 space-y-3">
                <textarea
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  rows={2}
                  placeholder="Add resolution note..."
                  className="w-full bg-[#0a0d12] border border-[#1e2733] rounded-lg px-3 py-2 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa] resize-none"
                />
                <div className="flex flex-wrap gap-2">
                  {[
                    { action:'assign', label:'Take Case', color:'bg-blue-400/10 border-blue-400/30 text-blue-400 hover:bg-blue-400/20', icon: <CheckCircle size={12} /> },
                    { action:'escalate', label:'Escalate', color:'bg-[#ff6b35]/10 border-[#ff6b35]/30 text-[#ff6b35] hover:bg-[#ff6b35]/20', icon: <ArrowUpRight size={12} /> },
                    { action:'close_fp', label:'Close — False Positive', color:'bg-[#4a5568]/20 border-[#4a5568]/30 text-[#4a5568] hover:bg-[#4a5568]/30', icon: null },
                    { action:'file_sar', label:'Close & File SAR', color:'bg-[#00d4aa]/10 border-[#00d4aa]/30 text-[#00d4aa] hover:bg-[#00d4aa]/20', icon: <FileText size={12} /> },
                  ].map(btn => (
                    <button key={btn.action}
                      onClick={() => act({ action: btn.action, resolution_note: note })}
                      disabled={isPending}
                      className={clsx('flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-display font-bold transition-colors disabled:opacity-50', btn.color)}>
                      {btn.icon}{btn.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Customer</h3></div>
            <div className="px-5 py-4">
              <Row label="Name" value={a.customer_name} />
              <Row label="Ref" value={a.customer_ref} />
              <Row label="KYC Tier" value={a.kyc_tier?.replace('tier','Tier ')} />
              <Row label="Risk Rating" value={<Badge v={riskV[a.customer_risk]}>{a.customer_risk}</Badge>} />
              <Row label="Is PEP" value={a.is_pep ? <Badge v="warn">Yes</Badge> : 'No'} />
              <div className="pt-2">
                <Link to={`/customers/${a.customer_id}`} className="text-[#00d4aa] text-xs hover:underline flex items-center gap-1">
                  View Customer Profile <ArrowUpRight size={11} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AlertsPage() {
  return (
    <Routes>
      <Route index element={<AlertList />} />
      <Route path=":id" element={<AlertDetail />} />
    </Routes>
  );
}
