import React from 'react';
import {
  CalendarOff,
  CheckCircle2,
  Clock,
  PlusCircle,
  RotateCcw,
  Save,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import {
  AttendanceStatus,
  ShiftOption,
  UserAccount,
} from '../types';
import {
  calculateEarnedAmount,
  formatCurrency,
  formatDisplayDate,
  getDayOfWeek,
  getTodayISO,
} from '../utils/date';

interface AttendanceFormProps {
  formRef: React.RefObject<HTMLDivElement | null>;
  user: UserAccount;
  date: string;
  status: AttendanceStatus;
  shift: ShiftOption;
  note: string;
  isUpdatingExisting: boolean;
  onChangeDate: (date: string) => void;
  onChangeStatus: (status: AttendanceStatus) => void;
  onChangeShift: (shift: ShiftOption) => void;
  onChangeNote: (note: string) => void;
  onResetToToday: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const AttendanceForm: React.FC<AttendanceFormProps> = ({
  formRef,
  user,
  date,
  status,
  shift,
  note,
  isUpdatingExisting,
  onChangeDate,
  onChangeStatus,
  onChangeShift,
  onChangeNote,
  onResetToToday,
  onSubmit,
}) => {
  const previewEarned = calculateEarnedAmount(status, user.salaryPerDay);
  const isToday = date === getTodayISO();

  return (
    <section
      ref={formRef}
      aria-label="Add or update attendance"
      className="bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200 dark:border-zinc-800">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>+ Add / Save Attendance</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-200 mt-0.5">
            {isUpdatingExisting ? (
              <span>
                Updating existing entry for{' '}
                <strong className="font-semibold text-amber-600 dark:text-amber-400">
                  {getDayOfWeek(date, 'short')}, {formatDisplayDate(date)}
                </strong>
              </span>
            ) : (
              <span>
                Logging new entry for{' '}
                <strong className="font-semibold text-slate-800 dark:text-white">
                  {getDayOfWeek(date, 'short')}, {formatDisplayDate(date)}
                </strong>
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right">
            <span className="block text-[11px] text-slate-500 dark:text-zinc-200">
              Daily Credit
            </span>
            <span className="font-mono tabular-nums text-base font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrency(previewEarned, user.currencySymbol)}
            </span>
          </div>

          {!isToday && (
            <button
              type="button"
              onClick={onResetToToday}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Today</span>
            </button>
          )}
        </div>
      </div>

      <form onSubmit={onSubmit} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          {/* Date Picker */}
          <div className="md:col-span-4">
            <label
              htmlFor="attendance-date"
              className="block text-sm font-semibold text-slate-700 dark:text-white mb-2"
            >
              Date
            </label>
            <input
              id="attendance-date"
              type="date"
              required
              value={date}
              onChange={(e) => {
                if (e.target.value) onChangeDate(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          {/* Status Selector */}
          <div className="md:col-span-8">
            <span className="block text-sm font-semibold text-slate-700 dark:text-white mb-2">
              Attendance Status
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeStatus('Full Day')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  status === 'Full Day'
                    ? 'bg-emerald-100 dark:bg-emerald-600 border-2 border-black dark:border-white text-black dark:text-white'
                    : 'bg-white dark:bg-black border border-black dark:border-white text-black dark:text-white hover:bg-emerald-50 dark:hover:bg-zinc-900'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-black dark:text-white" />
                <span className="text-black dark:text-white">Full Day</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeStatus('Half Day')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  status === 'Half Day'
                    ? 'bg-amber-500 dark:bg-amber-500 border-amber-500 text-white dark:text-black'
                    : 'bg-white dark:bg-black border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-amber-50 dark:hover:bg-amber-950/40'
                }`}
              >
                <Clock className="w-4 h-4 shrink-0" />
                <span>Half Day</span>
              </button>

              <button
                type="button"
                onClick={() => onChangeStatus('Off')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  status === 'Off'
                    ? 'bg-rose-600 dark:bg-rose-500 border-rose-600 dark:border-rose-500 text-white'
                    : 'bg-white dark:bg-black border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-rose-50 dark:hover:bg-rose-950/40'
                }`}
              >
                <CalendarOff className="w-4 h-4 shrink-0" />
                <span>Off</span>
              </button>
            </div>
          </div>
        </div>

        {/* Shift Selector (hidden/disabled when Off is selected) */}
        {status !== 'Off' && (
          <div>
            <span className="block text-sm font-semibold text-slate-700 dark:text-white mb-2">
              Shift Worked
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeShift('Morning')}
                style={{ backgroundColor: '#ffb600' }}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  shift === 'Morning'
                    ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-500 text-teal-900 dark:text-teal-100'
                    : 'bg-white dark:bg-black border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-900'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Sunrise className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span>Morning Shift</span>
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-zinc-200 mt-1">
                  {user.morningShift}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onChangeShift('Evening')}
                style={{ backgroundColor: '#8b99f4' }}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  shift === 'Evening'
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-900 dark:text-indigo-100'
                    : 'bg-white dark:bg-black border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-900'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Sunset className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>Evening Shift</span>
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-zinc-200 mt-1">
                  {user.eveningShift}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onChangeShift('Both')}
                style={{ backgroundColor: '#4fe35d' }}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  shift === 'Both'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-900 dark:text-emerald-100'
                    : 'bg-white dark:bg-black border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-900'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
                  <Sun className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Both / Full Shift</span>
                </span>
                <span className="text-xs text-slate-500 dark:text-zinc-200 mt-1">
                  Morning & Evening combined
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Note & Submit Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-8">
            <label
              htmlFor="attendance-note"
              className="block text-sm font-semibold text-slate-700 dark:text-white mb-2"
            >
              Note / Reason{' '}
              <span className="font-normal text-slate-500 dark:text-zinc-200">
                (optional)
              </span>
            </label>
            <input
              id="attendance-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => onChangeNote(e.target.value)}
              placeholder={
                status === 'Off'
                  ? 'e.g., Personal leave, sick day, public holiday'
                  : status === 'Half Day'
                  ? 'e.g., Covered morning shift only'
                  : 'e.g., Completed both shifts on schedule'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-black text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
            />
          </div>

          <div className="md:col-span-4">
            <button
              type="submit"
              style={{ backgroundColor: '#0086ff' }}
              className="w-full py-2.5 px-5 rounded-xl bg-[#0086ff] hover:opacity-90 text-white font-semibold text-sm transition-opacity flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0 text-white" />
              <span className="text-white">Add / Update Entry</span>
            </button>
          </div>
        </div>
      </form>
    </section>
  );
};
