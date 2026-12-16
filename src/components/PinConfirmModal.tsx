import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { sanitizeIntegerInput } from '../utils/validation';
import { Modal } from './ui/Primitives';

export const DELETE_PIN = '1212';

export interface PinRequestOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
}

interface PinConfirmContextValue {
  requestPin: (options: PinRequestOptions) => void;
}

const PinConfirmContext = createContext<PinConfirmContextValue | null>(null);

export function usePinConfirm(): PinConfirmContextValue {
  const ctx = useContext(PinConfirmContext);
  if (!ctx) {
    throw new Error('usePinConfirm must be used inside PinConfirmProvider');
  }
  return ctx;
}

export const PinConfirmProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pending, setPending] = useState<PinRequestOptions | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pending) {
      setPinInput('');
      setError('');
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [pending]);

  const requestPin = useCallback((options: PinRequestOptions) => {
    setPending(options);
  }, []);

  const handleClose = () => {
    setPending(null);
    setPinInput('');
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending) return;
    if (pinInput.trim() !== DELETE_PIN) {
      setError('Galat PIN! Delete karne ke liye sahi 4-digit PIN daalein.');
      setPinInput('');
      inputRef.current?.focus();
      return;
    }
    const action = pending.onConfirm;
    setPending(null);
    setPinInput('');
    setError('');
    action();
  };

  return (
    <PinConfirmContext.Provider value={{ requestPin }}>
      {children}

      <Modal
        open={Boolean(pending)}
        onClose={handleClose}
        title={pending?.title || 'Confirm Delete with PIN'}
        subtitle="Security verification required before deleting"
        maxWidth="max-w-sm"
        zIndexClass="z-[70]"
      >
        {pending && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-rose-900">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p className="font-medium leading-relaxed">{pending.message}</p>
            </div>

            <div>
              <label
                htmlFor="delete-pin-input"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-700 mb-1.5"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                Enter 4-Digit Security PIN *
              </label>
              <input
                ref={inputRef}
                id="delete-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoComplete="off"
                value={pinInput}
                onChange={(e) => {
                  setPinInput(sanitizeIntegerInput(e.target.value).slice(0, 4));
                  setError('');
                }}
                placeholder="••••"
                className={`w-full px-4 py-2.5 rounded-xl border text-center text-lg font-bold tracking-[0.5em] focus:ring-2 focus:ring-rose-500 outline-none ${
                  error ? 'border-rose-500 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {error && <p className="text-[11px] text-rose-600 font-semibold mt-1.5">{error}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pinInput.length < 4}
                className="px-5 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white"
              >
                {pending.confirmLabel || 'Verify & Delete'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </PinConfirmContext.Provider>
  );
};
