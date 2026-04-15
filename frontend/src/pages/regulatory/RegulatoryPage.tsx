import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { BarChart2, Shield, CheckCircle, AlertTriangle, Database, Zap, Plus, X, RefreshCw } from 'lucide-react';
import { AreaChart, Area, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import clsx from 'clsx';
import api from '../../lib/api';
import toast from 'react-hot-toast';

const fmt = (n: number) => n >= 1e9 ? `\u20a6${(n/1e9).toFixed(1)}B` : n >= 1e6 ? `\u20a6${(n/1e6).toFixed(1)}M` : `\u20a6${Number(n||0).toLocaleString()}`;
const riskColors: Record<string,string> = { low:'#00d4aa', medium:'#f5c842', high:'#ff6b35', critical:'#ef4444' };

function Bdg({ children, v='muted' }: { children: React.ReactNode; v?: string }) {
  const s: Record<string,string> = { accent:'text-[#00d4aa] bg-[#00d4aa]/10 border-[#00d4aa]/25', warn:'text-[#ff6b35] bg-[#ff6b35]/10 border-[#ff6b35]/25', gold:'text-[#f5c842] bg-[#f5c842]/10 border-[#f5c842]/25', blue:'text-blue-400 bg-blue-400/10 border-blue-400/25', muted:'text-[#4a5568] bg-white/5 border-white/10', red:'text-red-400 bg-red-400/10 border-red-400/25' };
  return <span className={clsx('inline-flex items-center text-[9px] px-2 py-0.5 rounded-full border font-display font-bold uppercase tracking-wide', s[v]||s.muted)}>{children}</span>;
}

function SR({ label, value, color='text-white' }: { label: string; value: any; color?: string }) {
  return (
    <div className="flex justify-between py-2 border-b border-[#1e2733] last:border-0">
      <span className="text-[#4a5568] text-[10px]">{label}</span>
      <span className={clsx('text-xs font-display font-semibold', color)}>{value ?? '\u2014'}</span>
    </div>
  );
}

export default function RegulatoryPage() {
  const [showSub, setShowSub] = useState(false);
  const qc = useQueryClient();
  const [subForm, setSubForm] = useState<any>({});

  const { data, isLoading } = useQuery({ queryKey:['reg-dashboard'], queryFn:()=>api.get('/regulatory/dashboard').then(r=>r.data.data), staleTime:60000 });
  const { data: bo, refetch: refetchBo, isFetching: boFetch } = useQuery({ queryKey:['bankone-status'], queryFn:()=>api.get('/regulatory/bankone-status').then(r=>r.data.data), staleTime:30000 });
  const { data: subs } = useQuery({ queryKey:['submissions'], queryFn:()=>api.get('/regulatory/submissions').then(r=>r.data.data) });
  const { mutate: createSub, isPending: subPending } = useMutation({
    mutationFn:(d:any)=>api.post('/regulatory/submissions',d).then(r=>r.data),
    onSuccess:()=>{ qc.invalidateQueries({queryKey:['submissions']}); toast.success('Logged'); setShowSub(false); setSubForm({}); },
    onError:()=>toast.error('Failed'),
  });

  const score = data?.compliance_score;
  const scoreColor = score?.overall >= 90 ? '#00d4aa' : score?.overall >= 85 ? '#f5c842' : '#ff6b35';
  const inp = 'w-full bg-[#0a0d12] border border-[#1e2733] rounded-lg px-3 py-2 text-white text-xs placeholder-[#4a5568] focus:outline-none focus:border-[#00d4aa]';
  const lbl = 'block text-[10px] font-display font-bold text-[#c8d5e8] uppercase tracking-wider mb-1.5';

  const TT = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return <div className="bg-[#141924] border border-[#1e2733] rounded-lg p-2 text-xs"><p className="font-display font-bold text-white mb-1">{label}</p>{payload.map((p:any)=><div key={p.name} className="flex items-center gap-2"><div className="w-1.5 h-1.5 rounded-full" style={{background:p.color}}/><span className="text-[#4a5568]">{p.name}:</span><span className="text-white">{typeof p.value==='number'&&p.value>10000?fmt(p.value):p.value}</span></div>)}</div>;
  };

  const coreApis = ['Account/CreateCustomerAndAccount','Account/GetTransactions','Account/BankOneBalanceEnquiry','Account/GetActiveSavingsAccountsByCustomerID','Account/GenerateStatement','Account/UpdateAccountTier','Customer/GetByAccountNo','Customer/UpdateCustomer','Loan/GetLoansByCustomerId','FixedDeposit/GetByAccountNumber','Cards/GetCustomerCards'];
  const channelApis = ['CoreTransactions/Credit','CoreTransactions/Debit','CoreTransactions/Reversal','CoreTransactions/TransactionStatusConfirmation','Transfer/NameEnquiry','Transfer/IntraBankTransfer','Cards/HotlistCustomerCard'];

  const checks = [
    ['Customer KYC (3-Tier BVN/NIN)',true,'Phase 2'],['PEP Identification & EDD',true,'Phase 2+4'],
    ['Sanctions Screening (OFAC/UN/CBN)',true,'Phase 4'],['Fuzzy Name Matching',true,'Phase 4'],
    ['Transaction Monitoring (TMS)',true,'Phase 3'],['Rule Engine (7 CBN rules)',true,'Phase 3'],
    ['AI/ML Risk Scoring',true,'Phase 3'],['CTR Auto-trigger (cash \u2265\u20a65M)',true,'Phase 3'],
    ['UBO Disclosure (CBN CDD \u22655%)',true,'Phase 2'],['SAR / CTR / FTR Filing',true,'Phase 5'],
    ['NFIU goAML Submission',true,'Phase 5'],['BankOne CoreBanking Sync',true,'Phase 7'],
    ['BankOne Channels (Credit/Debit)',true,'Phase 7'],['BankOne Account Creation Push',true,'Phase 7'],
    ['BankOne Name Enquiry + Transfer',true,'Phase 7'],['BankOne Card Hotlisting',true,'Phase 7'],
    ['NDPR / NDA 2023 Consent',true,'Phase 2'],['Audit Trail (immutable)',true,'All Phases'],
    ['RBAC (4 roles)',true,'Phase 1'],['NIBSS BVN Real-time',false,'Add API key'],
    ['MFA 2-Factor Auth',false,'Deploy config'],['Encryption at Rest',false,'Supabase default'],
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display font-black text-xl text-white flex items-center gap-2"><BarChart2 size={20} className="text-[#00d4aa]"/>Regulatory Reporting</h1>
          <p className="text-[#4a5568] text-xs mt-0.5">CBN \u00b7 NFIU \u00b7 FATF \u00b7 BankOne CoreBanking + Channels dual-API integration</p>
        </div>
        <button onClick={()=>setShowSub(true)} className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs transition-colors"><Plus size={14}/>Log Submission</button>
      </div>

      {isLoading ? <div className="flex justify-center py-20"><div className="w-8 h-8 rounded-full border-2 border-[#1e2733] border-t-[#00d4aa] animate-spin"/></div> : <>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Score */}
        <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
          <div className="text-[10px] font-display font-bold text-[#4a5568] uppercase tracking-wider mb-3">CBN Compliance Score</div>
          <div className="text-center mb-4">
            <div className="font-display font-black" style={{fontSize:52,color:scoreColor,lineHeight:1}}>{score?.overall??'\u2014'}%</div>
            <div className="text-[#4a5568] text-xs mt-1">CBN Benchmark: {score?.benchmark}%</div>
          </div>
          <div className="space-y-2 mb-4">
            {([['KYC',score?.kyc,'#0066ff'],['AML',score?.aml,'#ff6b35'],['SAR/CTR',score?.sar,'#f5c842']] as [string,number,string][]).map(([l,v,c])=>(
              <div key={l} className="flex items-center gap-2">
                <span className="text-[#4a5568] text-[10px] w-14">{l}</span>
                <div className="flex-1 h-1.5 bg-[#1e2733] rounded-full overflow-hidden"><div className="h-full rounded-full" style={{width:`${Math.min(v||0,100)}%`,background:c}}/></div>
                <span className="text-white text-[10px] font-display font-bold w-8 text-right">{v??0}%</span>
              </div>
            ))}
          </div>
          <div className={clsx('flex items-center justify-center gap-2 px-3 py-2 rounded-lg border', score?.status==='compliant'?'bg-[#00d4aa]/8 border-[#00d4aa]/25':'bg-[#ff6b35]/8 border-[#ff6b35]/25')}>
            {score?.status==='compliant'?<CheckCircle size={12} className="text-[#00d4aa]"/>:<AlertTriangle size={12} className="text-[#ff6b35]"/>}
            <span className={clsx('text-xs font-display font-bold',score?.status==='compliant'?'text-[#00d4aa]':'text-[#ff6b35]')}>{score?.status==='compliant'?'COMPLIANT':'AT RISK'}</span>
          </div>
        </div>
        {/* KYC */}
        <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-sm mb-4">KYC Metrics</h3>
          <SR label="Total Customers" value={parseInt(data?.kyc?.total||0).toLocaleString()} color="text-white"/>
          <SR label="KYC Approved" value={parseInt(data?.kyc?.approved||0).toLocaleString()} color="text-[#00d4aa]"/>
          <SR label="Pending" value={parseInt(data?.kyc?.pending||0).toLocaleString()} color="text-[#f5c842]"/>
          <SR label="EDD Required" value={parseInt(data?.kyc?.edd||0).toLocaleString()} color="text-[#ff6b35]"/>
          <SR label="PEP Customers" value={parseInt(data?.kyc?.pep||0).toLocaleString()} color="text-purple-400"/>
          <SR label="Approval Rate" value={`${data?.kyc?.approval_rate||0}%`} color="text-[#00d4aa]"/>
        </div>
        {/* SAR */}
        <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-sm mb-4">SAR / CTR / FTR (90 days)</h3>
          <SR label="SAR Filed" value={data?.sar?.sar} color="text-[#ff6b35]"/>
          <SR label="CTR Filed" value={data?.sar?.ctr} color="text-[#f5c842]"/>
          <SR label="FTR Filed" value={data?.sar?.ftr} color="text-purple-400"/>
          <SR label="NFIU Submitted" value={data?.sar?.nfiu_submitted} color="text-[#00d4aa]"/>
          <SR label="Pending Filing" value={data?.sar?.pending} color="text-[#ff6b35]"/>
          <SR label="Open Alerts" value={data?.aml?.open} color="text-[#ff6b35]"/>
        </div>
      </div>

      {/* BankOne dual-API */}
      <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e2733]">
          <div className="flex items-center gap-3">
            <h3 className="font-display font-bold text-white text-sm">BankOne Dual-API Integration</h3>
            <Bdg v={bo?.health?.core_connected?'accent':'red'}>Core {bo?.health?.core_connected?'Live':'Down'}</Bdg>
            <Bdg v={bo?.health?.channels_connected?'accent':'red'}>Channels {bo?.health?.channels_connected?'Live':'Down'}</Bdg>
            <Bdg v={bo?.health?.env==='production'?'gold':'blue'}>{bo?.health?.env||'staging'}</Bdg>
          </div>
          <button onClick={()=>refetchBo()} className="text-[#4a5568] hover:text-[#00d4aa] transition-colors"><RefreshCw size={13} className={boFetch?'animate-spin':''}/></button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="p-5 border-r border-[#1e2733]">
            <div className="flex items-center gap-2 mb-3"><Database size={12} className="text-blue-400"/><span className="text-blue-400 text-[10px] font-display font-bold uppercase tracking-wider">CoreBanking API</span></div>
            <div className="bg-[#0a0d12] rounded-lg p-2 mb-3 space-y-1">
              <p className="text-[#4a5568] text-[9px] font-mono">{bo?.core_base_url||'/BankOneWebAPI/api'}</p>
              <p className="text-[9px] text-[#4a5568]">Auth: <span className="text-[#00d4aa]">?authToken= (query param)</span></p>
              <p className="text-[9px] text-[#4a5568]">Inst Code: <span className="text-white font-mono">{bo?.institution_code||'\u2014'}</span></p>
            </div>
            {(bo?.core_apis||coreApis).map((e:string)=><div key={e} className="text-[8px] font-mono text-[#4a5568] flex items-center gap-1.5 mb-0.5"><div className="w-1 h-1 rounded-full bg-blue-400 flex-shrink-0"/>{e}</div>)}
          </div>
          <div className="p-5">
            <div className="flex items-center gap-2 mb-3"><Zap size={12} className="text-[#f5c842]"/><span className="text-[#f5c842] text-[10px] font-display font-bold uppercase tracking-wider">Channels API</span></div>
            <div className="bg-[#0a0d12] rounded-lg p-2 mb-3 space-y-1">
              <p className="text-[#4a5568] text-[9px] font-mono">{bo?.channels_base_url||'/thirdpartyapiservice/apiservice'}</p>
              <p className="text-[9px] text-[#4a5568]">Auth: <span className="text-[#f5c842]">Token in request body</span></p>
              <p className="text-[9px] text-[#4a5568]">Amounts: <span className="text-[#f5c842]">kobo (NGN \u00d7 100)</span></p>
              <p className="text-[9px] text-[#4a5568]">NIBSS Code: <span className="text-white font-mono">{bo?.nibss_code||'\u2014'}</span></p>
            </div>
            {(bo?.channels_apis||channelApis).map((e:string)=><div key={e} className="text-[8px] font-mono text-[#4a5568] flex items-center gap-1.5 mb-0.5"><div className="w-1 h-1 rounded-full bg-[#f5c842] flex-shrink-0"/>{e}</div>)}
            <div className="mt-3 pt-3 border-t border-[#1e2733]"><SR label="Synced Today" value={<span className="text-[#00d4aa] font-bold">{parseInt(bo?.sync?.synced_today||0).toLocaleString()} txns</span>}/></div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-[#141924] border border-[#1e2733] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-sm mb-4">Transaction Volume \u2014 6 months</h3>
          <ResponsiveContainer width="100%" height={150}>
            <AreaChart data={data?.monthly_trend||[]} margin={{left:-20,right:5,top:5,bottom:0}}>
              <defs><linearGradient id="vgReg" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0066ff" stopOpacity={0.3}/><stop offset="95%" stopColor="#0066ff" stopOpacity={0}/></linearGradient></defs>
              <XAxis dataKey="month" tick={{fill:'#4a5568',fontSize:10}} axisLine={false} tickLine={false}/>
              <YAxis tick={{fill:'#4a5568',fontSize:10}} axisLine={false} tickLine={false}/>
              <Tooltip content={<TT/>}/>
              <Area type="monotone" dataKey="volume" name="Volume" stroke="#0066ff" fill="url(#vgReg)" strokeWidth={2}/>
              <Area type="monotone" dataKey="flagged" name="Flagged" stroke="#ff6b35" fill="none" strokeWidth={2} strokeDasharray="4 2"/>
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-[#141924] border border-[#1e2733] rounded-xl p-5">
          <h3 className="font-display font-bold text-white text-sm mb-4">Risk Portfolio</h3>
          <ResponsiveContainer width="100%" height={120}><PieChart><Pie data={data?.risk_portfolio||[]} dataKey="count" nameKey="risk_rating" cx="50%" cy="50%" innerRadius={35} outerRadius={55} strokeWidth={0}>{(data?.risk_portfolio||[]).map((e:any)=><Cell key={e.risk_rating} fill={riskColors[e.risk_rating]||'#4a5568'}/>)}</Pie><Tooltip contentStyle={{background:'#141924',border:'1px solid #1e2733',fontSize:11}}/></PieChart></ResponsiveContainer>
          <div className="space-y-1.5 mt-2">{(data?.risk_portfolio||[]).map((r:any)=><div key={r.risk_rating} className="flex items-center justify-between text-xs"><div className="flex items-center gap-2"><div className="w-2 h-2 rounded-full" style={{background:riskColors[r.risk_rating]}}/><span className="text-[#4a5568] capitalize">{r.risk_rating}</span></div><span className="text-white font-semibold">{r.count}</span></div>)}</div>
        </div>
      </div>

      {/* Checklist */}
      <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1e2733] flex items-center gap-2"><Shield size={14} className="text-[#00d4aa]"/><h3 className="font-display font-bold text-white text-sm">CBN AML Baseline Standards 2025 \u2014 Full Coverage</h3></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
          {checks.map(([req,live,phase])=>(
            <div key={String(req)} className={clsx('flex items-start gap-3 p-4 border-b border-r border-[#1e2733]',!live&&'bg-[#0a0d12]/30')}>
              <div className={clsx('w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-0.5',live?'bg-[#00d4aa]/15 text-[#00d4aa]':'bg-[#f5c842]/15 text-[#f5c842]')}>{live?<CheckCircle size={11}/>:<AlertTriangle size={10}/>}</div>
              <div><div className="text-white text-xs font-display font-semibold">{String(req)}</div><div className={clsx('text-[9px] mt-0.5',live?'text-[#00d4aa]':'text-[#f5c842]')}>{String(phase)}</div></div>
            </div>
          ))}
        </div>
      </div>

      {subs?.length > 0 && (
        <div className="bg-[#141924] border border-[#1e2733] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e2733]"><h3 className="font-display font-bold text-white text-sm">Regulatory Submissions</h3><button onClick={()=>setShowSub(true)} className="text-[#00d4aa] text-[10px] font-display font-bold hover:underline">+ Log</button></div>
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="border-b border-[#1e2733] bg-[#0a0d12]/40">{['Ref','Regulator','Period','Category','By','Date','Status'].map(h=><th key={h} className="px-4 py-3 text-left font-display font-bold text-[#4a5568] text-[10px] uppercase tracking-wider whitespace-nowrap">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#1e2733]">{subs.map((s:any)=><tr key={s.id} className="hover:bg-white/[0.02]"><td className="px-4 py-3 font-mono text-[#4a5568] text-[10px]">{s.submission_ref}</td><td className="px-4 py-3"><Bdg v="blue">{s.regulator}</Bdg></td><td className="px-4 py-3 text-[#c8d5e8]">{s.report_period}</td><td className="px-4 py-3 text-[#c8d5e8]">{s.report_category||'\u2014'}</td><td className="px-4 py-3 text-[#c8d5e8]">{s.submitted_by_name}</td><td className="px-4 py-3 text-[#4a5568] text-[10px]">{new Date(s.submitted_at).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'2-digit'})}</td><td className="px-4 py-3"><Bdg v="accent">{s.status}</Bdg></td></tr>)}</tbody></table></div>
        </div>
      )}

      </>}

      {showSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/70" onClick={()=>setShowSub(false)}/>
          <div className="relative bg-[#141924] border border-[#1e2733] rounded-2xl w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#1e2733]"><h2 className="font-display font-bold text-white text-sm">Log Regulatory Submission</h2><button onClick={()=>setShowSub(false)} className="text-[#4a5568] hover:text-white"><X size={16}/></button></div>
            <div className="px-6 py-5 space-y-3">
              <div><label className={lbl}>Regulator *</label><select className={inp} onChange={e=>setSubForm((p:any)=>({...p,regulator:e.target.value}))}><option value="">Select</option><option>CBN</option><option>NFIU</option><option>SCUML</option></select></div>
              <div><label className={lbl}>Report Period *</label><input className={inp} placeholder="2026-03" onChange={e=>setSubForm((p:any)=>({...p,report_period:e.target.value}))}/></div>
              <div><label className={lbl}>Category</label><input className={inp} placeholder="Monthly AML Report" onChange={e=>setSubForm((p:any)=>({...p,report_category:e.target.value}))}/></div>
              <div><label className={lbl}>Notes</label><textarea rows={2} className={inp+' resize-none'} onChange={e=>setSubForm((p:any)=>({...p,notes:e.target.value}))}/></div>
            </div>
            <div className="px-6 py-4 border-t border-[#1e2733] flex justify-between"><button onClick={()=>setShowSub(false)} className="px-4 py-2 border border-[#1e2733] rounded-lg text-[#c8d5e8] text-xs font-display font-semibold hover:border-[#00d4aa] transition-colors">Cancel</button><button onClick={()=>createSub(subForm)} disabled={subPending||!subForm.regulator||!subForm.report_period} className="flex items-center gap-2 bg-[#00d4aa] hover:bg-[#00f0c0] text-[#0a0d12] px-4 py-2 rounded-lg font-display font-bold text-xs disabled:opacity-50 transition-colors">{subPending&&<RefreshCw size={12} className="animate-spin"/>}Log</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
