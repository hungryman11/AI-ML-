import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Link as LinkIcon, RefreshCw, Search, ChevronRight,
  DollarSign, ArrowLeftRight, CreditCard, FileBarChart,
  CheckCircle, AlertTriangle, Plus, X, Zap, Database,
  Eye, Send, Ban, BarChart2, ArrowUpRight
} from 'lucide-react';
import { Routes, Route, useNavigate, useParams, Link } from 'react-router-dom';
import clsx from 'clsx';
import api from '../../lib/api';
import toast from 'react-hot-toast';

// ── Shared primitives ─────────────────────────────────────────
function Bdg({ children, v = 'muted' }: { children: React.ReactNode; v?: string }) {
  const s: Record<string, string> = {
    accent: 'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25',
    warn:   'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25',
    gold:   'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25',
    blue:   'text-blue-400 bg-blue-400/10 border-blue-400/25',
    muted:  'text-[#4a5568] bg-white/5 border-white/10',
    red:    'text-red-400 bg-red-400/10 border-red-400/25',
    purple: 'text-purple-400 bg-purple-400/10 border-purple-400/25',
  };
  return (
    <span className={clsx('inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', s[v] || s.muted)}>
      {children}
    </span>
  );
}

const fmt = (n: number) =>
  n >= 1e9 ? `₦${(n/1e9).toFixed(1)}B` : n >= 1e6 ? `₦${(n/1e6).toFixed(1)}M` : `₦${Number(n||0).toLocaleString()}`;

const inp = 'w-full bg-[#0a0d12] border border-[#1e2733] rounded-lg px-3 py-2.5 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa] transition-colors';
const lbl = 'block text-[10px] font-display font-bold text-[#c8d5e8] uppercase tracking-wider mb-1.5';
const btnPrimary = 'flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const btnGhost = 'flex items-center gap-2 px-3 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] hover:text-[#00d4aa] transition-colors disabled:opacity-50';

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-[#1e2733] last:border-0">
      <span className="text-[#4a5568] text-[10px] uppercase tracking-wide font-display">{label}</span>
      <span className="text-white text-xs">{value || '—'}</span>
    </div>
  );
}

// ── API Diagram Card ──────────────────────────────────────────
function APIArchCard() {
  return (
    <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
      <h3 className="font-display font-bold text-white text-sm mb-4 flex items-center gap-2">
        <LinkIcon size={14} className="text-[#00d4aa]" /> BankOne Dual-API Architecture
      </h3>
      <div className="grid grid-cols-2 gap-3">
        {/* CoreBanking */}
        <div className="bg-[#0a0d12] rounded-lg p-3 border border-blue-400/20">
          <div className="flex items-center gap-2 mb-2">
            <Database size={12} className="text-blue-400" />
            <span className="text-blue-400 text-[10px] font-display font-bold uppercase tracking-wider">CoreBanking</span>
          </div>
          <p className="text-[#4a5568] text-[9px] font-mono mb-2">
            /BankOneWebAPI/api/<br />
            Auth: <span className="text-[#00d4aa]">?authToken=</span>
          </p>
          <div className="space-y-0.5">
            {[
              'Account/CreateCustomerAndAccount',
              'Account/GetTransactions',
              'Account/BankOneBalanceEnquiry',
              'Account/GetActiveSavingsAccountsByCustomerID',
              'Account/GenerateStatement',
              'Account/UpdateAccountTier',
              'Customer/GetByAccountNo',
              'Customer/UpdateCustomer',
              'Loan/GetLoansByCustomerId',
              'FixedDeposit/GetByAccountNumber',
              'Cards/GetCustomerCards',
            ].map(e => (
              <div key={e} className="text-[8px] font-mono text-[#4a5568] flex items-center gap-1">
                <div className="w-1 h-1 rounded-full bg-blue-400 flex-shrink-0" />
                {e}
              </div>
            ))}
          </div>
        </div>

        {/* Channels */}
        <div className="bg-[#0a0d12] rounded-lg p-3 border border-[#f5c842]/20">
          <div className="flex items-center gap-2 mb-2">
            <Zap size={12} className="text-[#f5c842]" />
            <span className="text-[#f5c842] text-[10px] font-display font-bold uppercase tracking-wider">Channels</span>
          </div>
          <p className="text-[#4a5568] text-[9px] font-mono mb-2">
            /thirdpartyapiservice/apiservice/<br />
            Auth: <span className="text-[#f5c842]">Token in body</span><br />
            Amounts: <span className="text-[#f5c842]">kobo (NGN×100)</span>
          </p>
          <div className="space-y-0.5">
            {[
              'CoreTransactions/Credit',
              'CoreTransactions/Debit',
              'CoreTransactions/Reversal',
              'CoreTransactions/TransactionStatusConfirmation',
              'Transfer/NameEnquiry',
              'Transfer/IntraBankTransfer',
              'Cards/HotlistCustomerCard',
            ].map(e => (
              <div key={e} className="text-[8px] font-mono text-[#4a5568] flex items-center gap-1">
                <div className="w-1 h-1 rounded-full bg-[#f5c842] flex-shrink-0" />
                {e}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Push Customer to BankOne Modal ────────────────────────────
function PushToBoModal({ customerId, onClose }: { customerId?: string; onClose: () => void }) {
  const [form, setForm] = useState({ customer_id: customerId || '', product_code: 'SB001', account_officer_code: '' });
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  const { mutate, isPending, data, isSuccess } = useMutation({
    mutationFn: (d: any) =>
      api.post(`/customers/${d.customer_id}/push-to-bankone`, { product_code: d.product_code, account_officer_code: d.account_officer_code || undefined })
        .then(r => r.data),
    onSuccess: (d) => toast.success(`Account created: ${d.data.account_number}`),
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Failed to create BankOne account'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
          <div>
            <h2 className="font-display font-bold text-white text-sm">Push Customer to BankOne</h2>
            <p className="text-[#4a5568] text-[10px]">Creates account via POST /Account/CreateCustomerAndAccount</p>
          </div>
          <button onClick={onClose} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-3">
          {!customerId && (
            <div>
              <label className={lbl}>Customer ID *</label>
              <input className={inp} placeholder="iTrack UUID or CUS-XXXX" value={form.customer_id} onChange={e => set('customer_id', e.target.value)} />
            </div>
          )}
          <div>
            <label className={lbl}>Product Code *</label>
            <input className={inp} value={form.product_code} onChange={e => set('product_code', e.target.value)} placeholder="SB001" />
            <p className="text-[#4a5568] text-[10px] mt-1">From your BankOne product catalogue (e.g. SB001 = Savings)</p>
          </div>
          <div>
            <label className={lbl}>Account Officer Code</label>
            <input className={inp} value={form.account_officer_code} onChange={e => set('account_officer_code', e.target.value)} placeholder="Optional" />
          </div>
          <div className="p-3 bg-blue-400/5 border border-blue-400/20 rounded-lg">
            <p className="text-blue-400 text-[10px]">
              <strong>Requires:</strong> Customer must be KYC-approved. BVN + NIN must be on record.
              Account tier auto-mapped from KYC tier.
            </p>
          </div>
          {isSuccess && (data as any)?.data && (
            <div className="p-3 bg-[#00d4aa]/8 border border-[#00d4aa]/25 rounded-lg space-y-1">
              <InfoRow label="Account Number" value={<span className="font-mono text-[#00d4aa]">{(data as any).data.account_number}</span>} />
              <InfoRow label="BankOne Customer ID" value={(data as any).data.customer_id} />
              <InfoRow label="Full Name" value={(data as any).data.full_name} />
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
          <button onClick={onClose} className={btnGhost}>Cancel</button>
          <button onClick={() => mutate(form)} disabled={isPending || !form.customer_id} className={btnPrimary}>
            {isPending && <RefreshCw size={12} className="animate-spin" />}
            Create BankOne Account
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Transaction Sync Modal ─────────────────────────────────────
function SyncModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({ account_number: '', customer_id: '', from_date: '', to_date: '', number_of_items: 200 });
  const set = (k: string, v: any) => setForm(p => ({ ...p, [k]: v }));

  const { mutate, isPending, data } = useMutation({
    mutationFn: (d: any) => api.post('/bankone/sync', d).then(r => r.data),
    onSuccess: (d) => {
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['alerts'] });
      toast.success(d.message);
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Sync failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
          <div>
            <h2 className="font-display font-bold text-white text-sm">Sync Transactions from BankOne</h2>
            <p className="text-[#4a5568] text-[10px]">GET /Account/GetTransactions → TMS risk engine</p>
          </div>
          <button onClick={onClose} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-3">
          <div><label className={lbl}>Account Number *</label><input className={inp} placeholder="BankOne account number" onChange={e => set('account_number', e.target.value)} /></div>
          <div><label className={lbl}>Customer ID *</label><input className={inp} placeholder="iTrack UUID or CUS-..." onChange={e => set('customer_id', e.target.value)} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>From Date *</label><input type="date" className={inp} onChange={e => set('from_date', e.target.value)} /></div>
            <div><label className={lbl}>To Date *</label><input type="date" className={inp} onChange={e => set('to_date', e.target.value)} /></div>
          </div>
          <div>
            <label className={lbl}>Max Records</label>
            <input type="number" className={inp} value={form.number_of_items} onChange={e => set('number_of_items', parseInt(e.target.value))} />
          </div>
          <div className="p-3 bg-[#00d4aa]/5 border border-[#00d4aa]/20 rounded-lg">
            <p className="text-[#00d4aa] text-[10px]">Each transaction is auto-scored by the TMS risk engine. High-risk transactions generate alerts automatically. Cash ≥₦5M triggers CTR draft.</p>
          </div>
          {(data as any)?.data && (
            <div className="grid grid-cols-3 gap-2">
              {[['Imported', (data as any).data.imported, 'text-[#00d4aa]'], ['Skipped', (data as any).data.skipped, 'text-[#4a5568]'], ['Alerts', (data as any).data.alerts_generated, 'text-[#ff6b35]']].map(([l, v, c]) => (
                <div key={String(l)} className="bg-[#0a0d12] rounded-lg p-3 text-center">
                  <div className={clsx('font-display font-black text-xl', c)}>{v}</div>
                  <div className="text-[#4a5568] text-[9px] uppercase">{l}</div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
          <button onClick={onClose} className={btnGhost}>Close</button>
          <button onClick={() => mutate(form)} disabled={isPending || !form.account_number || !form.customer_id} className={btnPrimary}>
            {isPending && <RefreshCw size={12} className="animate-spin" />} Sync Transactions
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Name Enquiry Modal ─────────────────────────────────────────
function NameEnquiryModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ account_number: '', bank_code: '' });
  const { mutate, isPending, data } = useMutation({
    mutationFn: (d: any) => api.post('/bankone/name-enquiry', d).then(r => r.data),
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Enquiry failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
          <div>
            <h2 className="font-display font-bold text-white text-sm">Name Enquiry</h2>
            <p className="text-[#4a5568] text-[10px]">POST /Transfer/NameEnquiry (Channels API)</p>
          </div>
          <button onClick={onClose} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-3">
          <div><label className={lbl}>Account Number *</label><input className={inp} placeholder="Beneficiary account number" onChange={e => setForm(p => ({ ...p, account_number: e.target.value }))} /></div>
          <div><label className={lbl}>Bank Code *</label><input className={inp} placeholder="e.g. 000014 (GTBank)" onChange={e => setForm(p => ({ ...p, bank_code: e.target.value }))} /></div>
          {(data as any)?.data && (
            <div className="p-3 bg-[#00d4aa]/8 border border-[#00d4aa]/25 rounded-lg">
              <div className="font-display font-bold text-[#00d4aa] text-sm mb-2">✓ Account Verified</div>
              <InfoRow label="Account Name" value={(data as any).data.AccountName} />
              <InfoRow label="Session ID" value={<span className="font-mono text-[10px]">{(data as any).data.SessionID}</span>} />
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
          <button onClick={onClose} className={btnGhost}>Close</button>
          <button onClick={() => mutate(form)} disabled={isPending || !form.account_number || !form.bank_code} className={btnPrimary}>
            {isPending && <RefreshCw size={12} className="animate-spin" />} Enquire
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Transfer Modal ─────────────────────────────────────────────
function TransferModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<'enquiry' | 'transfer'>('enquiry');
  const [enquiryResult, setEnquiryResult] = useState<any>(null);
  const [form, setForm] = useState({ from_account: '', to_account: '', bank_code: '', amount_ngn: '', narration: '' });
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  const { mutate: enquire, isPending: enquiring } = useMutation({
    mutationFn: () => api.post('/bankone/name-enquiry', { account_number: form.to_account, bank_code: form.bank_code || process.env.BANKONE_NIBSS_CODE }).then(r => r.data),
    onSuccess: (d) => { setEnquiryResult(d.data); setStep('transfer'); },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Name enquiry failed'),
  });

  const { mutate: transfer, isPending: transferring, data: txResult } = useMutation({
    mutationFn: () => api.post('/bankone/transfer', {
      from_account: form.from_account,
      to_account: form.to_account,
      amount_ngn: parseFloat(form.amount_ngn),
      narration: form.narration,
      beneficiary_name: enquiryResult?.AccountName,
    }).then(r => r.data),
    onSuccess: (d) => toast.success(`Transfer successful. Ref: ${d.data.Reference}`),
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Transfer failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
          <div>
            <h2 className="font-display font-bold text-white text-sm">Intra-bank Transfer</h2>
            <p className="text-[#4a5568] text-[10px]">POST /Transfer/IntraBankTransfer (Channels API)</p>
          </div>
          <button onClick={onClose} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-3">
          <div><label className={lbl}>From Account *</label><input className={inp} placeholder="Debit account number" onChange={e => set('from_account', e.target.value)} /></div>
          <div><label className={lbl}>To Account *</label><input className={inp} placeholder="Credit account number" onChange={e => set('to_account', e.target.value)} /></div>
          {enquiryResult && (
            <div className="p-2 bg-[#00d4aa]/8 border border-[#00d4aa]/25 rounded-lg">
              <span className="text-[#00d4aa] text-xs font-display font-bold">✓ {enquiryResult.AccountName}</span>
            </div>
          )}
          <div><label className={lbl}>Amount (₦) *</label><input type="number" className={inp} placeholder="5000" onChange={e => set('amount_ngn', e.target.value)} /></div>
          <p className="text-[#4a5568] text-[9px]">Will be converted to kobo × 100 for Channels API</p>
          <div><label className={lbl}>Narration *</label><input className={inp} placeholder="iTrack Compliance Transfer" onChange={e => set('narration', e.target.value)} /></div>
          {(txResult as any)?.data && (
            <div className="p-3 bg-[#00d4aa]/8 border border-[#00d4aa]/25 rounded-lg">
              <div className="font-display font-bold text-[#00d4aa] text-sm">✓ Transfer Successful</div>
              <InfoRow label="Reference" value={<span className="font-mono">{(txResult as any).data.Reference}</span>} />
              <InfoRow label="Response" value={(txResult as any).data.ResponseMessage} />
            </div>
          )}
        </div>
        <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
          <button onClick={onClose} className={btnGhost}>Cancel</button>
          {step === 'enquiry' ? (
            <button onClick={() => enquire()} disabled={enquiring || !form.to_account} className={btnPrimary}>
              {enquiring && <RefreshCw size={12} className="animate-spin" />} Verify Account
            </button>
          ) : (
            <button onClick={() => transfer()} disabled={transferring || !form.from_account || !form.amount_ngn} className={btnPrimary}>
              {transferring && <RefreshCw size={12} className="animate-spin" />} Confirm Transfer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Card Hotlist Modal ─────────────────────────────────────────
function HotlistModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ card_number: '', customer_id: '', reason: '' });
  const { mutate, isPending } = useMutation({
    mutationFn: (d: any) => api.post('/bankone/hotlist-card', d).then(r => r.data),
    onSuccess: () => { toast.success('Card hotlisted successfully'); onClose(); },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Hotlist failed'),
  });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]">
          <div>
            <h2 className="font-display font-bold text-white text-sm">Hotlist Card</h2>
            <p className="text-[#4a5568] text-[10px]">POST /Cards/HotlistCustomerCard (CoreBanking)</p>
          </div>
          <button onClick={onClose} className="text-[#4a5568] hover:text-white"><X size={16} /></button>
        </div>
        <div className="px-6 py-5 space-y-3">
          <div><label className={lbl}>Card Number *</label><input className={inp} onChange={e => setForm(p => ({ ...p, card_number: e.target.value }))} /></div>
          <div><label className={lbl}>BankOne Customer ID *</label><input className={inp} onChange={e => setForm(p => ({ ...p, customer_id: e.target.value }))} /></div>
          <div><label className={lbl}>Reason *</label>
            <select className={inp} onChange={e => setForm(p => ({ ...p, reason: e.target.value }))}>
              <option value="">Select reason</option>
              <option value="AML Compliance Hold">AML Compliance Hold</option>
              <option value="Suspected Fraud">Suspected Fraud</option>
              <option value="Sanctions Match">Sanctions Match</option>
              <option value="PEP Review">PEP Review</option>
              <option value="Customer Request">Customer Request</option>
              <option value="Lost / Stolen">Lost / Stolen</option>
            </select>
          </div>
          <div className="p-2 bg-[#ff6b35]/8 border border-[#ff6b35]/25 rounded-lg">
            <p className="text-[#ff6b35] text-[10px]">⚠ This action immediately blocks the card. It cannot be undone from iTrack — contact BankOne support to unblock.</p>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between">
          <button onClick={onClose} className={btnGhost}>Cancel</button>
          <button onClick={() => mutate(form)} disabled={isPending || !form.card_number || !form.customer_id || !form.reason}
            className="flex items-center gap-2 bg-[#ff6b35]/10 border border-[#ff6b35]/30 hover:bg-[#ff6b35]/20 text-[#ff6b35] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors disabled:opacity-50">
            {isPending && <RefreshCw size={12} className="animate-spin" />} <Ban size={12} /> Hotlist Card
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Account Lookup Panel ───────────────────────────────────────
function AccountLookup() {
  const [accountNumber, setAccountNumber] = useState('');
  const [searched, setSearched] = useState('');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['bo-lookup', searched],
    queryFn: () => api.get(`/bankone/account/${searched}`).then(r => r.data.data),
    enabled: !!searched,
  });

  const { data: balData, refetch: refetchBal } = useQuery({
    queryKey: ['bo-balance', searched],
    queryFn: () => api.get(`/bankone/balance/${searched}`).then(r => r.data.data),
    enabled: !!searched,
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4a5568]" />
          <input
            className="w-full bg-[#141924] border border-[#1e2733] rounded-lg pl-8 pr-3 py-2.5 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa] transition-colors"
            placeholder="Enter BankOne account number..."
            value={accountNumber}
            onChange={e => setAccountNumber(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && setSearched(accountNumber)}
          />
        </div>
        <button onClick={() => setSearched(accountNumber)} disabled={!accountNumber} className={btnPrimary}>
          <Search size={13} /> Look Up
        </button>
      </div>

      {isLoading && <div className="flex justify-center py-8"><div className="w-6 h-6 rounded-full border-2 border-[#1e2733] border-t-[#00d4aa] animate-spin" /></div>}

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Customer info */}
          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733] flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">BankOne Customer</h3>
              <Bdg v="blue">CoreBanking API</Bdg>
            </div>
            <div className="px-5 py-3">
              <InfoRow label="Last Name" value={data.customer?.LastName} />
              <InfoRow label="Other Names" value={data.customer?.OtherNames} />
              <InfoRow label="BankOne Customer ID" value={<span className="font-mono">{data.customer?.CustomerID}</span>} />
              <InfoRow label="BVN" value={data.customer?.BVN} />
              <InfoRow label="Phone" value={data.customer?.PhoneNo} />
              <InfoRow label="Email" value={data.customer?.Email} />
              <InfoRow label="Address" value={data.customer?.Address} />
            </div>
          </div>

          {/* Balance */}
          <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2733] flex items-center justify-between">
              <h3 className="font-display font-bold text-white text-sm">Live Balance</h3>
              <div className="flex items-center gap-2">
                <Bdg v="blue">CoreBanking API</Bdg>
                <button onClick={() => refetchBal()} className="text-[#4a5568] hover:text-[#00d4aa] transition-colors">
                  <RefreshCw size={12} />
                </button>
              </div>
            </div>
            <div className="px-5 py-4">
              {balData ? (
                <>
                  <div className="text-center mb-4">
                    <div className="text-[#4a5568] text-[10px] uppercase tracking-wider mb-1">Available Balance</div>
                    <div className="font-display font-black text-3xl text-[#00d4aa]">
                      {fmt(balData.AvailableBalance || 0)}
                    </div>
                    <div className="text-[#4a5568] text-xs mt-1">
                      Book: {fmt(balData.BookBalance || 0)}
                    </div>
                  </div>
                  <InfoRow label="Currency" value={balData.Currency || 'NGN'} />
                  <InfoRow label="Account Number" value={<span className="font-mono">{searched}</span>} />
                </>
              ) : (
                <div className="text-center py-6 text-[#4a5568] text-xs">Balance data unavailable</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Transaction Status Checker ─────────────────────────────────
function TxnStatusChecker() {
  const [ref, setRef] = useState('');
  const [searched, setSearched] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['txn-status', searched],
    queryFn: () => api.get(`/bankone/txn-status/${searched}`).then(r => r.data.data),
    enabled: !!searched,
  });

  return (
    <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
      <h3 className="font-display font-bold text-white text-sm mb-4 flex items-center gap-2">
        <CheckCircle size={14} className="text-[#00d4aa]" /> Transaction Status Confirmation
        <Bdg v="gold">Channels API</Bdg>
      </h3>
      <p className="text-[#4a5568] text-[10px] mb-3">GET /CoreTransactions/TransactionStatusConfirmation — Verify settlement status of any transaction by retrieval reference.</p>
      <div className="flex gap-2">
        <input
          className={inp + ' flex-1'}
          placeholder="Retrieval reference (e.g. A1612187582)"
          value={ref}
          onChange={e => setRef(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && setSearched(ref)}
        />
        <button onClick={() => setSearched(ref)} disabled={!ref} className={btnPrimary}>
          Check
        </button>
      </div>
      {isLoading && <div className="mt-3 text-[#4a5568] text-xs">Checking...</div>}
      {data && (
        <div className="mt-3 p-3 bg-[#0a0d12] rounded-lg">
          <InfoRow label="Status" value={<Bdg v={data.Status === 'Success' || data.ResponseCode === '00' ? 'accent' : 'warn'}>{data.Status || data.ResponseCode}</Bdg>} />
          <InfoRow label="Response Code" value={data.ResponseCode} />
          <InfoRow label="Reference" value={<span className="font-mono">{searched}</span>} />
        </div>
      )}
    </div>
  );
}

// ── Main BankOne Dashboard ────────────────────────────────────
function BankOneDashboard() {
  const [modal, setModal] = useState<string | null>(null);

  const quickActions = [
    { key: 'push', label: 'Push Customer to BankOne', icon: Plus, desc: 'Create BankOne account for KYC-approved customer', color: 'text-[#00d4aa]', api: 'POST /Account/CreateCustomerAndAccount' },
    { key: 'sync', label: 'Sync Transactions', icon: RefreshCw, desc: 'Pull live transactions → TMS risk scoring', color: 'text-blue-400', api: 'GET /Account/GetTransactions' },
    { key: 'enquiry', label: 'Name Enquiry', icon: Search, desc: 'Verify account name before transfer', color: 'text-[#f5c842]', api: 'POST /Transfer/NameEnquiry' },
    { key: 'transfer', label: 'Intra-bank Transfer', icon: ArrowLeftRight, desc: 'Move funds between accounts', color: 'text-purple-400', api: 'POST /Transfer/IntraBankTransfer' },
    { key: 'hotlist', label: 'Hotlist Card', icon: Ban, desc: 'Block card — AML compliance hold', color: 'text-[#ff6b35]', api: 'POST /Cards/HotlistCustomerCard' },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="font-display font-black text-xl text-white flex items-center gap-2">
          <LinkIcon size={20} className="text-[#00d4aa]" /> BankOne Integration
        </h1>
        <p className="text-[#4a5568] text-xs mt-0.5">
          CoreBanking API · Channels API · Account Management · Live Balances · Transaction Sync
        </p>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {quickActions.map(a => (
          <button key={a.key} onClick={() => setModal(a.key)}
            className="bg-[#141924] border border-[#1e2733] rounded-xl p-4 text-left hover:border-[#00d4aa]/40 transition-all group">
            <div className="flex items-start justify-between mb-3">
              <div className={clsx('w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center', a.color)}>
                <a.icon size={16} />
              </div>
              <ArrowUpRight size={13} className="text-[#4a5568] group-hover:text-[#00d4aa] transition-colors" />
            </div>
            <div className="font-display font-bold text-white text-sm mb-1">{a.label}</div>
            <div className="text-[#4a5568] text-[10px] mb-2">{a.desc}</div>
            <div className="font-mono text-[9px] text-[#00d4aa]/60">{a.api}</div>
          </button>
        ))}

        {/* Statement */}
        <Link to="/bankone/statement" className="bg-[#141924] border border-[#1e2733] rounded-xl p-4 text-left hover:border-[#00d4aa]/40 transition-all group">
          <div className="flex items-start justify-between mb-3">
            <div className="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center text-[#f5c842]">
              <FileBarChart size={16} />
            </div>
            <ArrowUpRight size={13} className="text-[#4a5568] group-hover:text-[#00d4aa] transition-colors" />
          </div>
          <div className="font-display font-bold text-white text-sm mb-1">Account Statement</div>
          <div className="text-[#4a5568] text-[10px] mb-2">Generate period statement for any account</div>
          <div className="font-mono text-[9px] text-[#00d4aa]/60">GET /Account/GenerateStatement</div>
        </Link>
      </div>

      {/* API Architecture */}
      <APIArchCard />

      {/* Account Lookup */}
      <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1e2733]">
          <h3 className="font-display font-bold text-white text-sm flex items-center gap-2">
            <Eye size={14} className="text-[#00d4aa]" /> Account Lookup
            <Bdg v="blue">CoreBanking</Bdg>
          </h3>
          <p className="text-[#4a5568] text-[10px] mt-0.5">Live customer & balance data from BankOne</p>
        </div>
        <div className="p-5">
          <AccountLookup />
        </div>
      </div>

      {/* Transaction Status */}
      <TxnStatusChecker />

      {/* Modals */}
      {modal === 'push'     && <PushToBoModal onClose={() => setModal(null)} />}
      {modal === 'sync'     && <SyncModal onClose={() => setModal(null)} />}
      {modal === 'enquiry'  && <NameEnquiryModal onClose={() => setModal(null)} />}
      {modal === 'transfer' && <TransferModal onClose={() => setModal(null)} />}
      {modal === 'hotlist'  && <HotlistModal onClose={() => setModal(null)} />}
    </div>
  );
}

// ── Statement Page ─────────────────────────────────────────────
function StatementPage() {
  const [form, setForm] = useState({ account_number: '', start_date: '', stop_date: '' });
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));
  const navigate = useNavigate();

  const { data, refetch, isFetching } = useQuery({
    queryKey: ['statement', form],
    queryFn: () => api.get(`/bankone/statement/${form.account_number}`, {
      params: { start_date: form.start_date, stop_date: form.stop_date },
    }).then(r => r.data.data),
    enabled: false,
  });

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <button onClick={() => navigate('/bankone')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs transition-colors">← Back</button>
        <h1 className="font-display font-black text-xl text-white mt-2 flex items-center gap-2">
          <FileBarChart size={20} className="text-[#00d4aa]" /> Account Statement
        </h1>
        <p className="text-[#4a5568] text-xs">GET /Account/GenerateStatement (CoreBanking API)</p>
      </div>

      <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5 space-y-4">
        <div><label className={lbl}>Account Number *</label><input className={inp} onChange={e => set('account_number', e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className={lbl}>Start Date *</label><input type="date" className={inp} onChange={e => set('start_date', e.target.value)} /></div>
          <div><label className={lbl}>Stop Date *</label><input type="date" className={inp} onChange={e => set('stop_date', e.target.value)} /></div>
        </div>
        <button onClick={() => refetch()} disabled={isFetching || !form.account_number || !form.start_date || !form.stop_date} className={btnPrimary + ' w-full justify-center'}>
          {isFetching && <RefreshCw size={13} className="animate-spin" />} Generate Statement
        </button>
      </div>

      {data && (
        <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
          <div className="font-display font-bold text-white text-sm mb-3">Statement Data</div>
          <pre className="text-[#4a5568] text-[10px] font-mono bg-[#0a0d12] p-3 rounded-lg overflow-auto max-h-80">
            {JSON.stringify(data, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}

// ── Router ─────────────────────────────────────────────────────
export default function BankOnePage() {
  return (
    <Routes>
      <Route index element={<BankOneDashboard />} />
      <Route path="statement" element={<StatementPage />} />
    </Routes>
  );
}
