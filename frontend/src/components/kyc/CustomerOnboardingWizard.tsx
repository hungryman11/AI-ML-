import { useState } from 'react';
import { User, Building2, CheckCircle, Upload, Users } from 'lucide-react';
import clsx from 'clsx';
import {
  Modal, StepIndicator, Field, Input, Select, Textarea, Button
} from '../ui/index';
import { useCreateCustomer, useVerifyBVN } from '../../hooks/useCustomers';

const STEPS = ['Type', 'Identity', 'Contact', 'Financial'];

const NIGERIAN_STATES = [
  'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno',
  'Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo',
  'Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa',
  'Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba',
  'Yobe','Zamfara'
];

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function CustomerOnboardingWizard({ isOpen, onClose }: Props) {
  const [step, setStep] = useState(0);
  const [customerType, setCustomerType] = useState<'individual' | 'corporate'>('individual');
  const [bvnVerified, setBvnVerified] = useState(false);
  const [bvnError, setBvnError] = useState('');

  const createCustomer = useCreateCustomer();
  const verifyBVN = useVerifyBVN();

  const [form, setForm] = useState<Record<string, any>>({
    customer_type: 'individual',
    kyc_tier: 'tier1',
    nationality: 'NGA',
    country: 'NGA',
  });

  const set = (key: string, value: any) => setForm(p => ({ ...p, [key]: value }));

  const handleBVNVerify = async () => {
    setBvnError('');
    try {
      const result = await verifyBVN.mutateAsync({
        bvn: form.bvn,
        first_name: form.first_name,
        last_name: form.last_name,
      });
      if (result.verified) {
        setBvnVerified(true);
      } else {
        setBvnError('BVN could not be verified. Check the number and try again.');
      }
    } catch {
      setBvnError('BVN verification service unavailable. Proceed manually.');
    }
  };

  const handleSubmit = async () => {
    try {
      await createCustomer.mutateAsync({ ...form, customer_type: customerType });
      onClose();
      setStep(0);
      setForm({ customer_type: 'individual', kyc_tier: 'tier1', nationality: 'NGA', country: 'NGA' });
      setBvnVerified(false);
    } catch {
      // error handled in hook
    }
  };

  const isIndividual = customerType === 'individual';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Onboard New Customer"
      subtitle="CBN KYC 3-Tier Framework" size="lg">
      <div className="px-6 py-5">
        <StepIndicator steps={STEPS} current={step} />

        {/* ── Step 0: Customer Type ───────────────────────── */}
        {step === 0 && (
          <div className="space-y-4">
            <p className="text-muted text-xs mb-4">Select the type of customer being onboarded.</p>
            <div className="grid grid-cols-2 gap-3">
              {([
                { type: 'individual', icon: User, label: 'Individual', desc: 'Natural person · BVN/NIN required' },
                { type: 'corporate', icon: Building2, label: 'Corporate', desc: 'Company · CAC RC Number · UBO required' },
              ] as const).map(opt => (
                <button
                  key={opt.type}
                  onClick={() => { setCustomerType(opt.type); set('customer_type', opt.type); }}
                  className={clsx(
                    'flex flex-col items-start p-4 rounded-xl border-2 transition-all text-left',
                    customerType === opt.type
                      ? 'border-accent bg-accent/8'
                      : 'border-border hover:border-accent/40'
                  )}
                >
                  <opt.icon size={20} className={customerType === opt.type ? 'text-accent' : 'text-muted'} />
                  <div className="font-display font-bold text-white mt-2 text-sm">{opt.label}</div>
                  <div className="text-muted text-[10px] mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            <Field label="KYC Tier" required>
              <Select value={form.kyc_tier} onChange={e => set('kyc_tier', e.target.value)}>
                <option value="tier1">Tier 1 — Basic (BVN/NIN only, ≤ ₦50k daily)</option>
                <option value="tier2">Tier 2 — Standard (Photo ID, ≤ ₦200k daily)</option>
                <option value="tier3">Tier 3 — Enhanced (Full docs, unlimited)</option>
              </Select>
              <p className="text-muted text-[10px] mt-1">CBN Tiered KYC Framework — determines transaction limits</p>
            </Field>
          </div>
        )}

        {/* ── Step 1: Identity ────────────────────────────── */}
        {step === 1 && isIndividual && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <Field label="First Name" required>
                <Input value={form.first_name || ''} onChange={e => set('first_name', e.target.value)} placeholder="Emeka" />
              </Field>
              <Field label="Middle Name">
                <Input value={form.middle_name || ''} onChange={e => set('middle_name', e.target.value)} placeholder="Chukwu" />
              </Field>
              <Field label="Last Name" required>
                <Input value={form.last_name || ''} onChange={e => set('last_name', e.target.value)} placeholder="Okafor" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date of Birth" required>
                <Input type="date" value={form.date_of_birth || ''} onChange={e => set('date_of_birth', e.target.value)} />
              </Field>
              <Field label="Gender" required>
                <Select value={form.gender || ''} onChange={e => set('gender', e.target.value)}>
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
            </div>

            {/* BVN */}
            <Field label="BVN (Bank Verification Number)"
              hint="11-digit BVN — verified against NIBSS database">
              <div className="flex gap-2">
                <Input
                  value={form.bvn || ''}
                  onChange={e => { set('bvn', e.target.value); setBvnVerified(false); }}
                  placeholder="12345678901"
                  maxLength={11}
                  className="flex-1"
                />
                <Button
                  onClick={handleBVNVerify}
                  variant={bvnVerified ? 'ghost' : 'primary'}
                  isLoading={verifyBVN.isPending}
                  disabled={!form.bvn || form.bvn.length !== 11 || bvnVerified}
                >
                  {bvnVerified ? <><CheckCircle size={13} className="text-accent" /> Verified</> : 'Verify'}
                </Button>
              </div>
              {bvnError && <p className="text-warn text-[10px] mt-1">⚠ {bvnError}</p>}
              {bvnVerified && <p className="text-accent text-[10px] mt-1">✓ BVN verified via NIBSS</p>}
            </Field>

            <Field label="NIN (National Identification Number)" hint="11-digit NIN">
              <Input value={form.nin || ''} onChange={e => set('nin', e.target.value)}
                placeholder="98765432100" maxLength={11} />
            </Field>
          </div>
        )}

        {step === 1 && !isIndividual && (
          <div className="space-y-4">
            <Field label="Company Name" required>
              <Input value={form.company_name || ''} onChange={e => set('company_name', e.target.value)} placeholder="Adeyemi Holdings Ltd" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="CAC RC Number" required hint="Corporate Affairs Commission registration">
                <Input value={form.rc_number || ''} onChange={e => set('rc_number', e.target.value)} placeholder="RC1234567" />
              </Field>
              <Field label="Tax Identification Number (TIN)">
                <Input value={form.tin || ''} onChange={e => set('tin', e.target.value)} placeholder="12345678-0001" />
              </Field>
            </div>
            <Field label="Date of Incorporation" required>
              <Input type="date" value={form.date_incorporated || ''} onChange={e => set('date_incorporated', e.target.value)} />
            </Field>
            <div className="p-3 bg-accent/5 border border-accent/20 rounded-lg">
              <div className="flex items-center gap-2 mb-1">
                <Users size={13} className="text-accent" />
                <span className="text-accent text-[10px] font-display font-bold uppercase tracking-wide">UBO Declaration Required</span>
              </div>
              <p className="text-muted text-[10px]">CBN requires disclosure of all beneficial owners with ≥5% ownership. You will be prompted to add UBO records after creating the customer profile.</p>
            </div>
          </div>
        )}

        {/* ── Step 2: Contact ─────────────────────────────── */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Email Address">
                <Input type="email" value={form.email || ''} onChange={e => set('email', e.target.value)} placeholder="customer@example.com" />
              </Field>
              <Field label="Phone Number" required>
                <Input value={form.phone || ''} onChange={e => set('phone', e.target.value)} placeholder="+2348012345678" />
              </Field>
            </div>
            <Field label="Address Line 1" required>
              <Input value={form.address_line1 || ''} onChange={e => set('address_line1', e.target.value)} placeholder="12 Broad Street" />
            </Field>
            <Field label="Address Line 2">
              <Input value={form.address_line2 || ''} onChange={e => set('address_line2', e.target.value)} placeholder="Victoria Island" />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="City" required>
                <Input value={form.city || ''} onChange={e => set('city', e.target.value)} placeholder="Lagos" />
              </Field>
              <Field label="State" required>
                <Select value={form.state || ''} onChange={e => set('state', e.target.value)}>
                  <option value="">Select state</option>
                  {NIGERIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                </Select>
              </Field>
              <Field label="Country">
                <Select value={form.country || 'NGA'} onChange={e => set('country', e.target.value)}>
                  <option value="NGA">Nigeria</option>
                  <option value="GHA">Ghana</option>
                  <option value="GBR">United Kingdom</option>
                  <option value="USA">United States</option>
                </Select>
              </Field>
            </div>

            {/* Social Media (CBN CDD 2023) */}
            <div className="p-3 bg-ink border border-border rounded-lg space-y-3">
              <p className="text-[10px] font-display font-bold text-text-base uppercase tracking-wide">Social Media (CBN CDD 2023)</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="LinkedIn">
                  <Input value={form.social_media?.linkedin || ''} onChange={e => set('social_media', { ...form.social_media, linkedin: e.target.value })} placeholder="linkedin.com/in/..." />
                </Field>
                <Field label="Twitter / X">
                  <Input value={form.social_media?.twitter || ''} onChange={e => set('social_media', { ...form.social_media, twitter: e.target.value })} placeholder="@handle" />
                </Field>
              </div>
            </div>
          </div>
        )}

        {/* ── Step 3: Financial ───────────────────────────── */}
        {step === 3 && (
          <div className="space-y-4">
            {isIndividual && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Occupation">
                    <Input value={form.occupation || ''} onChange={e => set('occupation', e.target.value)} placeholder="Businessman" />
                  </Field>
                  <Field label="Employer Name">
                    <Input value={form.employer_name || ''} onChange={e => set('employer_name', e.target.value)} placeholder="Company name" />
                  </Field>
                </div>
                <Field label="Monthly Income Band">
                  <Select value={form.income_band || ''} onChange={e => set('income_band', e.target.value)}>
                    <option value="">Select range</option>
                    <option value="0-100k">₦0 – ₦100,000</option>
                    <option value="100k-500k">₦100,000 – ₦500,000</option>
                    <option value="500k-1M">₦500,000 – ₦1,000,000</option>
                    <option value="1M-5M">₦1M – ₦5M</option>
                    <option value="5M+">₦5M+</option>
                  </Select>
                </Field>
              </>
            )}

            <Field label="Source of Funds" required hint="Primary source of funds in this account">
              <Textarea value={form.source_of_funds || ''}
                onChange={e => set('source_of_funds', e.target.value)}
                placeholder="e.g. Salary, business proceeds, investment returns..." />
            </Field>

            {!isIndividual && (
              <Field label="Source of Wealth">
                <Textarea value={form.source_of_wealth || ''}
                  onChange={e => set('source_of_wealth', e.target.value)}
                  placeholder="e.g. Proceeds from trading activities..." />
              </Field>
            )}

            <Field label="Purpose of Account" required>
              <Select value={form.purpose_of_account || ''} onChange={e => set('purpose_of_account', e.target.value)}>
                <option value="">Select purpose</option>
                <option value="savings">Savings</option>
                <option value="business_transactions">Business Transactions</option>
                <option value="salary">Salary / Payroll</option>
                <option value="investment">Investment</option>
                <option value="import_export">Import / Export</option>
                <option value="remittance">Remittance</option>
                <option value="other">Other</option>
              </Select>
            </Field>

            {/* NDPR Consent */}
            <div className="p-4 bg-blue-400/5 border border-blue-400/20 rounded-lg space-y-3">
              <p className="text-blue-400 text-[10px] font-display font-bold uppercase tracking-wide">NDPR / NDA 2023 — Data Consent</p>
              {[
                { key: 'consent_data_processing', label: 'I consent to the processing of my personal data for AML/KYC compliance purposes.' },
                { key: 'consent_third_party', label: 'I consent to sharing my data with regulatory bodies (CBN, NFIU, NIBSS) as required by law.' },
                { key: 'consent_profiling', label: 'I consent to automated risk profiling and transaction monitoring.' },
              ].map(c => (
                <label key={c.key} className="flex items-start gap-3 cursor-pointer">
                  <input type="checkbox" checked={!!form[c.key]}
                    onChange={e => set(c.key, e.target.checked)}
                    className="mt-0.5 accent-[#00d4aa]" />
                  <span className="text-text-base text-[11px] leading-relaxed">{c.label}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* ── Navigation ──────────────────────────────────── */}
        <div className="flex items-center justify-between pt-6 mt-2 border-t border-border">
          <Button variant="ghost" onClick={() => step > 0 ? setStep(s => s - 1) : onClose()}>
            {step === 0 ? 'Cancel' : '← Back'}
          </Button>
          <div className="flex items-center gap-2">
            <span className="text-muted text-[10px]">Step {step + 1} of {STEPS.length}</span>
            {step < STEPS.length - 1 ? (
              <Button onClick={() => setStep(s => s + 1)}>
                Continue →
              </Button>
            ) : (
              <Button
                onClick={handleSubmit}
                isLoading={createCustomer.isPending}
                disabled={!form.consent_data_processing}
              >
                Create Customer
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
