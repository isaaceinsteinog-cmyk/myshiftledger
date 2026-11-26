import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Save, UserCog, X } from 'lucide-react';
import { UserAccount } from '../types';
import { formatShiftRange, getTodayISO } from '../utils/date';

interface SettingsModalProps {
  user: UserAccount;
  onClose: () => void;
  onSave: (updated: UserAccount) => void | Promise<void>;
  onUpdatePassword: (
    existingPassword: string,
    newPassword: string
  ) => Promise<string | null>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  user,
  onClose,
  onSave,
  onUpdatePassword,
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'password'>('profile');

  // Profile & Shifts state
  const [fullName, setFullName] = useState(user.fullName);
  const [salaryPerDay, setSalaryPerDay] = useState(String(user.salaryPerDay));
  const [currencySymbol, setCurrencySymbol] = useState(user.currencySymbol || '$');
  const [morningStart, setMorningStart] = useState(user.morningStart || '09:00');
  const [morningEnd, setMorningEnd] = useState(user.morningEnd || '13:00');
  const [eveningStart, setEveningStart] = useState(user.eveningStart || '15:00');
  const [eveningEnd, setEveningEnd] = useState(user.eveningEnd || '19:00');
  const [trackingStartDate, setTrackingStartDate] = useState(user.trackingStartDate);
  const [error, setError] = useState<string | null>(null);

  // Change Password state
  const [existingPassword, setExistingPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showExistingPassword, setShowExistingPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const rate = Number(salaryPerDay);
    if (!fullName.trim()) {
      setError('Full name cannot be empty.');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError('Salary per day must be a positive number.');
      return;
    }
    if (!trackingStartDate) {
      setError('Please select a valid tracking start date.');
      return;
    }

    onSave({
      ...user,
      fullName: fullName.trim(),
      salaryPerDay: rate,
      currencySymbol,
      morningStart,
      morningEnd,
      eveningStart,
      eveningEnd,
      morningShift: formatShiftRange(morningStart, morningEnd),
      eveningShift: formatShiftRange(eveningStart, eveningEnd),
      trackingStartDate,
    });
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!existingPassword) {
      setPasswordError('Please enter your existing password.');
      return;
    }
    if (newPassword.length < 4) {
      setPasswordError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword === existingPassword) {
      setPasswordError('New password must be different from your existing password.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const serverError = await onUpdatePassword(existingPassword, newPassword);
      if (serverError) {
        setPasswordError(serverError);
        return;
      }
      setExistingPassword('');
      setNewPassword('');
    } finally {
      setUpdatingPassword(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h2
              id="settings-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-200">
              Account: {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-200 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setActiveTab('profile');
                setPasswordError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" />
              <span>Profile & Shifts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('password');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'password'
                  ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Change Password</span>
            </button>
          </div>
        </div>

        {activeTab === 'profile' ? (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="settings-name"
                className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5"
              >
                Full Name
              </label>
              <input
                id="settings-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="settings-salary"
                  className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5"
                >
                  Salary Per Day
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Currency symbol"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-black text-slate-900 dark:text-white text-sm"
                  >
                    <option value="$">$</option>
                    <option value="₹">₹</option>
                    <option value="€">€</option>
                    <option value="£">£</option>
                  </select>
                  <input
                    id="settings-salary"
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={salaryPerDay}
                    onChange={(e) => setSalaryPerDay(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white text-sm font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="settings-start-date"
                  className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5"
                >
                  Missing-Date Scan Start
                </label>
                <input
                  id="settings-start-date"
                  type="date"
                  max={getTodayISO()}
                  required
                  value={trackingStartDate}
                  onChange={(e) => setTrackingStartDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-white">
                    Morning Shift
                  </span>
                  <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400">
                    {formatShiftRange(morningStart, morningEnd)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    aria-label="Morning shift start"
                    required
                    value={morningStart}
                    onChange={(e) => setMorningStart(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-mono"
                  />
                  <input
                    type="time"
                    aria-label="Morning shift end"
                    required
                    value={morningEnd}
                    onChange={(e) => setMorningEnd(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-mono"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-zinc-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-white">
                    Evening Shift
                  </span>
                  <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                    {formatShiftRange(eveningStart, eveningEnd)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    aria-label="Evening shift start"
                    required
                    value={eveningStart}
                    onChange={(e) => setEveningStart(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-mono"
                  />
                  <input
                    type="time"
                    aria-label="Evening shift end"
                    required
                    value={eveningEnd}
                    onChange={(e) => setEveningEnd(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-mono"
                  />
                </div>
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
                style={{ backgroundColor: '#000000' }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePasswordSubmit} className="p-6 space-y-4">
            {passwordError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
              >
                {passwordError}
              </div>
            )}

            <div>
              <label
                htmlFor="existing-password"
                className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5"
              >
                Existing Password
              </label>
              <div className="relative">
                <input
                  id="existing-password"
                  type={showExistingPassword ? 'text' : 'password'}
                  required
                  value={existingPassword}
                  onChange={(e) => setExistingPassword(e.target.value)}
                  placeholder="Enter your current password"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowExistingPassword((prev) => !prev)}
                  aria-label={showExistingPassword ? 'Hide existing password' : 'Show existing password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-700 dark:text-zinc-200 dark:hover:text-white cursor-pointer"
                >
                  {showExistingPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-semibold text-slate-700 dark:text-white mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 4 characters"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-700 dark:text-zinc-200 dark:hover:text-white cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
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
                disabled={updatingPassword}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0086ff] hover:opacity-90 disabled:opacity-60 text-white text-sm font-semibold transition-opacity cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>{updatingPassword ? 'Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
