import { useState } from 'react';
import { Routes, Route, useNavigate, useParams } from 'react-router-dom';
import {
  Search, Plus, ChevronRight, FileText,
  User, Building2, CheckCircle, XCircle,
  AlertTriangle, Users, ExternalLink, RefreshCw, Shield
} from 'lucide-react';
import clsx from 'clsx';
import {
  useCustomers, useCustomer, useKYCStats, useVerifyDocument
} from '../../hooks/useCustomers';
import type { ListParams } from '../../hooks/useCustomers';
import CustomerOnboardingWizard from '../../components/kyc/CustomerOnboardingWizard';
import KYCReviewModal from '../../components/kyc/KYCReviewModal';
import UBOModal from '../../components/kyc/UBOModal';

// ── Inline UI primitives (avoids import issues) ───────────────
const cls = clsx;

function Badge({ children, variant = 'muted', className }: { children: React.ReactNode; variant?: string; className?: string }) {
  const s: Record<string, string> = {
    accent: 'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25',
    warn: 'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25',
    gold: 'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25',
    blue: 'text-blue-400 bg-blue-400/10 border-blue-400/25',
    muted: 'text-[#4a5568] bg-white/5 border-white/10',
    red: 'text-red-400 bg-red-400/10 border-red-400/25',
  };
  return (
    <span className={cls('inline-flex items-center gap-1 text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', s[variant] || s.muted, className)}>
      {children}
    </span>
  );
}

function Spinner() {
  return <div className="w-6 h-6 rounded-full border-2 border-[#1e2733] border-t-[#00d4aa] animate-spin mx-auto" />;
}

function StatBox({ label, value, color }: { label: string; value: any; color: string }) {
  return (
    <div className="bg-[#141924] border border-[#1e2733] rounded-lg p-3">
      <div className={cls('font-display font-black text-xl', color)}>{value?.toLocaleString() ?? '—'}</div>
      <div className="text-[#4a5568] text-[9px] uppercase tracking-wider font-display mt-0.5">{label}</div>
    </div>
  );
}

// ── KYC Stats ─────────────────────────────────────────────────
function KYCStats() {
  const { data: s, isLoading } = useKYCStats();
  if (isLoading) return (
    <div className="grid grid-cols-4 lg:grid-cols-8 gap-2 mb-5">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="bg-[#141924] border border-[#1e2733] rounded-lg h-16 animate-pulse" />
      ))}
    </div>
  );
  return (
    <div className="grid grid-cols-4 lg:grid-cols-8 gap-2 mb-5">
      <StatBox label="Total" value={s?.total} color="text-white" />
      <StatBox label="Approved" value={s?.approved} color="text-[#00d4aa]" />
      <StatBox label="Pending" value={s?.pending} color="text-[#f5c842]" />
      <StatBox label="EDD Req." value={s?.edd_required} color="text-[#ff6b35]" />
      <StatBox label="Tier 1" value={s?.tier1} color="text-blue-400" />
      <StatBox label="Tier 2" value={s?.tier2} color="text-blue-400" />
      <StatBox label="Tier 3" value={s?.tier3} color="text-blue-400" />
      <StatBox label="PEP" value={s?.pep_count} color="text-[#ff6b35]" />
    </div>
  );
}

// ── Customer List ─────────────────────────────────────────────
function CustomerList() {
  const navigate = useNavigate();
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [params, setParams] = useState<ListParams>({ page: 1, limit: 20 });
  const setP = (k: keyof ListParams, v: any) => setParams(p => ({ ...p, [k]: v || undefined, page: 1 }));

  const { data, isLoading, isFetching } = useCustomers(params);
  const customers = data?.data || [];
  const pg = data?.pagination;

  const kycColor: Record<string, string> = {
    approved: 'accent', pending: 'gold', under_review: 'blue',
    edd_required: 'warn', rejected: 'red', expired: 'muted',
  };
  const riskColor: Record<string, string> = { low: 'accent', medium: 'gold', high: 'warn', critical: 'red' };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display font-black text-xl text-white">Customers / KYC</h1>
          <p className="text-[#4a5568] text-xs mt-0.5">CBN 3-Tier KYC · BVN/NIN Verification · UBO · EDD Workflows</p>
        </div>
        <button onClick={() => setShowOnboarding(true)}
          className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors">
          <Plus size={14} /> Onboard Customer
        </button>
      </div>

      <KYCStats />

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={12} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#4a5568]" />
          <input className="w-full bg-[#141924] border border-[#1e2733] rounded-lg pl-8 pr-3 py-2 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa] transition-colors"
            placeholder="Search name, ref, BVN, email..."
            onChange={e => setP('search', e.target.value)} />
        </div>
        {[
          { key: 'kyc_status' as const, opts: [['', 'All Status'], ['pending', 'Pending'], ['approved', 'Approved'], ['edd_required', 'EDD Required'], ['under_review', 'In Review'], ['rejected', 'Rejected']] },
          { key: 'kyc_tier' as const, opts: [['', 'All Tiers'], ['tier1', 'Tier 1'], ['tier2', 'Tier 2'], ['tier3', 'Tier 3']] },
          { key: 'risk_rating' as const, opts: [['', 'All Risk'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
          { key: 'customer_type' as const, opts: [['', 'All Types'], ['individual', 'Individual'], ['corporate', 'Corporate']] },
        ].map(f => (
          <select key={f.key} onChange={e => setP(f.key, e.target.value)}
            className="bg-[#141924] border border-[#1e2733] rounded-lg px-3 py-2 text-[#c8d5e8] text-xs focus:outline-none focus:border-[#00d4aa]">
            {f.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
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
                {['Customer', 'Ref', 'Type', 'Tier', 'KYC Status', 'Risk', 'Alerts', 'Docs', 'Joined', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left font-display font-bold text-[#4a5568] text-[10px] tracking-wider uppercase whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2733]">
              {isLoading && <tr><td colSpan={10} className="py-16 text-center"><Spinner /></td></tr>}
              {!isLoading && customers.length === 0 && (
                <tr><td colSpan={10} className="py-16 text-center text-[#4a5568] text-sm">No customers found</td></tr>
              )}
              {customers.map(c => (
                <tr key={c.id} onClick={() => navigate(`/customers/${c.id}`)}
                  className="hover:bg-white/[0.025] transition-colors cursor-pointer group">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className={cls('w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0',
                        c.customer_type === 'corporate' ? 'bg-blue-400/15 text-blue-400' : 'bg-[#00d4aa]/15 text-[#00d4aa]')}>
                        {c.customer_type === 'corporate' ? <Building2 size={13} /> : <User size={13} />}
                      </div>
                      <div>
                        <div className="font-display font-semibold text-white text-xs">{c.display_name}</div>
                        {c.is_pep && <Badge variant="warn">PEP</Badge>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[#4a5568] text-[10px]">{c.customer_ref}</td>
                  <td className="px-4 py-3 capitalize text-[#c8d5e8] text-[10px]">{c.customer_type}</td>
                  <td className="px-4 py-3"><Badge variant="blue">{c.kyc_tier.replace('tier', 'Tier ')}</Badge></td>
                  <td className="px-4 py-3"><Badge variant={kycColor[c.kyc_status] || 'muted'}>{c.kyc_status.replace(/_/g, ' ')}</Badge></td>
                  <td className="px-4 py-3"><Badge variant={riskColor[c.risk_rating] || 'muted'}>{c.risk_rating}</Badge></td>
                  <td className="px-4 py-3">{c.open_alerts > 0 ? <span className="text-[#ff6b35] font-bold">{c.open_alerts}</span> : <span className="text-[#4a5568]">0</span>}</td>
                  <td className="px-4 py-3 text-[#c8d5e8]">{c.doc_count}</td>
                  <td className="px-4 py-3 text-[#4a5568] text-[10px] whitespace-nowrap">
                    {new Date(c.created_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: '2-digit' })}
                  </td>
                  <td className="px-4 py-3"><ChevronRight size={13} className="text-[#4a5568] group-hover:text-[#00d4aa] transition-colors" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {pg && (
          <div className="px-4 py-3 border-t border-[#1e2733] flex items-center justify-between text-[10px] text-[#4a5568]">
            <span>Showing {customers.length} of {pg.total?.toLocaleString()} customers</span>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(pg.pages, 7) }, (_, i) => i + 1).map(p => (
                <button key={p} onClick={() => setParams(prev => ({ ...prev, page: p }))}
                  className={cls('w-7 h-7 rounded text-[10px] font-display font-bold transition-colors',
                    params.page === p ? 'bg-[#00d4aa] text-[#0a0d12]' : 'text-[#4a5568] hover:text-white')}>
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <CustomerOnboardingWizard isOpen={showOnboarding} onClose={() => setShowOnboarding(false)} />
    </div>
  );
}

// ── Customer Detail ───────────────────────────────────────────
function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: c, isLoading } = useCustomer(id!);
  const verifyDoc = useVerifyDocument(id!);
  const [showReview, setShowReview] = useState(false);
  const [showUBO, setShowUBO] = useState(false);
  const [tab, setTab] = useState('overview');

  if (isLoading) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (!c) return <div className="text-center py-20 text-[#4a5568]">Customer not found</div>;

  const tabs = ['overview', 'documents', 'ubo', 'alerts', 'timeline'];
  const riskColor: Record<string, string> = { low: 'accent', medium: 'gold', high: 'warn', critical: 'red' };
  const kycColor: Record<string, string> = { approved: 'accent', pending: 'gold', under_review: 'blue', edd_required: 'warn', rejected: 'red' };

  const InfoRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between items-start py-2 border-b border-[#1e2733] last:border-0">
      <span className="text-[#4a5568] text-[10px] uppercase tracking-wide font-display">{label}</span>
      <span className="text-white text-xs text-right max-w-[60%]">{value || '—'}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-start gap-3">
        <button onClick={() => navigate('/customers')} className="text-[#4a5568] hover:text-[#00d4aa] text-xs mt-1.5 transition-colors">← Back</button>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="font-display font-black text-xl text-white">{c.display_name}</h1>
            <Badge variant={kycColor[c.kyc_status] || 'muted'}>{c.kyc_status.replace(/_/g, ' ')}</Badge>
            <Badge variant="blue">{c.kyc_tier.replace('tier', 'Tier ')}</Badge>
            <Badge variant={riskColor[c.risk_rating] || 'muted'}>{c.risk_rating} risk</Badge>
            {c.is_pep && <Badge variant="warn">⚠ PEP</Badge>}
            {c.is_sanctioned && <Badge variant="red">⛔ SANCTIONED</Badge>}
          </div>
          <p className="text-[#4a5568] text-[10px] mt-1">{c.customer_ref} · {c.customer_type} · Onboarded by {c.onboarded_by_name || 'Unknown'}</p>
        </div>
        <div className="flex items-center gap-2">
          {c.customer_type === 'corporate' && (
            <button onClick={() => setShowUBO(true)}
              className="flex items-center gap-1.5 px-3 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] hover:text-[#00d4aa] transition-colors">
              <Users size={13} /> Add UBO
            </button>
          )}
          <button onClick={() => setShowReview(true)}
            className="flex items-center gap-1.5 bg-[#00d4aa] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs hover:bg-[#00f0c0] transition-colors">
            <CheckCircle size={13} /> KYC Review
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-0 border-b border-[#1e2733]">
        {tabs.map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={cls('px-4 py-3 text-xs font-display font-semibold capitalize tracking-wide border-b-2 transition-colors -mb-px',
              tab === t ? 'border-[#00d4aa] text-[#00d4aa]' : 'border-transparent text-[#4a5568] hover:text-[#c8d5e8]')}>
            {t}
          </button>
        ))}
      </div>

      {/* ── OVERVIEW TAB ── */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]">
                <h3 className="font-display font-bold text-white text-sm">
                  {c.customer_type === 'individual' ? 'Personal Information' : 'Company Information'}
                </h3>
              </div>
              <div className="px-5 py-3">
                {c.customer_type === 'individual' ? (
                  <>
                    <InfoRow label="Full Name" value={`${c.first_name || ''} ${c.middle_name || ''} ${c.last_name || ''}`} />
                    <InfoRow label="Date of Birth" value={c.date_of_birth ? new Date(c.date_of_birth).toLocaleDateString('en-NG') : null} />
                    <InfoRow label="BVN" value={c.bvn} /><InfoRow label="NIN" value={c.nin} />
                    <InfoRow label="Occupation" value={c.occupation} /><InfoRow label="Employer" value={c.employer_name} />
                    <InfoRow label="Income Band" value={c.income_band} />
                  </>
                ) : (
                  <>
                    <InfoRow label="Company Name" value={c.company_name} />
                    <InfoRow label="RC Number" value={c.rc_number} /><InfoRow label="TIN" value={c.tin} />
                    <InfoRow label="Incorporated" value={c.date_incorporated ? new Date(c.date_incorporated).toLocaleDateString('en-NG') : null} />
                  </>
                )}
                <InfoRow label="Phone" value={c.phone} /><InfoRow label="Email" value={c.email} />
                <InfoRow label="Address" value={c.address_line1} />
                <InfoRow label="City / State" value={c.city && c.state ? `${c.city}, ${c.state}` : null} />
              </div>
            </div>
            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Financial Profile</h3></div>
              <div className="px-5 py-3">
                <InfoRow label="Source of Funds" value={c.source_of_funds} />
                <InfoRow label="Source of Wealth" value={c.source_of_wealth} />
                <InfoRow label="Purpose of Account" value={c.purpose_of_account} />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Risk Profile</h3></div>
              <div className="px-5 py-4 space-y-3">
                <div>
                  <div className="flex justify-between mb-1.5">
                    <span className="text-[#4a5568] text-[10px]">Risk Score</span>
                    <span className="text-white font-display font-black">{c.risk_score?.toFixed(1) || '0.0'}</span>
                  </div>
                  <div className="h-2 bg-[#1e2733] rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#00d4aa] to-[#ff6b35]" style={{ width: `${Math.min(c.risk_score || 0, 100)}%` }} />
                  </div>
                </div>
                <InfoRow label="Rating" value={<Badge variant={riskColor[c.risk_rating]}>{c.risk_rating}</Badge>} />
                <InfoRow label="Open Alerts" value={<span className={c.open_alerts > 0 ? 'text-[#ff6b35] font-bold' : 'text-[#00d4aa]'}>{c.open_alerts}</span>} />
                <InfoRow label="PEP" value={c.is_pep ? <Badge variant="warn">Yes</Badge> : <Badge variant="accent">No</Badge>} />
                <InfoRow label="Sanctioned" value={c.is_sanctioned ? <Badge variant="red">Yes</Badge> : <Badge variant="accent">No</Badge>} />
              </div>
            </div>

            <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">KYC Status</h3></div>
              <div className="px-5 py-4">
                <InfoRow label="Status" value={<Badge variant={kycColor[c.kyc_status]}>{c.kyc_status.replace(/_/g, ' ')}</Badge>} />
                <InfoRow label="Tier" value={<Badge variant="blue">{c.kyc_tier.replace('tier', 'Tier ')}</Badge>} />
                <InfoRow label="Documents" value={c.doc_count} />
                <InfoRow label="KYC Expiry" value={c.kyc_expiry_date ? new Date(c.kyc_expiry_date).toLocaleDateString('en-NG') : '—'} />
                <InfoRow label="Reviewed By" value={c.reviewed_by_name || 'Pending'} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── DOCUMENTS TAB ── */}
      {tab === 'documents' && (
        <div className="space-y-3">
          {c.documents.length === 0 && (
            <div className="text-center py-16">
              <div className="text-4xl mb-3">📄</div>
              <p className="text-white font-display font-bold text-sm">No documents uploaded</p>
              <p className="text-[#4a5568] text-xs mt-1">Upload KYC documents to verify this customer.</p>
            </div>
          )}
          {c.documents.map(doc => (
            <div key={doc.id} className="bg-[#141924] border border-[#1e2733] rounded-xl flex items-center gap-4 p-4">
              <div className="w-10 h-10 rounded-lg bg-blue-400/10 border border-blue-400/20 flex items-center justify-center">
                <FileText size={18} className="text-blue-400" />
              </div>
              <div className="flex-1">
                <div className="font-display font-bold text-white text-sm capitalize">{doc.doc_type.replace(/_/g, ' ')}</div>
                <div className="text-[#4a5568] text-[10px] mt-0.5">
                  {doc.doc_number ? `#${doc.doc_number}` : 'No doc number'}
                  {doc.expiry_date ? ` · Exp: ${new Date(doc.expiry_date).toLocaleDateString('en-NG')}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-3">
                {doc.is_verified
                  ? <Badge variant="accent"><CheckCircle size={10} /> Verified</Badge>
                  : <Badge variant="gold">Pending</Badge>}
                {doc.file_url && (
                  <a href={doc.file_url} target="_blank" rel="noopener noreferrer" className="text-[#00d4aa] hover:opacity-70">
                    <ExternalLink size={14} />
                  </a>
                )}
                {!doc.is_verified && (
                  <button onClick={() => verifyDoc.mutate({ docId: doc.id })}
                    className="text-xs border border-[#1e2733] hover:border-[#00d4aa] hover:text-[#00d4aa] text-[#c8d5e8] px-3 py-1 rounded-lg font-display font-semibold transition-colors">
                    Verify
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── UBO TAB ── */}
      {tab === 'ubo' && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-[#4a5568] text-xs">Ultimate Beneficial Owners · CBN CDD 2023 · ≥5% threshold</p>
            <button onClick={() => setShowUBO(true)}
              className="flex items-center gap-1.5 bg-[#00d4aa] text-[#0a0d12] px-3 py-1.5 rounded-lg font-display font-bold text-xs hover:bg-[#00f0c0] transition-colors">
              <Plus size={13} /> Add UBO
            </button>
          </div>
          {c.ubos.length === 0 && (
            <div className="text-center py-12 border border-dashed border-[#1e2733] rounded-xl">
              <Users size={32} className="text-[#4a5568] mx-auto mb-3" />
              <p className="text-white font-display font-bold text-sm">No UBO records</p>
              <p className="text-[#4a5568] text-xs mt-1">
                {c.customer_type === 'corporate'
                  ? 'Add all beneficial owners with ≥5% ownership to meet CBN requirements.'
                  : 'UBO records are only required for corporate customers.'}
              </p>
            </div>
          )}
          {c.ubos.map(ubo => (
            <div key={ubo.id} className="bg-[#141924] border border-[#1e2733] rounded-xl flex items-center gap-4 p-4">
              <div className="w-10 h-10 rounded-lg bg-[#00d4aa]/10 border border-[#00d4aa]/20 flex items-center justify-center font-display font-black text-[#00d4aa] text-sm">
                {ubo.first_name[0]}{ubo.last_name[0]}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-display font-bold text-white text-sm">{ubo.first_name} {ubo.last_name}</span>
                  {ubo.is_controlling && <Badge variant="warn">Controlling</Badge>}
                  {ubo.is_pep && <Badge variant="warn">PEP</Badge>}
                </div>
                <div className="text-[#4a5568] text-[10px] mt-0.5">
                  {ubo.ownership_percentage}% ownership · {ubo.ownership_type} · {ubo.nationality}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── TIMELINE TAB ── */}
      {tab === 'timeline' && (
        <div className="space-y-2">
          {c.reviews.length === 0 && (
            <div className="text-center py-12 text-[#4a5568]">No review history yet</div>
          )}
          {c.reviews.map(r => (
            <div key={r.id} className="flex gap-4 p-4 bg-[#141924] border border-[#1e2733] rounded-xl">
              <div className={cls('w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
                r.new_status === 'approved' ? 'bg-[#00d4aa]/15' : r.new_status === 'rejected' ? 'bg-red-400/15' : 'bg-[#ff6b35]/15')}>
                {r.new_status === 'approved' ? <CheckCircle size={14} className="text-[#00d4aa]" /> :
                 r.new_status === 'rejected' ? <XCircle size={14} className="text-red-400" /> :
                 <AlertTriangle size={14} className="text-[#ff6b35]" />}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <span className="font-display font-bold text-white text-xs">{r.previous_status} → {r.new_status}</span>
                  <span className="text-[#4a5568] text-[10px]">by {r.reviewer_name}</span>
                  <span className="text-[#4a5568] text-[10px] ml-auto">{new Date(r.created_at).toLocaleDateString('en-NG')}</span>
                </div>
                {r.notes && <p className="text-[#c8d5e8] text-xs">{r.notes}</p>}
                {r.edd_reason && <p className="text-[#ff6b35] text-xs">EDD: {r.edd_reason}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── ALERTS TAB ── */}
      {tab === 'alerts' && (
        <div className="text-center py-12 border border-dashed border-[#1e2733] rounded-xl">
          <Shield size={32} className="text-[#4a5568] mx-auto mb-3" />
          <p className="text-white font-display font-bold text-sm">Alert detail in Phase 3</p>
          <p className="text-[#4a5568] text-xs mt-1">Full alert case management module coming next.</p>
        </div>
      )}

      {/* Modals */}
      <KYCReviewModal isOpen={showReview} onClose={() => setShowReview(false)}
        customerId={c.id} customerName={c.display_name} currentTier={c.kyc_tier} />
      <UBOModal isOpen={showUBO} onClose={() => setShowUBO(false)}
        customerId={c.id} customerName={c.display_name} />
    </div>
  );
}

// ── Router ────────────────────────────────────────────────────
export default function CustomersIndex() {
  return (
    <Routes>
      <Route index element={<CustomerList />} />
      <Route path=":id" element={<CustomerDetail />} />
    </Routes>
  );
}
