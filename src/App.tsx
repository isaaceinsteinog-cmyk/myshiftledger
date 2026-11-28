import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { AttendanceForm } from './components/AttendanceForm';
import { AttendanceTable } from './components/AttendanceTable';
import { AuthScreen } from './components/AuthScreen';
import { Header } from './components/Header';
import { KpiGrid } from './components/KpiGrid';
import { LeftoverBanner } from './components/LeftoverBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ResetDataModal } from './components/ResetDataModal';
import { SettingsModal } from './components/SettingsModal';
import { ToastContainer } from './components/Toast';
import {
  AttendanceEntry,
  AttendanceStatus,
  FilterScope,
  KpiSummary,
  ShiftOption,
  ThemeMode,
  ToastMessage,
  UserAccount,
} from './types';
import {
  apiBulkMarkEntries,
  apiDeleteEntry,
  apiLogout,
  apiResetAllEntries,
  apiRestoreSession,
  apiUpdateProfile,
  apiUpdateUserPassword,
  apiUpsertEntry,
  getWebSocketUrl,
  migrateLegacyLocalStorage,
} from './utils/api';
import { exportAttendanceCSV } from './utils/csv';
import {
  calculateEarnedAmount,
  formatDisplayDate,
  getCurrentMonthISO,
  getDatesInRange,
  getFirstOfMonthISO,
  getTodayISO,
} from './utils/date';
import { loadTheme, saveTheme } from './utils/storage';

function isAddminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const normalized = window.location.pathname.replace(/\/+$/, '').toLowerCase();
  return normalized === '/addmin';
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => isAddminPath());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [entries, setEntries] = useState<AttendanceEntry[]>([]);
  const [isRestoringSession, setIsRestoringSession] = useState<boolean>(
    () => !isAddminPath()
  );

  // Dashboard filters
  const [scope, setScope] = useState<FilterScope>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthISO());

  // Attendance form state
  const [formDate, setFormDate] = useState<string>(() => getTodayISO());
  const [formStatus, setFormStatus] = useState<AttendanceStatus>('Full Day');
  const [formShift, setFormShift] = useState<ShiftOption>('Both');
  const [formNote, setFormNote] = useState<string>('');

  // Table Jump-to-Date & Highlight state
  const [jumpDate, setJumpDate] = useState<string>(() => getTodayISO());
  const [highlightedDate, setHighlightedDate] = useState<string | null>(null);

  // Settings Modal, Reset Modal & Toasts
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const formRef = useRef<HTMLDivElement | null>(null);
  const highlightTimeoutRef = useRef<number | null>(null);
  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;

  const hydrateSession = useCallback(
    (auth: { token: string; user: UserAccount; entries: AttendanceEntry[] }) => {
      setAuthToken(auth.token);
      setCurrentUser(auth.user);
      setEntries(auth.entries);

      const today = getTodayISO();
      setFormDate(today);
      setJumpDate(today);
      setSelectedMonth(getCurrentMonthISO());

      const existingToday = auth.entries.find((item) => item.date === today);
      if (existingToday) {
        setFormStatus(existingToday.status);
        setFormShift(existingToday.shift || 'Both');
        setFormNote(existingToday.note);
      } else {
        setFormStatus('Full Day');
        setFormShift('Both');
        setFormNote('');
      }
    },
    []
  );

  // Migrate any legacy localStorage data once and restore any active user session cookie
  useEffect(() => {
    let active = true;
    (async () => {
      await migrateLegacyLocalStorage();
      if (isAddminPath()) {
        if (active) setIsRestoringSession(false);
        return;
      }
      try {
        const auth = await apiRestoreSession();
        if (!active) return;
        hydrateSession(auth);
      } catch {
        // No active session cookie — show AuthScreen
      } finally {
        if (active) setIsRestoringSession(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [hydrateSession]);

  // Sync theme to <html> element and localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  // Listen for browser navigation changes to/from /addmin
  useEffect(() => {
    const handlePopState = () => {
      setIsAdminRoute(isAddminPath());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const addToast = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Real-time WebSocket sync for logged-in user (including instant sign-out if deleted by admin)
  useEffect(() => {
    if (isAdminRoute || !authToken) return;

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let ws: WebSocket | null = null;

    const connect = () => {
      if (cancelled || !authTokenRef.current) return;
      ws = new WebSocket(getWebSocketUrl());

      ws.onopen = () => {
        if (authTokenRef.current) {
          ws?.send(
            JSON.stringify({
              type: 'auth:user',
              token: authTokenRef.current,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            type?: string;
            user?: UserAccount;
            entries?: AttendanceEntry[];
          };
          if (msg.type === 'user:sync' && msg.user && Array.isArray(msg.entries)) {
            setCurrentUser(msg.user);
            setEntries(msg.entries);
          } else if (msg.type === 'user:entries' && Array.isArray(msg.entries)) {
            setEntries(msg.entries);
          } else if (msg.type === 'user:deleted') {
            setAuthToken(null);
            setCurrentUser(null);
            setEntries([]);
            setIsSettingsOpen(false);
            setIsResetModalOpen(false);
            void apiLogout().catch(() => {});
            addToast('Your account was removed by an administrator.', 'warning');
          } else if (msg.type === 'user:unauthorized') {
            setAuthToken(null);
            setCurrentUser(null);
            setEntries([]);
            void apiLogout().catch(() => {});
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!cancelled && authTokenRef.current) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    };
  }, [authToken, isAdminRoute, addToast]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleAuthSuccess = (auth: {
    token: string;
    user: UserAccount;
    entries: AttendanceEntry[];
  }) => {
    hydrateSession(auth);
    addToast(`Welcome, ${auth.user.fullName}!`, 'success');
  };

  const handleLogout = async () => {
    setAuthToken(null);
    setCurrentUser(null);
    setEntries([]);
    setIsSettingsOpen(false);
    setIsResetModalOpen(false);
    try {
      await apiLogout();
    } catch {
      // Client state is cleared regardless of network status
    }
    addToast('Logged out cleanly. Your saved data remains intact.', 'info');
  };

  const handleSaveSettings = async (updatedUser: UserAccount) => {
    if (!authToken) return;
    try {
      const res = await apiUpdateProfile(authToken, updatedUser);
      setCurrentUser(res.user);
      setIsSettingsOpen(false);
      addToast('Profile, salary rate, and shift timings updated.', 'success');
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Unable to update settings.',
        'error'
      );
    }
  };

  const handleUpdatePassword = async (
    existingPassword: string,
    newPassword: string
  ): Promise<string | null> => {
    if (!authToken) return 'Session expired. Please log in again.';
    try {
      const res = await apiUpdateUserPassword(
        authToken,
        existingPassword,
        newPassword
      );
      setAuthToken(res.token);
      setIsSettingsOpen(false);
      addToast('Password updated successfully.', 'success');
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Unable to update password.';
    }
  };

  const handleConfirmResetAll = async (
    password: string
  ): Promise<string | null> => {
    if (!authToken) return 'Session expired. Please log in again.';
    try {
      const res = await apiResetAllEntries(authToken, password);
      setEntries(res.entries);
      setFormNote('');
      setFormStatus('Full Day');
      setFormShift('Both');
      setIsResetModalOpen(false);
      addToast('All attendance data has been reset.', 'info');
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Unable to reset data.';
    }
  };

  // Sync form fields when user picks a date that already has an entry
  const handleFormDateChange = (nextDate: string) => {
    setFormDate(nextDate);
    const existing = entries.find((entry) => entry.date === nextDate);
    if (existing) {
      setFormStatus(existing.status);
      setFormShift(existing.shift || 'Both');
      setFormNote(existing.note);
    } else {
      setFormStatus('Full Day');
      setFormShift('Both');
      setFormNote('');
    }
  };

  const handleResetToToday = () => {
    handleFormDateChange(getTodayISO());
  };

  const isUpdatingExisting = useMemo(
    () => entries.some((entry) => entry.date === formDate),
    [entries, formDate]
  );

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !authToken || !formDate) return;

    const alreadyExists = entries.some((entry) => entry.date === formDate);
    const shiftValue: ShiftOption | null = formStatus === 'Off' ? null : formShift;

    try {
      const res = await apiUpsertEntry(authToken, {
        date: formDate,
        status: formStatus,
        shift: shiftValue,
        note: formNote.trim(),
      });
      setEntries(res.entries);

      if (scope === 'month' && formDate.slice(0, 7) !== selectedMonth) {
        setSelectedMonth(formDate.slice(0, 7));
      }

      addToast(
        alreadyExists
          ? `Updated ${formStatus} for ${formatDisplayDate(formDate)}.`
          : `Saved ${formStatus} for ${formatDisplayDate(formDate)}.`,
        'success'
      );
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Unable to save attendance entry.',
        'error'
      );
    }
  };

  const scrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleMarkNow = (dateISO: string) => {
    setFormDate(dateISO);
    setFormStatus('Full Day');
    setFormShift('Both');
    setFormNote('');
    scrollToForm();
  };

  // Leftover / Missing dates scanner (from trackingStartDate up to today — never future dates)
  const trackingStartDate = currentUser?.trackingStartDate || getFirstOfMonthISO();
  const unmarkedDates = useMemo(() => {
    if (!currentUser) return [];
    const today = getTodayISO();
    const start = trackingStartDate <= today ? trackingStartDate : today;
    const allDates = getDatesInRange(start, today);
    const loggedSet = new Set(entries.map((e) => e.date));
    return allDates.filter((dateISO) => !loggedSet.has(dateISO));
  }, [currentUser, entries, trackingStartDate]);

  const handleMarkAll = async (status: AttendanceStatus) => {
    if (!currentUser || !authToken || unmarkedDates.length === 0) return;

    try {
      const res = await apiBulkMarkEntries(authToken, unmarkedDates, status);
      setEntries(res.entries);
      addToast(
        `Marked ${unmarkedDates.length} unmarked ${
          unmarkedDates.length === 1 ? 'day' : 'days'
        } as ${status}.`,
        'success'
      );
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Unable to mark dates.',
        'error'
      );
    }
  };

  const handleEditEntry = (entry: AttendanceEntry) => {
    setFormDate(entry.date);
    setFormStatus(entry.status);
    setFormShift(entry.shift || 'Both');
    setFormNote(entry.note);
    scrollToForm();
    addToast(`Loaded ${formatDisplayDate(entry.date)} into editor.`, 'info');
  };

  const handleDeleteEntry = async (dateISO: string) => {
    if (!currentUser || !authToken) return;
    try {
      const res = await apiDeleteEntry(authToken, dateISO);
      setEntries(res.entries);
      if (formDate === dateISO) {
        setFormNote('');
      }
      addToast(`Deleted entry for ${formatDisplayDate(dateISO)}.`, 'info');
    } catch (err) {
      addToast(
        err instanceof Error ? err.message : 'Unable to delete entry.',
        'error'
      );
    }
  };

  const handleJumpToDate = () => {
    if (!jumpDate) return;

    const existing = entries.find((entry) => entry.date === jumpDate);
    if (existing) {
      if (scope === 'month' && jumpDate.slice(0, 7) !== selectedMonth) {
        setSelectedMonth(jumpDate.slice(0, 7));
      }

      if (highlightTimeoutRef.current) {
        window.clearTimeout(highlightTimeoutRef.current);
      }
      setHighlightedDate(jumpDate);
      highlightTimeoutRef.current = window.setTimeout(() => {
        setHighlightedDate(null);
      }, 3200);

      window.setTimeout(() => {
        const desktopRow = document.getElementById(`attendance-row-${jumpDate}`);
        const mobileRow = document.getElementById(`attendance-row-mobile-${jumpDate}`);
        const target =
          desktopRow && desktopRow.offsetParent !== null ? desktopRow : mobileRow;
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);

      addToast(`Jumped to ${formatDisplayDate(jumpDate)}.`, 'info');
    } else {
      handleFormDateChange(jumpDate);
      scrollToForm();
      addToast(
        `No entry for ${formatDisplayDate(jumpDate)} yet — form ready to log it.`,
        'warning'
      );
    }
  };

  // Filtered entries for KPIs, Table, and CSV
  const filteredEntries = useMemo(() => {
    const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
    if (scope === 'all') return sorted;
    return sorted.filter((entry) => entry.date.startsWith(selectedMonth));
  }, [entries, scope, selectedMonth]);

  const kpiSummary: KpiSummary = useMemo(() => {
    const rate = currentUser?.salaryPerDay ?? 0;
    let expectedSalary = 0;
    let totalFullDays = 0;
    let totalHalfDays = 0;
    let totalOffs = 0;

    for (const entry of filteredEntries) {
      expectedSalary += calculateEarnedAmount(entry.status, rate);
      if (entry.status === 'Full Day') totalFullDays += 1;
      else if (entry.status === 'Half Day') totalHalfDays += 1;
      else totalOffs += 1;
    }

    return {
      expectedSalary,
      totalLoggedDays: filteredEntries.length,
      totalFullDays,
      totalHalfDays,
      totalOffs,
    };
  }, [filteredEntries, currentUser]);

  const handleExportCsv = () => {
    if (!currentUser) return;
    exportAttendanceCSV(filteredEntries, currentUser, scope, selectedMonth);
    addToast('Downloaded attendance CSV report.', 'success');
  };

  const navigateToPath = (path: string) => {
    window.history.pushState({}, '', path);
    const nextIsAdmin = isAddminPath();
    setIsAdminRoute(nextIsAdmin);
    if (!nextIsAdmin && (!currentUser || !authToken)) {
      setIsRestoringSession(true);
      void apiRestoreSession()
        .then((auth) => {
          hydrateSession(auth);
        })
        .catch(() => {
          // No active session cookie
        })
        .finally(() => {
          setIsRestoringSession(false);
        });
    }
  };

  if (isAdminRoute) {
    return (
      <>
        <AdminPanel
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onNotify={addToast}
          onBackToUserLogin={() => navigateToPath('/')}
        />
        <OfflineIndicator />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  if (isRestoringSession && (!currentUser || !authToken)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-10 h-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center justify-center shadow-sm">
            <div className="w-5 h-5 rounded-full border-2 border-slate-300 dark:border-zinc-700 border-t-slate-900 dark:border-t-white animate-spin" />
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-zinc-400">
            Loading your ShiftLedger dashboard...
          </p>
        </div>
        <OfflineIndicator />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  if (!currentUser || !authToken) {
    return (
      <>
        <AuthScreen
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onAuthSuccess={handleAuthSuccess}
          onAdminLogin={() => navigateToPath('/addmin')}
        />
        <OfflineIndicator />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-black text-slate-900 dark:text-white transition-colors duration-200 flex flex-col">
      <Header
        user={currentUser}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <KpiGrid
          summary={kpiSummary}
          user={currentUser}
          scope={scope}
          selectedMonth={selectedMonth}
          onChangeScope={setScope}
          onChangeMonth={setSelectedMonth}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        <LeftoverBanner
          unmarkedDates={unmarkedDates}
          trackingStartDate={trackingStartDate}
          onMarkNow={handleMarkNow}
          onMarkAll={handleMarkAll}
        />

        <AttendanceForm
          formRef={formRef}
          user={currentUser}
          date={formDate}
          status={formStatus}
          shift={formShift}
          note={formNote}
          isUpdatingExisting={isUpdatingExisting}
          onChangeDate={handleFormDateChange}
          onChangeStatus={setFormStatus}
          onChangeShift={setFormShift}
          onChangeNote={setFormNote}
          onResetToToday={handleResetToToday}
          onSubmit={handleFormSubmit}
        />

        <AttendanceTable
          entries={filteredEntries}
          user={currentUser}
          highlightedDate={highlightedDate}
          jumpDate={jumpDate}
          onChangeJumpDate={setJumpDate}
          onJumpToDate={handleJumpToDate}
          onExportCsv={handleExportCsv}
          onRequestResetAll={() => setIsResetModalOpen(true)}
          onEditEntry={handleEditEntry}
          onDeleteEntry={handleDeleteEntry}
          onQuickLogToday={() => {
            handleResetToToday();
            scrollToForm();
          }}
        />
      </main>

      {isSettingsOpen && (
        <SettingsModal
          user={currentUser}
          onClose={() => setIsSettingsOpen(false)}
          onSave={handleSaveSettings}
          onUpdatePassword={handleUpdatePassword}
        />
      )}

      {isResetModalOpen && (
        <ResetDataModal
          user={currentUser}
          entryCount={entries.length}
          onClose={() => setIsResetModalOpen(false)}
          onConfirmReset={handleConfirmResetAll}
        />
      )}

      <OfflineIndicator />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
