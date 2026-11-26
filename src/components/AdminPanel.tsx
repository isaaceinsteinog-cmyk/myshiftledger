import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Lock,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AttendanceEntry, FilterScope, ThemeMode, ToastMessage, UserAccount } from '../types';
import {
  apiAdminDeleteUser,
  apiAdminFetchUsers,
  apiAdminLock,
  apiAdminUnlock,
  apiAdminUpdatePassword,
  getWebSocketUrl,
  UserWithEntries,
} from '../utils/api';
import { exportAttendanceCSV } from '../utils/csv';
import {
  calculateEarnedAmount,
  formatCurrency,
  formatDisplayDate,
  formatMonthLabel,
  getCurrentMonthISO,
  getDayOfWeek,
  getTodayISO,
} from '../utils/date';
import { PWAInstallButton } from './PWAInstallButton';

interface AdminPanelProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onNotify: (text: string, type?: ToastMessage['type']) => void;
  onBackToUserLogin?: () => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  theme,
  onToggleTheme,
  onNotify,
  onBackToUserLogin,
}) => {
  // In-memory admin token (never stored in localStorage/sessionStorage so server lock revokes immediately)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  // Real-time users snapshot from server
  const [usersData, setUsersData] = useState<UserWithEntries[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Selected user inspection (strictly read-only attendance)
  const [selectedUserEmail, setSelectedUserEmail] = useState<string | null>(null);
  const [detailScope, setDetailScope] = useState<FilterScope>('all');
  const [detailMonth, setDetailMonth] = useState<string>(() => getCurrentMonthISO());

  // Delete user confirmation modal
  const [userToDelete, setUserToDelete] = useState<UserWithEntries | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  // Admin password change modal
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentAdminPw, setCurrentAdminPw] = useState('');
  const [newAdminPw, setNewAdminPw] = useState('');
  const [confirmAdminPw, setConfirmAdminPw] = useState('');
  const [showModalPasswords, setShowModalPasswords] = useState(false);
  const [passwordModalError, setPasswordModalError] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const adminTokenRef = useRef<string | null>(null);
  adminTokenRef.current = adminToken;

  const forceLocalLock = useCallback(
    (message?: string) => {
      setAdminToken(null);
      setUsersData([]);
      setSelectedUserEmail(null);
      setUserToDelete(null);
      setIsPasswordModalOpen(false);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
      if (message) {
        onNotify(message, 'info');
      }
    },
    [onNotify]
  );

  // WebSocket connection for instant cross-device admin lock & real-time user updates
  useEffect(() => {
    if (!adminToken) return;

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled || !adminTokenRef.current) return;

      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (adminTokenRef.current) {
          ws.send(
            JSON.stringify({
              type: 'auth:admin',
              token: adminTokenRef.current,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            users?: UserWithEntries[];
          };
          if (msg.type === 'admin:sync' && Array.isArray(msg.users)) {
            setUsersData(msg.users);
          } else if (msg.type === 'admin:locked') {
            forceLocalLock('Admin panel locked across all devices.');
          }
        } catch {
          // ignore malformed message
        }
      };

      ws.onclose = () => {
        if (!cancelled && adminTokenRef.current) {
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();

    // Also re-verify on tab focus in case WebSocket slept while device was idle
    const handleFocus = async () => {
      const token = adminTokenRef.current;
      if (!token) return;
      try {
        const res = await apiAdminFetchUsers(token);
        setUsersData(res.users);
      } catch {
        forceLocalLock('Admin panel locked across all devices.');
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', handleFocus);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [adminToken, forceLocalLock]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setUnlocking(true);

    try {
      const res = await apiAdminUnlock(loginPassword);
      setAdminToken(res.token);
      setUsersData(res.users);
      setLoginPassword('');
      onNotify('Super Admin Panel unlocked.', 'success');
    } catch (err) {
      setLoginError(
        err instanceof Error
          ? err.message
          : 'Incorrect admin password. Please try again.'
      );
    } finally {
      setUnlocking(false);
    }
  };

  const handleLockPanel = async () => {
    const token = adminToken;
    if (!token) {
      forceLocalLock();
      return;
    }

    try {
      await apiAdminLock(token);
    } catch {
      // Lock locally regardless
    }
    forceLocalLock('Admin panel locked on all devices.');
  };

  const handleOpenPasswordModal = () => {
    setCurrentAdminPw('');
    setNewAdminPw('');
    setConfirmAdminPw('');
    setPasswordModalError('');
    setShowModalPasswords(false);
    setIsPasswordModalOpen(true);
  };

  const handleUpdateAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPasswordModalError('');

    if (newAdminPw.trim().length < 4) {
      setPasswordModalError('New password must be at least 4 characters long.');
      return;
    }

    if (newAdminPw !== confirmAdminPw) {
      setPasswordModalError('New password and confirmation do not match.');
      return;
    }

    if (newAdminPw === currentAdminPw) {
      setPasswordModalError('New password must be different from the current password.');
      return;
    }

    setUpdatingPassword(true);
    try {
      const res = await apiAdminUpdatePassword(
        adminToken,
        currentAdminPw,
        newAdminPw
      );
      setAdminToken(res.token);
      setIsPasswordModalOpen(false);
      onNotify('Admin password updated successfully.', 'success');
    } catch (err) {
      setPasswordModalError(
        err instanceof Error ? err.message : 'Unable to update password.'
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!adminToken || !userToDelete) return;
    setDeletingUser(true);
    const targetEmail = userToDelete.user.email;
    const targetName = userToDelete.user.fullName;

    try {
      await apiAdminDeleteUser(adminToken, targetEmail);
      setUsersData((prev) =>
        prev.filter((item) => item.user.email !== targetEmail)
      );
      if (selectedUserEmail === targetEmail) {
        setSelectedUserEmail(null);
      }
      setUserToDelete(null);
      onNotify(`Deleted user "${targetName}" and all their attendance records.`, 'info');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to delete user.';
      if (msg.toLowerCase().includes('locked')) {
        forceLocalLock('Admin panel locked across all devices.');
      } else {
        onNotify(msg, 'error');
      }
    } finally {
      setDeletingUser(false);
    }
  };

  const handleSelectUser = (user: UserAccount) => {
    setSelectedUserEmail(user.email);
    setDetailScope('all');
    setDetailMonth(getCurrentMonthISO());
  };

  const handleExportSingleUser = (
    user: UserAccount,
    entriesToExport: AttendanceEntry[],
    scope: FilterScope,
    month: string
  ) => {
    exportAttendanceCSV(entriesToExport, user, scope, month, {
      includeUserSlug: true,
      includeUserInfo: true,
    });
    onNotify(`Exported CSV report for ${user.fullName}.`, 'success');
  };

  // Aggregate read-only overview metrics across all users
  const aggregateMetrics = useMemo(() => {
    const todayISO = getTodayISO();
    let totalEntries = 0;
    let totalFullDays = 0;
    let totalHalfDays = 0;
    let totalOffs = 0;
    let activeTodayCount = 0;
    const salaryByCurrency: Record<string, number> = {};

    for (const { user, entries } of usersData) {
      totalEntries += entries.length;
      if (entries.some((entry) => entry.date === todayISO)) {
        activeTodayCount += 1;
      }

      let userSalary = 0;
      for (const entry of entries) {
        userSalary += calculateEarnedAmount(entry.status, user.salaryPerDay);
        if (entry.status === 'Full Day') totalFullDays += 1;
        else if (entry.status === 'Half Day') totalHalfDays += 1;
        else totalOffs += 1;
      }

      const symbol = user.currencySymbol || '₹';
      salaryByCurrency[symbol] = (salaryByCurrency[symbol] || 0) + userSalary;
    }

    return {
      totalUsers: usersData.length,
      totalEntries,
      totalFullDays,
      totalHalfDays,
      totalOffs,
      activeTodayCount,
      salaryByCurrency,
    };
  }, [usersData]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return usersData;
    return usersData.filter(
      ({ user }) =>
        user.fullName.toLowerCase().includes(q) ||
        user.email.toLowerCase().includes(q)
    );
  }, [usersData, searchQuery]);

  const selectedUserRecord = useMemo(() => {
    if (!selectedUserEmail) return null;
    return usersData.find(({ user }) => user.email === selectedUserEmail) || null;
  }, [usersData, selectedUserEmail]);

  // If the selected user was deleted remotely, exit detail view cleanly
  useEffect(() => {
    if (selectedUserEmail && !selectedUserRecord && adminToken) {
      setSelectedUserEmail(null);
    }
  }, [selectedUserEmail, selectedUserRecord, adminToken]);

  const selectedUserFilteredEntries = useMemo(() => {
    if (!selectedUserRecord) return [];
    const sorted = [...selectedUserRecord.entries].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    if (detailScope === 'all') return sorted;
    return sorted.filter((entry) => entry.date.startsWith(detailMonth));
  }, [selectedUserRecord, detailScope, detailMonth]);

  const selectedUserKpis = useMemo(() => {
    if (!selectedUserRecord) {
      return {
        expectedSalary: 0,
        totalLoggedDays: 0,
        totalFullDays: 0,
        totalHalfDays: 0,
        totalOffs: 0,
      };
    }

    const rate = selectedUserRecord.user.salaryPerDay;
    let expectedSalary = 0;
    let totalFullDays = 0;
    let totalHalfDays = 0;
    let totalOffs = 0;

    for (const entry of selectedUserFilteredEntries) {
      expectedSalary += calculateEarnedAmount(entry.status, rate);
      if (entry.status === 'Full Day') totalFullDays += 1;
      else if (entry.status === 'Half Day') totalHalfDays += 1;
      else totalOffs += 1;
    }

    return {
      expectedSalary,
      totalLoggedDays: selectedUserFilteredEntries.length,
      totalFullDays,
      totalHalfDays,
      totalOffs,
    };
  }, [selectedUserRecord, selectedUserFilteredEntries]);

  const getStatusBadgeClasses = (status: AttendanceEntry['status']) => {
    if (status === 'Full Day') {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
    }
    if (status === 'Half Day') {
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    }
    return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
  };

  const getShiftLabel = (entry: AttendanceEntry, user: UserAccount) => {
    if (entry.status === 'Off' || !entry.shift) return '—';
    if (entry.shift === 'Morning') return `Morning (${user.morningShift})`;
    if (entry.shift === 'Evening') return `Evening (${user.eveningShift})`;
    return `Both (${user.morningShift} & ${user.eveningShift})`;
  };

  // Password Gate Screen
  if (!adminToken) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white flex flex-col transition-colors duration-200">
        <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white block leading-none">
                ShiftLedger
              </span>
              <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                Super Admin
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-sm font-medium transition-colors cursor-pointer"
              aria-label="Toggle color theme"
            >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-slate-700" />
                <span>Dark</span>
              </>
            )}
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 sm:p-8">
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                <Lock className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Super Admin Access
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-300">
                Enter your admin password to view real-time user attendance and export reports.
              </p>
            </div>

            {loginError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-sm">
                {loginError}
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-password-input"
                  className="block text-sm font-medium text-slate-800 dark:text-zinc-200 mb-1.5"
                >
                  Admin Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password-input"
                    type={showLoginPassword ? 'text' : 'password'}
                    autoFocus
                    required
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      setLoginError('');
                    }}
                    placeholder="Enter admin password"
                    className="w-full px-3.5 py-2.5 pr-11 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 dark:text-zinc-300 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={unlocking}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#060606] hover:opacity-90 disabled:opacity-60 text-white font-semibold text-sm transition-opacity shadow-sm cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{unlocking ? 'Unlocking...' : 'Unlock Admin Panel'}</span>
              </button>
            </form>

            {onBackToUserLogin && (
              <div className="mt-5 pt-4 border-t border-slate-200 dark:border-zinc-800 text-center">
                <button
                  type="button"
                  onClick={onBackToUserLogin}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to User Login</span>
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white flex flex-col transition-colors duration-200">
      {/* Top Admin Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-black/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-white truncate">
                ShiftLedger Admin
              </h1>
              <p className="text-xs text-slate-600 dark:text-zinc-300 truncate">
                Real-time user directory &amp; attendance inspection
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={handleOpenPasswordModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">Update Password</span>
              <span className="sm:hidden">Password</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-700" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleLockPanel}
              style={{ backgroundColor: '#ff0000' }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-white hover:opacity-90 text-xs sm:text-sm font-semibold transition-opacity cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span className="hidden sm:inline">Lock Admin</span>
              <span className="sm:hidden">Lock</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {!selectedUserRecord ? (
          <>
            {/* Aggregate Overview KPIs */}
            <section
              aria-label="All users summary"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
            >
              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                    Registered Users
                  </span>
                  <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {aggregateMetrics.totalUsers}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                  {aggregateMetrics.activeTodayCount} marked today
                </p>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                    Total Logged Entries
                  </span>
                  <div className="p-2 rounded-lg bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200">
                    <CalendarDays className="w-4 h-4" />
                  </div>
                </div>
                <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {aggregateMetrics.totalEntries}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                  Across all registered users
                </p>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                    Day Breakdown
                  </span>
                  <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-3 font-mono text-lg font-bold tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {aggregateMetrics.totalFullDays}F
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    {aggregateMetrics.totalHalfDays}H
                  </span>
                  <span className="text-rose-600 dark:text-rose-400">
                    {aggregateMetrics.totalOffs}O
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-zinc-300">
                  Full / Half / Off totals
                </p>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                    Combined Payroll
                  </span>
                  <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                {Object.keys(aggregateMetrics.salaryByCurrency).length === 0 ? (
                  <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    ₹0.00
                  </p>
                ) : (
                  <div className="space-y-0.5">
                    {Object.entries(aggregateMetrics.salaryByCurrency).map(
                      ([symbol, total]) => (
                        <p
                          key={symbol}
                          className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white truncate"
                        >
                          {formatCurrency(total, symbol)}
                        </p>
                      )
                    )}
                  </div>
                )}
                <p className="mt-1 text-xs text-slate-600 dark:text-zinc-300">
                  All-time calculated earnings
                </p>
              </div>
            </section>

            {/* All Users Directory */}
            <section className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    All Users ({filteredUsers.length})
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-zinc-300">
                    Click any user to inspect their attendance log, export CSV, or remove a user account.
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by name or email..."
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              {filteredUsers.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <Users className="w-10 h-10 mx-auto text-slate-400 dark:text-zinc-500 mb-3" />
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {usersData.length === 0
                      ? 'No registered users yet'
                      : 'No users match your search'}
                  </p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300">
                    {usersData.length === 0
                      ? 'Users who sign up on the main app will appear here automatically in real time.'
                      : 'Try clearing or adjusting your search query.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/70 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                          <th className="py-3.5 px-5">User</th>
                          <th className="py-3.5 px-4">Daily Rate</th>
                          <th className="py-3.5 px-4">Shifts</th>
                          <th className="py-3.5 px-4">Attendance (F / H / O)</th>
                          <th className="py-3.5 px-4">Expected Salary</th>
                          <th className="py-3.5 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                        {filteredUsers.map((record) => {
                          const { user, entries } = record;
                          let full = 0;
                          let half = 0;
                          let off = 0;
                          let totalEarned = 0;

                          for (const entry of entries) {
                            totalEarned += calculateEarnedAmount(
                              entry.status,
                              user.salaryPerDay
                            );
                            if (entry.status === 'Full Day') full += 1;
                            else if (entry.status === 'Half Day') half += 1;
                            else off += 1;
                          }

                          return (
                            <tr
                              key={user.email}
                              onClick={() => handleSelectUser(user)}
                              className="hover:bg-slate-50 dark:hover:bg-zinc-900/70 transition-colors cursor-pointer"
                            >
                              <td className="py-4 px-5">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {user.fullName}
                                </div>
                                <div className="text-xs text-slate-600 dark:text-zinc-300">
                                  {user.email}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                  Tracking since {formatDisplayDate(user.trackingStartDate)}
                                </div>
                              </td>
                              <td className="py-4 px-4 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                                {formatCurrency(user.salaryPerDay, user.currencySymbol)}
                              </td>
                              <td className="py-4 px-4 text-xs text-slate-700 dark:text-zinc-200 space-y-0.5">
                                <div>M: {user.morningShift}</div>
                                <div>E: {user.eveningShift}</div>
                              </td>
                              <td className="py-4 px-4">
                                <div className="flex items-center gap-2 font-mono text-xs font-semibold tabular-nums">
                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                                    {full} Full
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                                    {half} Half
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                                    {off} Off
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                  {entries.length} total logged
                                </div>
                              </td>
                              <td className="py-4 px-4 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                                {formatCurrency(totalEarned, user.currencySymbol)}
                              </td>
                              <td className="py-4 px-5 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSelectUser(user);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors cursor-pointer"
                                  >
                                    <Calendar className="w-3.5 h-3.5" />
                                    <span>View Attendance</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleExportSingleUser(
                                        user,
                                        entries,
                                        'all',
                                        getCurrentMonthISO()
                                      );
                                    }}
                                    style={{ backgroundColor: '#000000' }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-black dark:border-zinc-600 text-white hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>CSV</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setUserToDelete(record);
                                    }}
                                    style={{ backgroundColor: '#ff0000' }}
                                    aria-label={`Delete user ${user.fullName}`}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white hover:opacity-90 text-xs font-semibold transition-opacity cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-200 dark:divide-zinc-800">
                    {filteredUsers.map((record) => {
                      const { user, entries } = record;
                      let full = 0;
                      let half = 0;
                      let off = 0;
                      let totalEarned = 0;

                      for (const entry of entries) {
                        totalEarned += calculateEarnedAmount(
                          entry.status,
                          user.salaryPerDay
                        );
                        if (entry.status === 'Full Day') full += 1;
                        else if (entry.status === 'Half Day') half += 1;
                        else off += 1;
                      }

                      return (
                        <div
                          key={user.email}
                          onClick={() => handleSelectUser(user)}
                          className="p-4 space-y-3 hover:bg-slate-50 dark:hover:bg-zinc-900/60 transition-colors cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                                {user.fullName}
                              </h3>
                              <p className="text-xs text-slate-600 dark:text-zinc-300 truncate">
                                {user.email}
                              </p>
                            </div>
                            <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                              {formatCurrency(totalEarned, user.currencySymbol)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800">
                              {full} Full
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800">
                              {half} Half
                            </span>
                            <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800">
                              {off} Off
                            </span>
                            <span className="text-slate-600 dark:text-zinc-300 font-sans font-normal">
                              Rate: {formatCurrency(user.salaryPerDay, user.currencySymbol)}/day
                            </span>
                          </div>

                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectUser(user);
                              }}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white text-xs font-medium cursor-pointer"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              <span>View Attendance</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportSingleUser(
                                  user,
                                  entries,
                                  'all',
                                  getCurrentMonthISO()
                                );
                              }}
                              style={{ backgroundColor: '#000000' }}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-black dark:border-zinc-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>CSV</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setUserToDelete(record);
                              }}
                              style={{ backgroundColor: '#ff0000' }}
                              aria-label={`Delete user ${user.fullName}`}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-white text-xs font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </>
        ) : (
          /* Selected User Attendance Inspector (Read-Only) */
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedUserEmail(null)}
                  className="mt-0.5 inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
                  aria-label="Back to all users"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                      {selectedUserRecord.user.fullName}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800">
                      {formatCurrency(
                        selectedUserRecord.user.salaryPerDay,
                        selectedUserRecord.user.currencySymbol
                      )}{' '}
                      / day
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-zinc-300">
                    {selectedUserRecord.user.email}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-zinc-300">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Morning: {selectedUserRecord.user.morningShift}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Evening: {selectedUserRecord.user.eveningShift}
                    </span>
                    <span>
                      Tracking start: {formatDisplayDate(selectedUserRecord.user.trackingStartDate)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-900 p-1">
                  <button
                    type="button"
                    onClick={() => setDetailScope('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      detailScope === 'all'
                        ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    All Time
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailScope('month')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      detailScope === 'month'
                        ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Selected Month
                  </button>
                </div>

                {detailScope === 'month' && (
                  <input
                    type="month"
                    value={detailMonth}
                    onChange={(e) => setDetailMonth(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                )}

                <button
                  type="button"
                  onClick={() =>
                    handleExportSingleUser(
                      selectedUserRecord.user,
                      selectedUserFilteredEntries,
                      detailScope,
                      detailMonth
                    )
                  }
                  style={{ backgroundColor: '#000000' }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-black dark:border-zinc-600 text-white hover:opacity-90 text-xs sm:text-sm font-semibold transition-opacity cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Export User CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setUserToDelete(selectedUserRecord)}
                  style={{ backgroundColor: '#ff0000' }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white hover:opacity-90 text-xs sm:text-sm font-semibold transition-opacity cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete User</span>
                </button>
              </div>
            </div>

            {/* Selected User Read-Only KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              <div className="col-span-2 sm:col-span-1 bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                  Expected Salary
                </div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(
                    selectedUserKpis.expectedSalary,
                    selectedUserRecord.user.currencySymbol
                  )}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                  Logged Days
                </div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {selectedUserKpis.totalLoggedDays}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Full Days
                </div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {selectedUserKpis.totalFullDays}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Half Days
                </div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {selectedUserKpis.totalHalfDays}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-xl p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Offs
                </div>
                <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {selectedUserKpis.totalOffs}
                </div>
              </div>
            </div>

            {/* Selected User Attendance Log (Strictly Read-Only) */}
            <section className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-xs overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Attendance Log —{' '}
                    {detailScope === 'all'
                      ? 'All Time'
                      : formatMonthLabel(detailMonth)}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-300">
                    {selectedUserFilteredEntries.length}{' '}
                    {selectedUserFilteredEntries.length === 1 ? 'entry' : 'entries'} (read-only view)
                  </p>
                </div>
              </div>

              {selectedUserFilteredEntries.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <Calendar className="w-9 h-9 mx-auto text-slate-400 dark:text-zinc-500 mb-2.5" />
                  <p className="font-semibold text-slate-900 dark:text-white">
                    No attendance records found
                  </p>
                  <p className="mt-1 text-sm text-slate-600 dark:text-zinc-300">
                    {detailScope === 'month'
                      ? 'Switch to All Time or pick a different month to inspect entries.'
                      : 'This user has not logged any attendance entries yet.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900/70 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-zinc-300">
                          <th className="py-3 px-5">Date</th>
                          <th className="py-3 px-4">Day</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Shift</th>
                          <th className="py-3 px-4">Earned</th>
                          <th className="py-3 px-5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                        {selectedUserFilteredEntries.map((entry) => {
                          const earned = calculateEarnedAmount(
                            entry.status,
                            selectedUserRecord.user.salaryPerDay
                          );
                          return (
                            <tr
                              key={entry.date}
                              className="hover:bg-slate-50 dark:hover:bg-zinc-900/50 transition-colors"
                            >
                              <td className="py-3.5 px-5 font-mono text-sm font-medium text-slate-900 dark:text-white whitespace-nowrap">
                                {formatDisplayDate(entry.date)}
                              </td>
                              <td className="py-3.5 px-4 text-sm text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                                {getDayOfWeek(entry.date, 'long')}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClasses(
                                    entry.status
                                  )}`}
                                >
                                  {entry.status}
                                </span>
                              </td>
                              <td className="py-3.5 px-4 text-xs text-slate-700 dark:text-zinc-200">
                                {getShiftLabel(entry, selectedUserRecord.user)}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                                {formatCurrency(
                                  earned,
                                  selectedUserRecord.user.currencySymbol
                                )}
                              </td>
                              <td className="py-3.5 px-5 text-sm text-slate-700 dark:text-zinc-200 max-w-xs break-words">
                                {entry.note || (
                                  <span className="text-slate-400 dark:text-zinc-500">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden divide-y divide-slate-200 dark:divide-zinc-800">
                    {selectedUserFilteredEntries.map((entry) => {
                      const earned = calculateEarnedAmount(
                        entry.status,
                        selectedUserRecord.user.salaryPerDay
                      );
                      return (
                        <div key={entry.date} className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                                {formatDisplayDate(entry.date)}
                              </div>
                              <div className="text-xs text-slate-600 dark:text-zinc-300">
                                {getDayOfWeek(entry.date, 'long')}
                              </div>
                            </div>
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClasses(
                                entry.status
                              )}`}
                            >
                              {entry.status}
                            </span>
                          </div>

                          <div className="flex items-center justify-between text-xs text-slate-700 dark:text-zinc-200">
                            <span>{getShiftLabel(entry, selectedUserRecord.user)}</span>
                            <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                              {formatCurrency(
                                earned,
                                selectedUserRecord.user.currencySymbol
                              )}
                            </span>
                          </div>

                          {entry.note && (
                            <p className="text-xs text-slate-600 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-900 rounded-lg px-3 py-2 border border-slate-200 dark:border-zinc-800">
                              {entry.note}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Delete User Confirmation Modal */}
      {userToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-user-modal-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h2
                  id="delete-user-modal-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Delete User Account
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/80 space-y-1.5">
                <p className="text-sm font-bold text-rose-900 dark:text-rose-200">
                  Permanently delete {userToDelete.user.fullName}?
                </p>
                <p className="text-xs text-rose-800 dark:text-rose-300 leading-relaxed">
                  Account <span className="font-semibold">{userToDelete.user.email}</span> and all{' '}
                  <span className="font-mono font-bold">{userToDelete.entries.length}</span>{' '}
                  logged attendance {userToDelete.entries.length === 1 ? 'entry' : 'entries'} will be permanently removed across all devices.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={() => setUserToDelete(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={handleConfirmDeleteUser}
                  style={{ backgroundColor: '#ff0000' }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-white hover:opacity-90 disabled:opacity-60 text-sm font-semibold cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{deletingUser ? 'Deleting...' : 'Confirm Delete User'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Update Admin Password Modal */}
      {isPasswordModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-password-modal-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                <h2
                  id="admin-password-modal-title"
                  className="font-display text-lg font-bold text-slate-900 dark:text-white"
                >
                  Update Admin Password
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateAdminPassword} className="p-6 space-y-4">
              {passwordModalError && (
                <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-sm">
                  {passwordModalError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-zinc-200 mb-1.5">
                  Existing Password
                </label>
                <input
                  type={showModalPasswords ? 'text' : 'password'}
                  required
                  autoFocus
                  value={currentAdminPw}
                  onChange={(e) => {
                    setCurrentAdminPw(e.target.value);
                    setPasswordModalError('');
                  }}
                  placeholder="Enter current admin password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-zinc-200 mb-1.5">
                  New Password
                </label>
                <input
                  type={showModalPasswords ? 'text' : 'password'}
                  required
                  value={newAdminPw}
                  onChange={(e) => {
                    setNewAdminPw(e.target.value);
                    setPasswordModalError('');
                  }}
                  placeholder="Enter new admin password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-zinc-200 mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type={showModalPasswords ? 'text' : 'password'}
                  required
                  value={confirmAdminPw}
                  onChange={(e) => {
                    setConfirmAdminPw(e.target.value);
                    setPasswordModalError('');
                  }}
                  placeholder="Re-enter new admin password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showModalPasswords}
                  onChange={(e) => setShowModalPasswords(e.target.checked)}
                  className="rounded border-slate-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Show passwords</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-sm font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingPassword}
                  style={{ backgroundColor: '#000000' }}
                  className="px-4 py-2 rounded-lg border border-black dark:border-zinc-600 text-white hover:opacity-90 disabled:opacity-60 text-sm font-semibold cursor-pointer"
                >
                  {updatingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
