import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, RefreshCw, AlertTriangle, TrendingUp, ChevronRight, Plus, X } from 'lucide-react';
import { useNavigate, Routes, Route, useParams } from 'react-router-dom';
import clsx from 'clsx';
import api from '../../lib/api';
import toast from 'react-hot-toast';

const fmt = (n: number) => n >= 1e9 ? `₦${(n/1e9).toFixed(1)}B` : n >= 1e6 ? `₦${(n/1e6).toFixed(1)}M` : n >= 1e3 ? `₦${(n/1e3).toFixed(0)}K` : `₦${n?.toLocaleString()}`;

function Badge({ children, v='muted' }: { children: React.ReactNode; v?: string }) {
  const s: Record<string,string> = { accent:'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25', warn:'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25', gold:'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25', blue:'text-blue-400 bg-blue-400/10 border-blue-400/25', muted:'text-[#4a5568] bg-white/5 border-white/10', red:'text-red-400 bg-red-400/10 border-red-400/25' };
  return <span className={clsx('inline-flex items-center text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', s[v]||s.muted)}>{children}</span>;
}

function StatCard({ label, value, sub, color='text-white' }: any) {
  return (
    <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-4">
      <div className={clsx('font-display font-black text-2xl', color)}>{value ?? '—'}</div>
      <div className="text-[#4a5568] text-[10px] uppercase tracking-wider font-display mt-0.5">{label}</div>
      {sub && <div className="text-[10px] text-[#4a5568] mt-0.5">{sub}</div>}
    </div>
  );
}

const riskV: Record<string,string> = { low:'accent', medium:'gold', high:'warn', critical:'red' };
const statusV: Record<string,string> = { completed:'accent', flagged:'warn', pending:'gold', blocked:'red' };
const typeColors: Record<string,string> = { cash_deposit:'text-[#00d4aa]', cash_withdrawal:'text-[#ff6b35]', transfer:'text-blue-400', wire_transfer:'text-[#f5c842]', credit:'text-[#00d4aa]', debit:'text-[#ff6b35]', fx:'text-purple-400' };

// ── New Transaction Modal ─────────────────────────────────────
function NewTxnModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<any>({ currency: 'NGN', txn_type: 'transfer' });
  const set = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));

  const { mutate, isPending } = useMutation({
    mutationFn: (d: any) => api.post('/transactions', d).then(r => r.data),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['tms-stats'] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      const { alerts, ctr_triggered, risk } = data.data;
      if (alerts.length) toast.error(`⚠ ${alerts.length} alert(s) generated — Risk: ${risk.risk_level}`);
      else toast.success(`Transaction processed — Risk: ${risk.risk_level}`);
      if (ctr_triggered) toast(`📋 CTR auto-drafted — cash ≥ ₦5M`, { icon: '📋' });
      onClose();
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Failed'),
  });

  const inp = 'w-full bg-[#0a0d12] border border-[#1e2733] rounded-lg px-3 py-2 text-white text-xs focus:outline-none focus:border-[#00d4aa] transition-colors';
  const lbl = 'block text-[10px] font-display font-bold text-[#c8d5e8] uppercase tracking-wider mb-1';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-lg shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
          <div>
            <h2 className="font-display font-bold text-white text-sm">Record Transaction</h2>
            <p className="text-[#4a5568] text-[10px]">Auto risk-scored · Rules engine applied</p>
          </div>
          <button onClick={onClose} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-3 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Customer ID *</label><input className={inp} placeholder="UUID or CUS-..." onChange={e => set('customer_id', e.target.value)} /></div>
            <div><label className={lbl}>Type *</label>
              <select className={inp} value={form.txn_type} onChange={e => set('txn_type', e.target.value)}>
                {['credit','debit','transfer','cash_deposit','cash_withdrawal','wire_transfer','fx'].map(t => <option key={t} value={t}>{t.replace('_',' ')}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Amount (NGN) *</label><input type="number" className={inp} placeholder="5000000" onChange={e => set('amount', parseFloat(e.target.value))} /></div>
            <div><label className={lbl}>Channel</label>
              <select className={inp} onChange={e => set('channel', e.target.value)}>
                <option value="">Select</option>
                {['mobile','web','branch','atm','pos','swift'].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Counterparty Name</label><input className={inp} placeholder="Recipient name" onChange={e => set('counterparty_name', e.target.value)} /></div>
            <div><label className={lbl}>Counterparty Bank</label><input className={inp} placeholder="GTBank" onChange={e => set('counterparty_bank', e.target.value)} /></div>
          </div>
          <div><label className={lbl}>Counterparty Country</label>
            <select className={inp} onChange={e => set('counterparty_country', e.target.value)}>
              <option value="">Nigeria (default)</option>
              {[['GHA','Ghana'],['GBR','UK'],['USA','USA'],['CN','China'],['IR','Iran (High Risk)'],['KP','N. Korea (High Risk)']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div><label className={lbl}>Narration</label><input className={inp} placeholder="Payment for services..." onChange={e => set('narration', e.target.value)} /></div>
          <div className="p-2 bg-[#00d4aa]/5 border border-[#00d4aa]/20 rounded-lg">
            <p className="text-[#00d4aa] text-[10px]">💡 CBN auto-CTR: cash transactions ≥ ₦5M are auto-drafted. High-risk scoring triggers alerts.</p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
          <button onClick={onClose} className="px-4 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] transition-colors">Cancel</button>
          <button onClick={() => mutate(form)} disabled={isPending || !form.customer_id || !form.amount}
            className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs disabled:opacity-50 transition-colors">
            {isPending ? <RefreshCw size={13} className="animate-spin" /> : null}
            Process Transaction
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Transaction List ──────────────────────────────────────────
function TransactionList() {
  const navigate = useNavigate();
  const [showNew, setShowNew] = useState(false);
  const [params, setParams] = useState<any>({ page: 1, limit: 20 });
  const setP = (k: string, v: any) => setParams((p: any) => ({ ...p, [k]: v || undefined, page: 1 }));

  const { data: stats } = useQuery({ queryKey: ['tms-stats'], queryFn: () => api.get('/transactions/stats').then(r => r.data.data), staleTime: 30000 });
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['transactions', params],
    queryFn: () => api.get('/transactions', { params }).then(r => r.data),
    placeholderData: (p: any) => p,
  });

  const txns = data?.data || [];
  const pg = data?.pagination;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display font-black text-xl text-white">Transaction Monitoring</h1>
          <p className="text-[#4a5568] text-xs mt-0.5">Real-time TMS · Rule engine · ML scoring · Auto CTR</p>
        </div>
        <button onClick={() => setShowNew(true)} className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors">
          <Plus size={14} /> Record Transaction
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <StatCard label="Txns Today" value={parseInt(stats?.total_today||0).toLocaleString()} color="text-white" />
        <StatCard label="Volume Today" value={fmt(parseFloat(stats?.volume_today||0))} color="text-[#00d4aa]" />
        <StatCard label="Flagged" value={stats?.flagged_today} color="text-[#ff6b35]" />
        <StatCard label="CTR Triggered" value={stats?.ctr_today} color="text-[#f5c842]" />
        <StatCard label="Open Alerts" value={stats?.open_alerts} color="text-[#ff6b35]" />
        <StatCard label="Urgent Alerts" value={stats?.urgent} color="text-red-400" />
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4a5568]" />
          <input className="w-full bg-[#141924] border border-[#1e2733] rounded-lg pl-8 pr-3 py-2 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa]"
            placeholder="Search ref, counterparty, narration..."
            onChange={e => setP('search', e.target.value)} />
        </div>
        {[
          { key:'txn_type', opts:[['','All Types'],['cash_deposit','Cash Deposit'],['cash_withdrawal','Cash Withdrawal'],['transfer','Transfer'],['wire_transfer','Wire Transfer'],['fx','FX']] },
          { key:'risk_level', opts:[['','All Risk'],['low','Low'],['medium','Medium'],['high','High'],['critical','Critical']] },
          { key:'is_flagged', opts:[['','All'],['true','Flagged Only']] },
        ].map(f => (
          <select key={f.key} onChange={e => setP(f.key, e.target.value)}
            className="bg-[#141924] border border-[#1e2733] rounded-lg px-3 py-2 text-[#c8d5e8] text-xs focus:outline-none focus:border-[#00d4aa]">
            {f.opts.map(([v,l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        {isFetching && <RefreshCw size={14} className="text-[#4a5568] animate-spin" />}
      </div>

      {/* Table */}
      <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#1e2733] bg-[#0a0d12]/40">
                {['Reference','Customer','Type','Amount','Risk','Status','CTR','Date',''].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-display font-bold text-[#4a5568] text-[10px] tracking-wider uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2733]">
              {isLoading && <tr><td colSpan={9} className="py-12 text-center text-[#4a5568]">Loading...</td></tr>}
              {txns.map((t: any) => (
                <tr key={t.id} onClick={() => navigate(`/transactions/${t.id}`)}
                  className="hover:bg-white/[0.02] cursor-pointer group transition-colors">
                  <td className="px-4 py-3 font-mono text-[#4a5568] text-[10px]">{t.txn_ref}</td>
                  <td className="px-4 py-3">
                    <div className="font-display font-semibold text-white text-xs">{t.customer_name}</div>
                    <div className="text-[#4a5568] text-[9px]">{t.customer_ref}</div>
                  </td>
                  <td className={clsx('px-4 py-3 font-display font-semibold text-xs capitalize', typeColors[t.txn_type]||'text-[#c8d5e8]')}>{t.txn_type?.replace('_',' ')}</td>
                  <td className="px-4 py-3 font-display font-bold text-white">{fmt(parseFloat(t.naira_equivalent||t.amount))}</td>
                  <td className="px-4 py-3"><Badge v={riskV[t.risk_level]}>{t.risk_level}</Badge></td>
                  <td className="px-4 py-3">
                    {t.is_flagged ? <Badge v="warn">Flagged</Badge> : <Badge v={statusV[t.status]||'muted'}>{t.status}</Badge>}
                  </td>
                  <td className="px-4 py-3">{t.is_ctr_eligible ? <Badge v="gold">CTR</Badge> : <span className="text-[#4a5568]">—</span>}</td>
                  <td className="px-4 py-3 text-[#4a5568] text-[10px] whitespace-nowrap">
                    {new Date(t.txn_date).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'2-digit'})}
                  </td>
                  <td className="px-4 py-3"><ChevronRight size={13} className="text-[#4a5568] group-hover:text-[#00d4aa] transition-colors" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pg && (
          <div className="px-4 py-3 border-t border-[#1e2733] flex items-center justify-between text-[10px] text-[#4a5568]">
            <span>Showing {txns.length} of {pg.total?.toLocaleString()}</span>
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

      {showNew && <NewTxnModal onClose={() => setShowNew(false)} />}
    </div>
  );
}

// ── Transaction Detail ────────────────────────────────────────
function TransactionDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: t, isLoading } = useQuery({
    queryKey: ['transaction', id],
    queryFn: () => api.get(`/transactions/${id}`).then(r => r.data.data),
  });

  if (isLoading) return <div className="flex justify-center py-20 text-[#4a5568]">Loading...</div>;
  if (!t) return <div className="text-center py-20 text-[#4a5568]">Transaction not found</div>;

  const Row = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between py-2 border-b border-[#1e2733] last:border-0">
      <span className="text-[#4a5568] text-[10px] uppercase tracking-wide font-display">{label}</span>
      <span className="text-white text-xs">{value || '—'}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/transactions')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs transition-colors">← Back</button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display font-black text-lg text-white">{t.txn_ref}</h1>
            <Badge v={riskV[t.risk_level]}>{t.risk_level} risk</Badge>
            {t.is_flagged && <Badge v="warn">⚠ Flagged</Badge>}
            {t.is_ctr_eligible && <Badge v="gold">CTR Eligible</Badge>}
          </div>
          <p className="text-[#4a5568] text-[10px] mt-0.5">{t.customer_name} · {t.customer_ref}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Transaction Details</h3></div>
            <div className="px-5 py-3">
              <Row label="Amount" value={<span className="font-display font-black text-base text-white">{fmt(parseFloat(t.naira_equivalent||t.amount))}</span>} />
              <Row label="Type" value={<span className={clsx('font-display font-semibold capitalize', typeColors[t.txn_type])}>{t.txn_type?.replace('_',' ')}</span>} />
              <Row label="Channel" value={t.channel} />
              <Row label="Status" value={<Badge v={statusV[t.status]}>{t.status}</Badge>} />
              <Row label="Date" value={new Date(t.txn_date).toLocaleString('en-NG')} />
              <Row label="Narration" value={t.narration} />
            </div>
          </div>

          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Counterparty</h3></div>
            <div className="px-5 py-3">
              <Row label="Name" value={t.counterparty_name} />
              <Row label="Account" value={t.counterparty_account} />
              <Row label="Bank" value={t.counterparty_bank} />
              <Row label="Country" value={t.counterparty_country} />
            </div>
          </div>

          {/* Alerts linked */}
          {t.alerts?.length > 0 && (
            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Generated Alerts</h3></div>
              <div className="divide-y divide-[#1e2733]">
                {t.alerts.map((a: any) => (
                  <div key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <AlertTriangle size={14} className="text-[#ff6b35] flex-shrink-0" />
                    <div className="flex-1"><div className="text-white text-xs">{a.title}</div><div className="text-[#4a5568] text-[9px]">{a.alert_ref}</div></div>
                    <Badge v={riskV[a.risk_level]}>{a.risk_level}</Badge>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Risk Assessment</h3></div>
            <div className="px-5 py-4 space-y-3">
              <div>
                <div className="flex justify-between mb-1.5"><span className="text-[#4a5568] text-[10px]">Risk Score</span><span className="text-white font-display font-black">{t.risk_score?.toFixed(0)||0}/100</span></div>
                <div className="h-2 bg-[#1e2733] rounded-full overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[#00d4aa] to-[#ff6b35]" style={{ width:`${Math.min(t.risk_score||0,100)}%` }} /></div>
              </div>
              <Row label="Risk Level" value={<Badge v={riskV[t.risk_level]}>{t.risk_level}</Badge>} />
              <Row label="CTR Eligible" value={t.is_ctr_eligible ? '✓ Yes' : 'No'} />
              <Row label="Customer Risk" value={<Badge v={riskV[t.customer_risk]}>{t.customer_risk}</Badge>} />
              <Row label="KYC Tier" value={t.kyc_tier?.replace('tier','Tier ')} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Routes>
      <Route index element={<TransactionList />} />
      <Route path=":id" element={<TransactionDetail />} />
    </Routes>
  );
}
