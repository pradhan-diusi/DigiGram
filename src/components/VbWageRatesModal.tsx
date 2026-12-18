import React, { useEffect, useState } from 'react';
import { IndianRupee } from 'lucide-react';
import type { VbGramWageRates } from '../types';
import { formatINR } from '../utils/format';
import { sanitizeIntegerInput } from '../utils/validation';
import { Modal } from './ui/Primitives';

interface VbWageRatesModalProps {
  open: boolean;
  onClose: () => void;
  currentRates: VbGramWageRates;
  onSave: (rates: VbGramWageRates, options?: { syncExistingAttendance?: boolean }) => void;
}

export const VbWageRatesModal: React.FC<VbWageRatesModalProps> = ({
  open,
  onClose,
  currentRates,
  onSave,
}) => {
  const [skilledWage, setSkilledWage] = useState<string>('');
  const [unskilledWage, setUnskilledWage] = useState<string>('');
  const [syncExisting, setSyncExisting] = useState(true);

  useEffect(() => {
    if (open) {
      setSkilledWage(currentRates.skilledWage > 0 ? String(currentRates.skilledWage) : '');
      setUnskilledWage(currentRates.unskilledWage > 0 ? String(currentRates.unskilledWage) : '');
      setSyncExisting(true);
    }
  }, [open, currentRates.skilledWage, currentRates.unskilledWage]);

  const parsedSkilled = skilledWage === '' ? 0 : Number(skilledWage);
  const parsedUnskilled = unskilledWage === '' ? 0 : Number(unskilledWage);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(
      {
        skilledWage: parsedSkilled,
        unskilledWage: parsedUnskilled,
      },
      { syncExistingAttendance: syncExisting }
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="VB-GRAM-G Labour Wage Rates"
      subtitle="Set daily wage rates for Skilled and Unskilled labour across all VB-GRAM-G projects"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-orange-50/70 border border-orange-200 rounded-xl p-3 text-xs text-slate-700 flex items-start gap-2">
          <IndianRupee className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
          <span>
            Saving these rates automatically updates assigned workers and daily rates across all
            VB-GRAM-G projects based on each worker&apos;s category (Skilled / Unskilled).
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Skilled Labour Wage (₹/day)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={skilledWage}
              onChange={(e) => setSkilledWage(sanitizeIntegerInput(e.target.value))}
              placeholder="e.g., 600"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:ring-2 focus:ring-orange-500 outline-none"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">
              Current: {formatINR(parsedSkilled)}/day
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Unskilled Labour Wage (₹/day)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={unskilledWage}
              onChange={(e) => setUnskilledWage(sanitizeIntegerInput(e.target.value))}
              placeholder="e.g., 237"
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:ring-2 focus:ring-orange-500 outline-none"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">
              Current: {formatINR(parsedUnskilled)}/day
            </span>
          </div>
        </div>

        <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={syncExisting}
            onChange={(e) => setSyncExisting(e.target.checked)}
            className="mt-0.5 rounded border-slate-300 text-orange-600 focus:ring-orange-500"
          />
          <span>
            Also update existing VB-GRAM-G project attendance entries to calculate day pay using
            these rates
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-xl text-sm font-bold bg-orange-600 hover:bg-orange-700 text-white"
          >
            Save &amp; Apply to Projects
          </button>
        </div>
      </form>
    </Modal>
  );
};
