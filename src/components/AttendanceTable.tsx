import React, { useState } from 'react';
import {
  CalendarOff,
  CalendarSearch,
  CheckCircle2,
  Clock,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  AttendanceEntry,
  AttendanceStatus,
  UserAccount,
} from '../types';
import {
  calculateEarnedAmount,
  formatCurrency,
  formatDisplayDate,
  getDayOfWeek,
  getTodayISO,
} from '../utils/date';

interface AttendanceTableProps {
  entries: AttendanceEntry[];
  user: UserAccount;
  highlightedDate: string | null;
  jumpDate: string;
  onChangeJumpDate: (date: string) => void;
  onJumpToDate: () => void;
  onExportCsv: () => void;
  onRequestResetAll: () => void;
  onEditEntry: (entry: AttendanceEntry) => void;
  onDeleteEntry: (dateISO: string) => void;
  onQuickLogToday: () => void;
}

export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  entries,
  user,
  highlightedDate,
  jumpDate,
  onChangeJumpDate,
  onJumpToDate,
  onExportCsv,
  onRequestResetAll,
  onEditEntry,
  onDeleteEntry,
  onQuickLogToday,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | AttendanceStatus>('ALL');

  const visibleEntries = entries.filter((entry) =>
    statusFilter === 'ALL' ? true : entry.status === statusFilter
  );

  const renderStatusBadge = (status: AttendanceStatus) => {
    if (status === 'Full Day') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/80 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>Full Day</span>
        </span>
      );
    }
    if (status === 'Half Day') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-200 dark:border-amber-800/80 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>Half Day</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80 whitespace-nowrap">
        <CalendarOff className="w-3.5 h-3.5 shrink-0" />
        <span>Off</span>
      </span>
    );
  };

  const renderShiftBadge = (entry: AttendanceEntry) => {
    if (entry.status === 'Off' || !entry.shift) {
      return (
        <span className="text-xs text-slate-400 dark:text-zinc-300">—</span>
      );
    }
    if (entry.shift === 'Morning') {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200 dark:border-teal-800/70 whitespace-nowrap">
          Morning ({user.morningShift})
        </span>
      );
    }
    if (entry.shift === 'Evening') {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70 whitespace-nowrap">
          Evening ({user.eveningShift})
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-800 dark:bg-zinc-900 dark:text-white border border-slate-200 dark:border-zinc-700 whitespace-nowrap">
        Both / Full Shift
      </span>
    );
  };

  return (
    <section
      aria-label="Attendance log"
      className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden"
    >
      {/* Header & Controls Toolbar */}
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Attendance Log
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-200 mt-0.5">
            Sorted newest first ·{' '}
            <span className="font-mono tabular-nums">{visibleEntries.length}</span>{' '}
            {visibleEntries.length === 1 ? 'entry' : 'entries'} shown
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Status Filter */}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700">
            {(['ALL', 'Full Day', 'Half Day', 'Off'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-white dark:bg-zinc-950 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab === 'ALL' ? 'All' : tab}
              </button>
            ))}
          </div>

          {/* Jump to Date */}
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              aria-label="Jump to date picker"
              value={jumpDate}
              onChange={(e) => onChangeJumpDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
            <button
              type="button"
              onClick={onJumpToDate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <CalendarSearch className="w-4 h-4 shrink-0" />
              <span>Jump to Date</span>
            </button>
          </div>

          {/* Export to CSV */}
          <button
            type="button"
            onClick={onExportCsv}
            style={{ backgroundColor: '#000000' }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0 text-white" />
            <span className="text-white">Export to CSV</span>
          </button>

          {/* Reset All Data */}
          <button
            type="button"
            onClick={onRequestResetAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#ff0000] hover:opacity-90 text-white text-xs font-semibold transition-opacity whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 shrink-0 text-white" />
            <span className="text-white">Reset All Data</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {visibleEntries.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="font-display text-base font-semibold text-slate-800 dark:text-white">
            {entries.length === 0
              ? 'No attendance entries logged for this period yet'
              : `No "${statusFilter}" entries found in this period`}
          </p>
          <p className="text-sm text-slate-500 dark:text-zinc-200 mt-1 max-w-md mx-auto">
            {entries.length === 0
              ? 'Use the form above or click the button below to record your first day and calculate your salary.'
              : 'Try switching the status filter back to All or changing the selected month.'}
          </p>
          {entries.length === 0 && (
            <button
              type="button"
              onClick={onQuickLogToday}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Log Today ({formatDisplayDate(getTodayISO())})</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-black/60 text-xs font-semibold text-slate-600 dark:text-zinc-200">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Shift</th>
                  <th className="py-3 px-4 text-right">Earned</th>
                  <th className="py-3 px-4">Notes</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-zinc-800 text-sm">
                {visibleEntries.map((entry) => {
                  const earned = calculateEarnedAmount(entry.status, user.salaryPerDay);
                  const isHighlighted = highlightedDate === entry.date;
                  return (
                    <tr
                      key={entry.date}
                      id={`attendance-row-${entry.date}`}
                      className={`transition-colors duration-300 ${
                        isHighlighted
                          ? 'bg-indigo-50/90 dark:bg-indigo-950/60 ring-2 ring-inset ring-indigo-500'
                          : 'hover:bg-slate-50/80 dark:hover:bg-zinc-900/70'
                      }`}
                    >
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {formatDisplayDate(entry.date)}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-200">
                          {getDayOfWeek(entry.date, 'long')}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderStatusBadge(entry.status)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {renderShiftBadge(entry)}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatCurrency(earned, user.currencySymbol)}
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="text-slate-600 dark:text-white truncate">
                          {entry.note ? (
                            entry.note
                          ) : (
                            <span className="text-slate-400 dark:text-zinc-300">—</span>
                          )}
                        </p>
                      </td>

                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-white text-xs font-medium transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.date)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-medium transition-colors cursor-pointer"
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

          {/* Mobile Card List */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-zinc-800">
            {visibleEntries.map((entry) => {
              const earned = calculateEarnedAmount(entry.status, user.salaryPerDay);
              const isHighlighted = highlightedDate === entry.date;
              return (
                <div
                  key={entry.date}
                  id={`attendance-row-mobile-${entry.date}`}
                  className={`p-4 space-y-3 transition-colors duration-300 ${
                    isHighlighted
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/60 ring-2 ring-inset ring-indigo-500'
                      : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                        {formatDisplayDate(entry.date)}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-200">
                        {getDayOfWeek(entry.date, 'long')}
                      </p>
                    </div>
                    <p className="font-mono tabular-nums text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(earned, user.currencySymbol)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {renderStatusBadge(entry.status)}
                    {renderShiftBadge(entry)}
                  </div>

                  {entry.note && (
                    <p className="text-xs text-slate-600 dark:text-white">
                      {entry.note}
                    </p>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onEditEntry(entry)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-white text-xs font-semibold cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.date)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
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
  );
};
