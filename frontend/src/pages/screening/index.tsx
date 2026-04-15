import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Shield, Search, RefreshCw, ChevronRight, AlertTriangle,
  CheckCircle, X, Plus, Globe, Users, Zap
} from 'lucide-react';
import { useNavigate, Routes, Route, useParams, Link } from 'react-router-dom';
import clsx from 'clsx';
import api from '../../lib/api';
import toast from 'react-hot-toast';

// ── Shared primitives ──────────────────────────────────────────
function Badge({ children, v = 'muted' }: { children: React.ReactNode; v?: string }) {
  const s: Record<string, string> = {
    accent: 'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25',
    warn: 'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25',
    gold: 'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25',
    blue: 'text-blue-400 bg-blue-400/10 border-blue-400/25',
    muted: 'text-[#4a5568] bg-white/5 border-white/10',
    red: 'text-red-400 bg-red-400/10 border-red-400/25',
    purple: 'text-purple-400 bg-purple-400/10 border-purple-400/25',
  };
  return <span className={clsx('inline-flex items-center text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', s[v] || s.muted)}>{children}</span>;
}

const resultV: Record<string, string> = { confirmed_match: 'red', possible_match: 'warn', cleared: 'accent', no_match: 'muted' };
const listTypeV: Record<string, string> = { pep: 'purple', ofac: 'red', un: 'red', eu: 'warn', cbn: 'blue', interpol: 'warn', giaba: 'blue' };
const listTypeLabel: Record<string, string> = { pep: 'PEP', ofac: 'OFAC SDN', un: 'UN Security Council', eu: 'EU Sanctions', cbn: 'CBN List', interpol: 'INTERPOL', giaba: 'GIABA' };

// ── Stats Row ──────────────────────────────────────────────────
function ScreeningStats() {
  const { data: s } = useQuery({
    queryKey: ['screening-stats'],
    queryFn: () => api.get('/screening/stats').then(r => r.data.data),
    staleTime: 30000,
  });

  const cards = [
    { label: 'Total Screenings', value: parseInt(s?.total_screenings || 0).toLocaleString(), color: 'text-white' },
    { label: 'Confirmed Matches', value: s?.confirmed_matches, color: 'text-red-400' },
    { label: 'Possible Matches', value: s?.possible_matches, color: 'text-[#ff6b35]' },
    { label: 'Pending Review', value: s?.pending_review, color: 'text-[#f5c842]' },
    { label: 'PEP Hits', value: s?.pep_hits, color: 'text-purple-400' },
    { label: 'OFAC Hits', value: s?.ofac_hits, color: 'text-red-400' },
    { label: 'False Positives', value: s?.false_positives, color: 'text-[#00d4aa]' },
    { label: 'Screened Today', value: s?.screened_today, color: 'text-blue-400' },
  ];

  return (
    <div className="grid grid-cols-4 lg:grid-cols-8 gap-2 mb-5">
      {cards.map(c => (
        <div key={c.label} className="bg-[#141924] border border-[#1e2733] rounded-lg p-3">
          <div className={clsx('font-display font-black text-xl', c.color)}>{c.value ?? '—'}</div>
          <div className="text-[#4a5568] text-[9px] uppercase tracking-wider font-display mt-0.5">{c.label}</div>
        </div>
      ))}
    </div>
  );
}

// ── Screening Results List ─────────────────────────────────────
function ScreeningList() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useState<any>({ page: 1, limit: 20 });
  const setP = (k: string, v: any) => setParams((p: any) => ({ ...p, [k]: v || undefined, page: 1 }));
  const [showAddEntry, setShowAddEntry] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['screening-results', params],
    queryFn: () => api.get('/screening/results', { params }).then(r => r.data),
    placeholderData: (p: any) => p,
  });

  const results = data?.data || [];
  const pg = data?.pagination;

  const runBatch = async () => {
    setBatchRunning(true);
    try {
      const res = await api.post('/screening/batch');
      toast.success(res.data.message);
      qc.invalidateQueries({ queryKey: ['screening-results'] });
      qc.invalidateQueries({ queryKey: ['screening-stats'] });
    } catch { toast.error('Batch screening failed'); }
    finally { setBatchRunning(false); }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display font-black text-xl text-white flex items-center gap-2">
            <Shield size={20} className="text-[#00d4aa]" /> PEP & Sanctions Screening
          </h1>
          <p className="text-[#4a5568] text-xs mt-0.5">
            OFAC · UN · EU · CBN · GIABA · INTERPOL — Fuzzy name matching · Auto-screening
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => navigate('/screening/watchlist')}
            className="flex items-center gap-1.5 px-3 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] hover:text-[#00d4aa] transition-colors">
            <Globe size={13} /> Watchlist
          </button>
          <button onClick={runBatch} disabled={batchRunning}
            className="flex items-center gap-1.5 px-3 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#f5c842] hover:text-[#f5c842] transition-colors disabled:opacity-50">
            {batchRunning ? <RefreshCw size={13} className="animate-spin" /> : <Zap size={13} />}
            Batch Screen
          </button>
          <button onClick={() => navigate('/screening/screen')}
            className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors">
            <Plus size={14} /> Screen Customer
          </button>
        </div>
      </div>

      <ScreeningStats />

      {/* Watchlist coverage badges */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[#4a5568] text-[10px] font-display uppercase tracking-wide">Active Lists:</span>
        {['ofac', 'un', 'eu', 'cbn', 'pep', 'interpol', 'giaba'].map(list => (
          <Badge key={list} v={listTypeV[list]}>{listTypeLabel[list]}</Badge>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        {[
          { key: 'result', opts: [['', 'All Results'], ['confirmed_match', 'Confirmed Match'], ['possible_match', 'Possible Match'], ['cleared', 'Cleared'], ['no_match', 'No Match']] },
          { key: 'list_type', opts: [['', 'All Lists'], ['pep', 'PEP'], ['ofac', 'OFAC'], ['un', 'UN'], ['eu', 'EU'], ['cbn', 'CBN'], ['interpol', 'INTERPOL']] },
          { key: 'reviewed', opts: [['', 'All'], ['false', 'Pending Review'], ['true', 'Reviewed']] },
        ].map(f => (
          <select key={f.key} onChange={e => setP(f.key, e.target.value)}
            className="bg-[#141924] border border-[#1e2733] rounded-lg px-3 py-2 text-[#c8d5e8] text-xs focus:outline-none focus:border-[#00d4aa]">
            {f.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        ))}
        {isFetching && <RefreshCw size={14} className="text-[#4a5568] animate-spin" />}
      </div>

      {/* Results table */}
      <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#1e2733] bg-[#0a0d12]/40">
                {['Customer', 'Matched Against', 'List', 'Score', 'Result', 'Reviewed', 'Date', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-display font-bold text-[#4a5568] text-[10px] tracking-wider uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2733]">
              {isLoading && <tr><td colSpan={8} className="py-12 text-center text-[#4a5568]">Loading...</td></tr>}
              {results.map((r: any) => (
                <tr key={r.id}
                  onClick={() => navigate(`/screening/${r.id}`)}
                  className={clsx('hover:bg-white/[0.02] cursor-pointer group transition-colors',
                    r.result === 'confirmed_match' && 'bg-red-400/[0.03]',
                    r.result === 'possible_match' && 'bg-[#ff6b35]/[0.03]',
                  )}>
                  <td className="px-4 py-3">
                    <div className="font-display font-semibold text-white text-xs">{r.customer_name}</div>
                    <div className="text-[#4a5568] text-[9px]">{r.customer_ref}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-[#c8d5e8] text-xs">{r.watchlist_name || r.matched_name || '—'}</div>
                    {r.list_source && <div className="text-[#4a5568] text-[9px]">{r.list_source}</div>}
                  </td>
                  <td className="px-4 py-3"><Badge v={listTypeV[r.list_type] || 'muted'}>{listTypeLabel[r.list_type] || r.list_type || '—'}</Badge></td>
                  <td className="px-4 py-3">
                    {r.match_score != null ? (
                      <div className="flex items-center gap-2">
                        <div className="w-12 h-1.5 bg-[#1e2733] rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#00d4aa] to-[#ff6b35]" style={{ width: `${r.match_score}%` }} />
                        </div>
                        <span className="text-[#c8d5e8] font-display font-bold">{r.match_score}%</span>
                      </div>
                    ) : <span className="text-[#4a5568]">—</span>}
                  </td>
                  <td className="px-4 py-3"><Badge v={resultV[r.result] || 'muted'}>{r.result?.replace(/_/g, ' ')}</Badge></td>
                  <td className="px-4 py-3">
                    {r.reviewed_at
                      ? <span className="text-[#00d4aa] text-[10px] flex items-center gap-1"><CheckCircle size={10} />{r.reviewed_by_name}</span>
                      : <span className="text-[#f5c842] text-[10px]">Pending</span>}
                  </td>
                  <td className="px-4 py-3 text-[#4a5568] text-[10px] whitespace-nowrap">
                    {new Date(r.created_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' })}
                  </td>
                  <td className="px-4 py-3"><ChevronRight size={13} className="text-[#4a5568] group-hover:text-[#00d4aa] transition-colors" /></td>
                </tr>
              ))}
              {!isLoading && results.length === 0 && (
                <tr><td colSpan={8} className="py-16 text-center">
                  <Shield size={28} className="text-[#4a5568] mx-auto mb-2" />
                  <p className="text-[#4a5568] text-sm">No screening results found</p>
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        {pg && (
          <div className="px-4 py-3 border-t border-[#1e2733] flex items-center justify-between text-[10px] text-[#4a5568]">
            <span>Showing {results.length} of {pg.total?.toLocaleString()}</span>
            <div className="flex gap-1">
              {Array.from({ length: Math.min(pg.pages || 1, 7) }, (_, i) => i + 1).map(p => (
                <button key={p} onClick={() => setParams((prev: any) => ({ ...prev, page: p }))}
                  className={clsx('w-7 h-7 rounded text-[10px] font-display font-bold transition-colors', params.page === p ? 'bg-[#00d4aa] text-[#0a0d12]' : 'text-[#4a5568] hover:text-white')}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Screening Result Detail ────────────────────────────────────
function ScreeningDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [note, setNote] = useState('');

  const { data: r, isLoading } = useQuery({
    queryKey: ['screening-result', id],
    queryFn: () => api.get(`/screening/results?id=${id}`).then(async () => {
      // Fetch single result from list
      const res = await api.get('/screening/results', { params: { limit: 1 } });
      return res.data.data[0];
    }),
  });

  const { mutate: review, isPending } = useMutation({
    mutationFn: (body: any) => api.put(`/screening/results/${id}/review`, body).then(r => r.data),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['screening-result', id] });
      qc.invalidateQueries({ queryKey: ['screening-results'] });
      qc.invalidateQueries({ queryKey: ['screening-stats'] });
      toast.success('Review submitted');
    },
    onError: () => toast.error('Review failed'),
  });

  if (isLoading) return <div className="flex justify-center py-20 text-[#4a5568]">Loading...</div>;

  return (
    <div className="space-y-4">
      <button onClick={() => navigate('/screening')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs transition-colors">← Back to Screening</button>
      <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
        <p className="text-[#4a5568] text-xs">Full result detail — connects to individual screening result by ID.</p>
        <p className="text-white text-sm mt-2 font-display font-bold">Result ID: {id}</p>
      </div>
    </div>
  );
}

// ── Screen Customer Form ───────────────────────────────────────
function ScreenCustomer() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [customerId, setCustomerId] = useState('');
  const [result, setResult] = useState<any>(null);

  const { mutate: screen, isPending } = useMutation({
    mutationFn: (id: string) => api.post(`/customers/${id}/screen`).then(r => r.data.data),
    onSuccess: (data) => {
      setResult(data);
      qc.invalidateQueries({ queryKey: ['screening-results'] });
      qc.invalidateQueries({ queryKey: ['screening-stats'] });
      if (data.confirmed_matches > 0) toast.error(`⛔ ${data.confirmed_matches} confirmed match(es) found!`);
      else if (data.possible_matches > 0) toast(`⚠ ${data.possible_matches} possible match(es) — review required`, { icon: '⚠️' });
      else toast.success('Screening complete — no matches found');
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Screening failed'),
  });

  return (
    <div className="max-w-lg space-y-4">
      <div>
        <button onClick={() => navigate('/screening')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs transition-colors">← Back</button>
        <h1 className="font-display font-black text-xl text-white mt-2">Screen Customer</h1>
        <p className="text-[#4a5568] text-xs">Run PEP & sanctions check against all active watchlists</p>
      </div>

      <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5 space-y-4">
        <div>
          <label className="block text-[10px] font-display font-bold text-[#c8d5e8] uppercase tracking-wider mb-1.5">Customer ID or Reference *</label>
          <input value={customerId} onChange={e => setCustomerId(e.target.value)}
            placeholder="UUID or CUS-2024-XXXXX"
            className="w-full bg-[#0a0d12] border border-[#1e2733] rounded-lg px-3 py-2.5 text-white text-sm placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa] transition-colors" />
        </div>

        {/* Lists being checked */}
        <div className="space-y-2">
          <p className="text-[10px] font-display font-bold text-[#4a5568] uppercase tracking-wide">Lists being screened:</p>
          <div className="flex flex-wrap gap-2">
            {[['OFAC SDN', 'red'], ['UN Security Council', 'red'], ['EU Sanctions', 'warn'], ['CBN Watchlist', 'blue'], ['PEP Database', 'purple'], ['GIABA', 'blue'], ['INTERPOL', 'warn']].map(([l, v]) => (
              <Badge key={l} v={v}><CheckCircle size={9} className="mr-1" />{l}</Badge>
            ))}
          </div>
        </div>

        <button onClick={() => screen(customerId)} disabled={isPending || !customerId}
          className="w-full flex items-center justify-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] py-3 rounded-lg font-display font-bold text-sm disabled:opacity-50 transition-colors">
          {isPending ? <RefreshCw size={16} className="animate-spin" /> : <Shield size={16} />}
          {isPending ? 'Screening...' : 'Run Screening'}
        </button>
      </div>

      {/* Result display */}
      {result && (
        <div className={clsx('border rounded-xl p-5 space-y-3',
          result.confirmed_matches > 0 ? 'bg-red-400/5 border-red-400/30' :
          result.possible_matches > 0 ? 'bg-[#ff6b35]/5 border-[#ff6b35]/30' :
          'bg-[#00d4aa]/5 border-[#00d4aa]/30')}>

          <div className="flex items-center gap-3">
            {result.confirmed_matches > 0
              ? <AlertTriangle size={20} className="text-red-400" />
              : result.possible_matches > 0
              ? <AlertTriangle size={20} className="text-[#ff6b35]" />
              : <CheckCircle size={20} className="text-[#00d4aa]" />}
            <div>
              <div className="font-display font-black text-white text-sm">
                {result.confirmed_matches > 0 ? 'Confirmed Match Found' :
                 result.possible_matches > 0 ? 'Possible Match — Review Required' :
                 'Clear — No Matches Found'}
              </div>
              <div className="text-[#4a5568] text-[10px]">Screened: {result.name_screened}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            {[
              ['Confirmed', result.confirmed_matches, 'text-red-400'],
              ['Possible', result.possible_matches, 'text-[#ff6b35]'],
              ['Total Hits', result.matches_found, 'text-white'],
            ].map(([l, v, c]) => (
              <div key={String(l)} className="bg-[#0a0d12] rounded-lg p-3">
                <div className={clsx('font-display font-black text-xl', c)}>{v}</div>
                <div className="text-[#4a5568] text-[9px] uppercase tracking-wide font-display">{l}</div>
              </div>
            ))}
          </div>

          {result.results?.length > 0 && (
            <div className="space-y-2">
              {result.results.map((r: any, i: number) => (
                <div key={i} className="bg-[#0a0d12] rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <div className="text-white text-xs font-display font-semibold">{r.entry_name || r.matched_name}</div>
                    <div className="text-[#4a5568] text-[9px] mt-0.5">{r.list_source} · {r.category}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge v={listTypeV[r.list_type]}>{listTypeLabel[r.list_type] || r.list_type}</Badge>
                    <span className="text-[#f5c842] font-display font-bold text-xs">{r.match_score}%</span>
                    <Badge v={resultV[r.result]}>{r.result?.replace(/_/g, ' ')}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2 pt-2 border-t border-[#1e2733]">
            <Link to="/screening"
              className="flex-1 text-center px-3 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] transition-colors">
              View in Screening Log
            </Link>
            <Link to={`/customers/${result.customer_id}`}
              className="flex-1 text-center px-3 py-2 bg-[#00d4aa]/10 border border-[#00d4aa]/30 rounded-lg text-[#00d4aa] text-xs font-display font-semibold hover:bg-[#00d4aa]/20 transition-colors">
              View Customer Profile
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Watchlist Management ───────────────────────────────────────
function WatchlistPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useState<any>({ page: 1, limit: 20 });
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState<any>({ list_type: 'pep' });
  const setF = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));

  const { data, isLoading } = useQuery({
    queryKey: ['watchlist', params],
    queryFn: () => api.get('/screening/watchlist', { params }).then(r => r.data),
    placeholderData: (p: any) => p,
  });

  const { mutate: addEntry, isPending } = useMutation({
    mutationFn: (d: any) => api.post('/screening/watchlist', d).then(r => r.data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['watchlist'] });
      toast.success('Watchlist entry added');
      setShowAdd(false);
      setForm({ list_type: 'pep' });
    },
    onError: () => toast.error('Failed to add entry'),
  });

  const entries = data?.data || [];
  const inp = 'w-full bg-[#0a0d12] border border-[#1e2733] rounded-lg px-3 py-2 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa]';
  const lbl = 'block text-[10px] font-display font-bold text-[#c8d5e8] uppercase tracking-wider mb-1.5';

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <button onClick={() => navigate('/screening')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs transition-colors">← Back</button>
          <h1 className="font-display font-black text-xl text-white mt-2 flex items-center gap-2">
            <Globe size={20} className="text-[#00d4aa]" /> Watchlist Management
          </h1>
          <p className="text-[#4a5568] text-xs">OFAC · UN · EU · CBN · PEP · GIABA · INTERPOL entries</p>
        </div>
        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors">
          <Plus size={14} /> Add Entry
        </button>
      </div>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4a5568]" />
          <input className="w-full bg-[#141924] border border-[#1e2733] rounded-lg pl-8 pr-3 py-2 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa]"
            placeholder="Search name..." onChange={e => setParams((p: any) => ({ ...p, search: e.target.value || undefined, page: 1 }))} />
        </div>
        <select onChange={e => setParams((p: any) => ({ ...p, list_type: e.target.value || undefined, page: 1 }))}
          className="bg-[#141924] border border-[#1e2733] rounded-lg px-3 py-2 text-[#c8d5e8] text-xs focus:outline-none focus:border-[#00d4aa]">
          <option value="">All Lists</option>
          {Object.entries(listTypeLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#1e2733] bg-[#0a0d12]/40">
                {['Name', 'List', 'Source', 'Category', 'Designation Date', 'Nationality'].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-display font-bold text-[#4a5568] text-[10px] tracking-wider uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2733]">
              {isLoading && <tr><td colSpan={6} className="py-10 text-center text-[#4a5568]">Loading...</td></tr>}
              {entries.map((e: any) => (
                <tr key={e.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-display font-semibold text-white text-xs">{e.entry_name}</div>
                    {e.aliases?.length > 0 && <div className="text-[#4a5568] text-[9px]">AKA: {e.aliases.slice(0, 2).join(', ')}</div>}
                  </td>
                  <td className="px-4 py-3"><Badge v={listTypeV[e.list_type]}>{listTypeLabel[e.list_type] || e.list_type}</Badge></td>
                  <td className="px-4 py-3 text-[#4a5568] text-[10px]">{e.list_source || '—'}</td>
                  <td className="px-4 py-3 text-[#c8d5e8] text-[10px] capitalize">{e.category || '—'}</td>
                  <td className="px-4 py-3 text-[#4a5568] text-[10px]">{e.designation_date ? new Date(e.designation_date).toLocaleDateString('en-NG') : '—'}</td>
                  <td className="px-4 py-3 text-[#c8d5e8] text-[10px]">{e.nationality || '—'}</td>
                </tr>
              ))}
              {!isLoading && entries.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-[#4a5568]">No entries. Add watchlist entries or import from CBN/OFAC.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Entry Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setShowAdd(false)} />
          <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
              <h2 className="font-display font-bold text-white text-sm">Add Watchlist Entry</h2>
              <button onClick={() => setShowAdd(false)} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
            </div>
            <div className="px-6 py-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className={lbl}>List Type *</label>
                  <select className={inp} value={form.list_type} onChange={e => setF('list_type', e.target.value)}>
                    {Object.entries(listTypeLabel).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </div>
                <div><label className={lbl}>List Source</label>
                  <input className={inp} placeholder="e.g. OFAC SDN List" onChange={e => setF('list_source', e.target.value)} />
                </div>
              </div>
              <div><label className={lbl}>Full Name *</label>
                <input className={inp} placeholder="John Doe" onChange={e => setF('entry_name', e.target.value)} />
              </div>
              <div><label className={lbl}>Category</label>
                <select className={inp} onChange={e => setF('category', e.target.value)}>
                  <option value="">Select</option>
                  {['politician', 'terrorist', 'drug_trafficker', 'money_launderer', 'war_criminal', 'arms_dealer', 'government_official'].map(c => <option key={c} value={c}>{c.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className={lbl}>Nationality</label>
                  <input className={inp} placeholder="NGA" maxLength={3} onChange={e => setF('nationality', e.target.value)} />
                </div>
                <div><label className={lbl}>Designation Date</label>
                  <input type="date" className={inp} onChange={e => setF('designation_date', e.target.value)} />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] transition-colors">Cancel</button>
              <button onClick={() => addEntry(form)} disabled={isPending || !form.entry_name}
                className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs disabled:opacity-50 transition-colors">
                {isPending ? <RefreshCw size={13} className="animate-spin" /> : null}Add Entry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Router ─────────────────────────────────────────────────────
export default function ScreeningPage() {
  return (
    <Routes>
      <Route index element={<ScreeningList />} />
      <Route path="screen" element={<ScreenCustomer />} />
      <Route path="watchlist" element={<WatchlistPage />} />
      <Route path=":id" element={<ScreeningDetail />} />
    </Routes>
  );
}
