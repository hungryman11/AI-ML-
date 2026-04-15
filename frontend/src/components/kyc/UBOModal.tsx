import { useState } from 'react';
import { Info } from 'lucide-react';
import { Modal, Field, Input, Select, Button } from '../ui/index';
import { useAddUBO } from '../../hooks/useCustomers';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  customerId: string;
  customerName: string;
}

export default function UBOModal({ isOpen, onClose, customerId, customerName }: Props) {
  const addUBO = useAddUBO(customerId);
  const [form, setForm] = useState<Record<string, any>>({
    nationality: 'NGA',
    ownership_type: 'direct',
    is_controlling: false,
  });

  const set = (k: string, v: any) => setForm(p => ({ ...p, [k]: v }));

  const handleSubmit = async () => {
    try {
      await addUBO.mutateAsync({
        ...form,
        ownership_percentage: parseFloat(form.ownership_percentage),
        is_controlling: form.is_controlling || parseFloat(form.ownership_percentage) >= 25,
      });
      onClose();
      setForm({ nationality: 'NGA', ownership_type: 'direct', is_controlling: false });
    } catch {
      // handled in hook
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Add Beneficial Owner (UBO)"
      subtitle={`For: ${customerName}`} size="md">
      <div className="px-6 py-5 space-y-4">
        {/* CBN Notice */}
        <div className="flex items-start gap-2 p-3 bg-accent/5 border border-accent/20 rounded-lg">
          <Info size={13} className="text-accent flex-shrink-0 mt-0.5" />
          <div className="text-[10px] text-muted leading-relaxed">
            <strong className="text-text-base">CBN CDD 2023:</strong> Disclose all persons with ≥5% direct or indirect ownership.
            Persons with ≥25% ownership or effective control must be flagged as controlling.
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="First Name" required>
            <Input value={form.first_name || ''} onChange={e => set('first_name', e.target.value)} placeholder="Kelechi" />
          </Field>
          <Field label="Middle Name">
            <Input value={form.middle_name || ''} onChange={e => set('middle_name', e.target.value)} placeholder="Chidi" />
          </Field>
          <Field label="Last Name" required>
            <Input value={form.last_name || ''} onChange={e => set('last_name', e.target.value)} placeholder="Adeyemi" />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Date of Birth">
            <Input type="date" value={form.date_of_birth || ''} onChange={e => set('date_of_birth', e.target.value)} />
          </Field>
          <Field label="Nationality">
            <Select value={form.nationality} onChange={e => set('nationality', e.target.value)}>
              <option value="NGA">Nigerian</option>
              <option value="GHA">Ghanaian</option>
              <option value="GBR">British</option>
              <option value="USA">American</option>
              <option value="ZAF">South African</option>
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="BVN" hint="11-digit BVN">
            <Input value={form.bvn || ''} onChange={e => set('bvn', e.target.value)} placeholder="12345678901" maxLength={11} />
          </Field>
          <Field label="NIN">
            <Input value={form.nin || ''} onChange={e => set('nin', e.target.value)} placeholder="98765432100" maxLength={11} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Ownership %" required hint="Must be ≥ 5%">
            <Input
              type="number" min="5" max="100" step="0.1"
              value={form.ownership_percentage || ''}
              onChange={e => set('ownership_percentage', e.target.value)}
              placeholder="25.0"
            />
          </Field>
          <Field label="Ownership Type" required>
            <Select value={form.ownership_type} onChange={e => set('ownership_type', e.target.value)}>
              <option value="direct">Direct</option>
              <option value="indirect">Indirect</option>
              <option value="nominee">Nominee</option>
            </Select>
          </Field>
        </div>

        {/* Controlling interest flag */}
        <label className="flex items-start gap-3 cursor-pointer p-3 bg-warn/5 border border-warn/20 rounded-lg">
          <input type="checkbox" checked={!!form.is_controlling}
            onChange={e => set('is_controlling', e.target.checked)}
            className="mt-0.5 accent-[#ff6b35]" />
          <div>
            <span className="text-warn text-xs font-display font-bold">Controlling Person</span>
            <p className="text-muted text-[10px] mt-0.5">Check if this person exercises effective control of the entity (regardless of % ownership).</p>
          </div>
        </label>

        {parseFloat(form.ownership_percentage) >= 25 && (
          <div className="p-2 bg-warn/8 border border-warn/20 rounded-lg">
            <p className="text-warn text-[10px]">⚠ Ownership ≥25% — will be automatically flagged as controlling person per CBN requirements.</p>
          </div>
        )}

        <div className="flex justify-between pt-2 border-t border-border">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button
            onClick={handleSubmit}
            isLoading={addUBO.isPending}
            disabled={!form.first_name || !form.last_name || !form.ownership_percentage}
          >
            Add Beneficial Owner
          </Button>
        </div>
      </div>
    </Modal>
  );
}
