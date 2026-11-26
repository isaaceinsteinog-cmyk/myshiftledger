import React, { useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock, RotateCcw, X } from 'lucide-react';
import { UserAccount } from '../types';

import { apiLogin } from '../utils/api';

interface ResetDataModalProps {
  user: UserAccount;
  entryCount: number;
  onClose: () => void;
  onConfirmReset: (password: string) => Promise<string | null>;
}

export const ResetDataModal: React.FC<ResetDataModalProps> = ({
  user,
  entryCount,
  onClose,
  onConfirmReset,
}) => {
  const [step, setStep] = useState<'password' | 'confirm'>('password');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password) {
      setError('Please enter your password to continue.');
      return;
    }

    setBusy(true);
    try {
      await apiLogin(user.email, password);
      setStep('confirm');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Incorrect password. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleFinalConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const serverError = await onConfirmReset(password);
      if (serverError) {
        setError(serverError);
        setStep('password');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <h2
              id="reset-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              Reset All Data
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reset dialog"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-200 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'password' ? (
          <form onSubmit={handleVerifyPassword} className="p-6 space-y-4">
            <p className="text-sm text-slate-600 dark:text-zinc-200 leading-relaxed">
              Enter your account password to verify your identity before resetting all{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {entryCount}
              </span>{' '}
              attendance {entryCount === 1 ? 'entry' : 'entries'} for{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {user.email}
              </span>
              .
            </p>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="reset-password-input"
                className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5"
              >
                Account Password
              </label>
              <div className="relative">
                <input
                  id="reset-password-input"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40 focus:border-rose-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-700 dark:text-zinc-200 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 text-sm font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                <span>{busy ? 'Verifying...' : 'Verify Password'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 space-y-1.5">
              <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
                Password verified — Confirm permanent reset
              </p>
              <p className="text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                This will permanently clear all{' '}
                <span className="font-mono font-bold">{entryCount}</span> logged attendance{' '}
                {entryCount === 1 ? 'entry' : 'entries'} and reset your salary totals to zero. Your account login and shift settings will stay saved.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 text-sm font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleFinalConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff0000] hover:opacity-90 disabled:opacity-60 text-white text-sm font-semibold transition-opacity cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{busy ? 'Resetting...' : 'Confirm Reset All Data'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
