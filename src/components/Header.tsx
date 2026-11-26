import React from 'react';
import { CalendarCheck, LogOut, Moon, Settings, Sun } from 'lucide-react';
import { ThemeMode, UserAccount } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  user: UserAccount;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  theme,
  onToggleTheme,
  onOpenSettings,
  onLogout,
}) => {
  return (
    <header className="sticky top-0 z-30 w-full border-b border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-sm transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4">
        {/* Left: Brand & User Info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white flex items-center justify-center shrink-0">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                ShiftLedger
              </span>
              <span className="text-slate-300 dark:text-zinc-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-sm font-semibold text-slate-800 dark:text-white truncate max-w-[140px] sm:max-w-[220px]">
                {user.fullName}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-200 truncate hidden md:block">
              <span>Morning: {user.morningShift}</span>
              <span className="mx-2 text-slate-300 dark:text-zinc-700" aria-hidden="true">
                ·
              </span>
              <span>Evening: {user.eveningShift}</span>
            </p>
          </div>
        </div>

        {/* Right: Install, Settings, Dark/Light Toggle & Log Out */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings (Profile, Shifts & Password)"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-4 h-4 text-slate-600 dark:text-zinc-200 shrink-0" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-zinc-700 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="text-slate-900 dark:text-white">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-slate-900 dark:text-white">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onLogout}
            style={{ backgroundColor: '#ff0000' }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#ff0000] hover:opacity-90 text-white text-xs sm:text-sm font-semibold transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4 text-white shrink-0" />
            <span className="text-white">Log Out</span>
          </button>
        </div>
      </div>
      {/* Mobile Shift Timing Strip */}
      <div className="md:hidden px-4 pb-2.5 text-[11px] text-slate-500 dark:text-zinc-200 flex items-center gap-2 overflow-x-auto whitespace-nowrap">
        <span>AM: {user.morningShift}</span>
        <span aria-hidden="true">·</span>
        <span>PM: {user.eveningShift}</span>
      </div>
    </header>
  );
};
