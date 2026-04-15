import { useState } from 'react';
import { CheckCircle, XCircle, AlertTriangle, TrendingUp } from 'lucide-react';
import { Modal, Field, Select, Textarea, Button } from '../ui/index';
import { useKYCReview } from '../../hooks/useCustomers';
import clsx from 'clsx';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  customerName: string;
  currentTier: string;
}

const ACTIONS = [
  { key: 'approve', label: 'Approve KYC', icon: CheckCircle, color: 'accent', desc: 'Mark customer as KYC approved for current tier.' },
  { key: 'upgrade_tier', label: 'Approve & Upgrade Tier', icon: TrendingUp, color: 'blue', desc: 'Approve and upgrade to a higher KYC tier.' },
  { key: 'edd', label: 'Flag for EDD', icon: AlertTriangle, color: 'warn', desc: 'Require Enhanced Due Diligence before approval.' },
  { key: 'reject', label: 'Reject KYC', icon: XCircle, color: 'red', desc: 'Reject application. Customer notified with reason.' },
] as const;

const colorMap = {
  accent: 'border-accent bg-accent/8 text-accent',
  blue: 'border-blue-400 bg-blue-400/8 text-blue-400',
  warn: 'border-warn bg-warn/8 text-warn',
  red: 'border-red-400 bg-red-400/8 text-red-400',
};

export default function KYCReviewModal({ isOpen, onClose, customerId, customerName, currentTier }: Props) {
  const [action, setAction] = useState<string>('approve');
  const [tier, setTier] = useState('');
  const [notes, setNotes] = useState('');
  const [eddReason, setEddReason] = useState('');
  const review = useKYCReview(customerId);

  const handleSubmit = async () => {
    await review.mutateAsync({
      action,
      tier: action === 'upgrade_tier' ? tier : undefined,
      notes,
      edd_reason: action === 'edd' ? eddReason : undefined,
    });
    onClose();
    setNotes(''); setEddReason(''); setAction('approve');
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="KYC Review Decision"
      subtitle={customerName} size="md">
      <div className="px-6 py-5 space-y-4">
        {/* Action Selection */}
        <div className="grid grid-cols-2 gap-2">
          {ACTIONS.map(a => (
            <button key={a.key} onClick={() => setAction(a.key)}
              className={clsx(
                'flex items-start gap-2 p-3 rounded-lg border-2 text-left transition-all',
                action === a.key ? colorMap[a.color] : 'border-border hover:border-border/80'
              )}>
              <a.icon size={15} className={action === a.key ? '' : 'text-muted'} />
              <div>
                <div className={clsx('text-xs font-display font-bold', action === a.key ? '' : 'text-text-base')}>{a.label}</div>
                <div className="text-[10px] text-muted mt-0.5">{a.desc}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Tier upgrade selector */}
        {action === 'upgrade_tier' && (
          <Field label="Upgrade to Tier" required>
            <Select value={tier} onChange={e => setTier(e.target.value)}>
              <option value="">Select target tier</option>
              {currentTier !== 'tier2' && <option value="tier2">Tier 2 — Standard</option>}
              {currentTier !== 'tier3' && <option value="tier3">Tier 3 — Enhanced</option>}
            </Select>
          </Field>
        )}

        {/* EDD reason */}
        {action === 'edd' && (
          <Field label="EDD Reason" required hint="Document why Enhanced Due Diligence is required">
            <Textarea value={eddReason} onChange={e => setEddReason(e.target.value)}
              placeholder="e.g. Customer is a PEP, unusual transaction patterns, high-risk jurisdiction..." />
          </Field>
        )}

        {/* Notes */}
        <Field label={action === 'reject' ? 'Rejection Reason' : 'Review Notes'}
          required={action === 'reject'}>
          <Textarea value={notes} onChange={e => setNotes(e.target.value)}
            placeholder="Add review notes for audit trail..." rows={3} />
        </Field>

        <div className="p-3 bg-ink border border-border rounded-lg">
          <p className="text-muted text-[10px]">
            ⚠ This action will be permanently recorded in the audit log. Ensure all documents have been reviewed before approving.
          </p>
        </div>

        <div className="flex justify-between pt-2 border-t border-border">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            isLoading={review.isPending}
            variant={action === 'reject' ? 'danger' : action === 'edd' ? 'warn' : 'primary'}
            disabled={action === 'reject' && !notes}
          >
            Submit Decision
          </Button>
        </div>
      </div>
    </Modal>
  );
}
