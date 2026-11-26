import React, { useState } from 'react';
import {
  CalendarCheck,
  Eye,
  EyeOff,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { AttendanceEntry, ThemeMode, UserAccount } from '../types';
import { apiLogin, apiSignup } from '../utils/api';
import { formatShiftRange, getFirstOfMonthISO } from '../utils/date';
import { normalizeEmail } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthSuccess: (auth: {
    token: string;
    user: UserAccount;
    entries: AttendanceEntry[];
  }) => void;
  onAdminLogin: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  theme,
  onToggleTheme,
  onAuthSuccess,
  onAdminLogin,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Sign Up state
  const [fullName, setFullName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [salaryPerDay, setSalaryPerDay] = useState('500');
  const [currencySymbol, setCurrencySymbol] = useState('$');
  const [morningStart, setMorningStart] = useState('09:00');
  const [morningEnd, setMorningEnd] = useState('13:00');
  const [eveningStart, setEveningStart] = useState('15:00');
  const [eveningEnd, setEveningEnd] = useState('19:00');

  const handleModeSwitch = (nextMode: 'login' | 'signup') => {
    setMode(nextMode);
    setError(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalized = normalizeEmail(loginEmail);
    if (!normalized) {
      setError('Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      const auth = await apiLogin(normalized, loginPassword);
      onAuthSuccess(auth);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to log in. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const normalized = normalizeEmail(signupEmail);
    const rate = Number(salaryPerDay);

    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }
    if (!normalized || !normalized.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (signupPassword.length < 4) {
      setError('Password must be at least 4 characters long.');
      return;
    }
    if (!Number.isFinite(rate) || rate <= 0) {
      setError('Salary per day must be a positive number.');
      return;
    }
    if (!morningStart || !morningEnd || !eveningStart || !eveningEnd) {
      setError('Please specify both Morning and Evening shift timings.');
      return;
    }

    setSubmitting(true);
    try {
      const auth = await apiSignup({
        email: normalized,
        fullName: trimmedName,
        password: signupPassword,
        salaryPerDay: rate,
        morningStart,
        morningEnd,
        eveningStart,
        eveningEnd,
        morningShift: formatShiftRange(morningStart, morningEnd),
        eveningShift: formatShiftRange(eveningStart, eveningEnd),
        currencySymbol,
        trackingStartDate: getFirstOfMonthISO(),
      });
      onAuthSuccess(auth);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create account. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white transition-colors duration-200 flex flex-col">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center shadow-xs">
              <CalendarCheck className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              ShiftLedger
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-600" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Auth Grid */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Editorial Summary */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8">
            <div>
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mb-2">
                Attendance & Salary Tracker
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white text-balance leading-tight">
                Track every shift. Know your exact pay.
              </h1>
              <p className="mt-4 text-base text-slate-600 dark:text-white leading-relaxed">
                Log Full Days, Half Days, and Offs across your Morning and Evening shifts. Catch missed days automatically and export clean CSV payroll reports anytime.
              </p>
            </div>
          </div>

          {/* Right Auth Form Card */}
          <div className="lg:col-span-7 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl p-6 sm:p-8 flex flex-col justify-center">
            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-zinc-900 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Log In</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('signup')}
                className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Sign Up</span>
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm font-medium"
              >
                {error}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Welcome back
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-zinc-200 mt-1">
                    Log in with your email and password to view your attendance dashboard.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-slate-700 dark:text-white mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-slate-700 dark:text-white mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-sm"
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

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{submitting ? 'Logging in...' : 'Log In'}</span>
                </button>

                <p className="text-center text-sm text-slate-600 dark:text-zinc-200 pt-2">
                  New here?{' '}
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('signup')}
                    className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Create an account
                  </button>
                </p>
              </form>
            ) : (
              <form onSubmit={handleSignupSubmit} className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    Create your account
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-zinc-200 mt-1">
                    Set your daily salary and shift schedule to start tracking attendance.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="block text-sm font-medium text-slate-700 dark:text-white mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="signup-email"
                      className="block text-sm font-medium text-slate-700 dark:text-white mb-1.5"
                    >
                      Email Address
                    </label>
                    <input
                      id="signup-email"
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="alex@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="signup-password"
                      className="block text-sm font-medium text-slate-700 dark:text-white mb-1.5"
                    >
                      Create Password
                    </label>
                    <div className="relative">
                      <input
                        id="signup-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={4}
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder="Min 4 characters"
                        className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-sm"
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

                  <div>
                    <label
                      htmlFor="signup-salary"
                      className="block text-sm font-medium text-slate-700 dark:text-white mb-1.5"
                    >
                      Salary Per Day
                    </label>
                    <div className="flex gap-2">
                      <select
                        aria-label="Currency"
                        value={currencySymbol}
                        onChange={(e) => setCurrencySymbol(e.target.value)}
                        className="px-2.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-black text-slate-900 dark:text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      >
                        <option value="$">$</option>
                        <option value="₹">₹</option>
                        <option value="€">€</option>
                        <option value="£">£</option>
                      </select>
                      <input
                        id="signup-salary"
                        type="number"
                        min="1"
                        step="any"
                        required
                        value={salaryPerDay}
                        onChange={(e) => setSalaryPerDay(e.target.value)}
                        placeholder="500"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-sm font-mono tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Morning & Evening Shift Pickers */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-white">
                        Morning Shift Timing
                      </span>
                      <span className="text-[11px] font-mono text-teal-600 dark:text-teal-400">
                        {formatShiftRange(morningStart, morningEnd)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="morning-start"
                          className="block text-[11px] text-slate-500 dark:text-zinc-200 mb-1"
                        >
                          Start
                        </label>
                        <input
                          id="morning-start"
                          type="time"
                          required
                          value={morningStart}
                          onChange={(e) => setMorningStart(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="morning-end"
                          className="block text-[11px] text-slate-500 dark:text-zinc-200 mb-1"
                        >
                          End
                        </label>
                        <input
                          id="morning-end"
                          type="time"
                          required
                          value={morningEnd}
                          onChange={(e) => setMorningEnd(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black border border-slate-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-white">
                        Evening Shift Timing
                      </span>
                      <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                        {formatShiftRange(eveningStart, eveningEnd)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="evening-start"
                          className="block text-[11px] text-slate-500 dark:text-zinc-200 mb-1"
                        >
                          Start
                        </label>
                        <input
                          id="evening-start"
                          type="time"
                          required
                          value={eveningStart}
                          onChange={(e) => setEveningStart(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="evening-end"
                          className="block text-[11px] text-slate-500 dark:text-zinc-200 mb-1"
                        >
                          End
                        </label>
                        <input
                          id="evening-end"
                          type="time"
                          required
                          value={eveningEnd}
                          onChange={(e) => setEveningEnd(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? 'Creating account...' : 'Sign Up'}</span>
                </button>
              </form>
            )}

            <div className="mt-6 pt-5 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-center">
              <button
                type="button"
                onClick={onAdminLogin}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-800 dark:text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Login as Admin</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
