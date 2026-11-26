import React from 'react';
import {
  CalendarCheck2,
  CalendarOff,
  CheckCircle2,
  Clock,
  Pencil,
  Wallet,
} from 'lucide-react';
import { FilterScope, KpiSummary, UserAccount } from '../types';
import { formatCurrency, formatMonthLabel } from '../utils/date';

interface KpiGridProps {
  summary: KpiSummary;
  user: UserAccount;
  scope: FilterScope;
  selectedMonth: string;
  onChangeScope: (scope: FilterScope) => void;
  onChangeMonth: (month: string) => void;
  onOpenSettings: () => void;
}

export const KpiGrid: React.FC<KpiGridProps> = ({
  summary,
  user,
  scope,
  selectedMonth,
  onChangeScope,
  onChangeMonth,
  onOpenSettings,
}) => {
  const periodLabel =
    scope === 'month' ? formatMonthLabel(selectedMonth) : 'All Recorded Dates';

  return (
    <section aria-label="Attendance and salary overview" className="space-y-4">
      {/* Toolbar: Scope Toggle, Month Picker, Rate Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Dashboard Overview
          </h1>
          <p className="text-sm text-slate-600 dark:text-zinc-200 mt-0.5 flex flex-wrap items-center gap-2">
            <span>Showing: {periodLabel}</span>
            <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
            >
              <span>
                Daily Rate: {formatCurrency(user.salaryPerDay, user.currencySymbol)}
              </span>
              <Pencil className="w-3 h-3" />
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => onChangeScope('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'month'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Selected Month
            </button>
            <button
              type="button"
              onClick={() => onChangeScope('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                scope === 'all'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Time
            </button>
          </div>

          {scope === 'month' && (
            <input
              type="month"
              aria-label="Select month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) onChangeMonth(e.target.value);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-slate-900 dark:text-white text-xs font-medium font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          )}
        </div>
      </div>

      {/* 5 High-Clarity KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Expected Salary */}
        <div className="bg-white dark:bg-zinc-950 border border-emerald-200/80 dark:border-emerald-900/70 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Expected Salary
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-emerald-600 dark:text-emerald-400 tracking-tight">
              {formatCurrency(summary.expectedSalary, user.currencySymbol)}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-200 mt-1">
              100% Full · 50% Half · 0% Off
            </p>
          </div>
        </div>

        {/* 2. Total Logged Days */}
        <div className="bg-white dark:bg-zinc-950 border border-indigo-200/80 dark:border-indigo-900/70 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-400">
              Total Logged Days
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <CalendarCheck2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-indigo-600 dark:text-indigo-400 tracking-tight">
              {summary.totalLoggedDays}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-200 mt-1">
              Full + Half + Off entries
            </p>
          </div>
        </div>

        {/* 3. Total Full Days */}
        <div className="bg-white dark:bg-zinc-950 border border-teal-200/80 dark:border-teal-900/70 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-teal-700 dark:text-teal-400">
              Total Full Days
            </span>
            <div className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-teal-600 dark:text-teal-400 tracking-tight">
              {summary.totalFullDays}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-200 mt-1 font-mono tabular-nums">
              {formatCurrency(
                summary.totalFullDays * user.salaryPerDay,
                user.currencySymbol
              )}{' '}
              earned
            </p>
          </div>
        </div>

        {/* 4. Total Half Days */}
        <div className="bg-white dark:bg-zinc-950 border border-amber-200/80 dark:border-amber-900/70 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              Total Half Days
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400 tracking-tight">
              {summary.totalHalfDays}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-200 mt-1 font-mono tabular-nums">
              {formatCurrency(
                summary.totalHalfDays * user.salaryPerDay * 0.5,
                user.currencySymbol
              )}{' '}
              earned
            </p>
          </div>
        </div>

        {/* 5. Total Offs */}
        <div className="bg-white dark:bg-zinc-950 border border-rose-200/80 dark:border-rose-900/70 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
              Total Offs
            </span>
            <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <CalendarOff className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-rose-600 dark:text-rose-400 tracking-tight">
              {summary.totalOffs}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-200 mt-1">
              Unpaid leave / days off
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
