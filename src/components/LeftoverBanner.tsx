import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarOff,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { AttendanceStatus } from '../types';
import { formatShortDate, getDayOfWeek } from '../utils/date';

interface LeftoverBannerProps {
  unmarkedDates: string[];
  trackingStartDate: string;
  onMarkNow: (dateISO: string) => void;
  onMarkAll: (status: AttendanceStatus) => void;
}

export const LeftoverBanner: React.FC<LeftoverBannerProps> = ({
  unmarkedDates,
  trackingStartDate,
  onMarkNow,
  onMarkAll,
}) => {
  if (unmarkedDates.length === 0) {
    return (
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 px-5 py-3.5 flex items-center gap-3">
        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <p className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
          All caught up! Zero unmarked dates from{' '}
          <span className="font-mono">{formatShortDate(trackingStartDate)}</span> through today.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-label="Leftover unmarked attendance dates"
      className="rounded-2xl border border-amber-300 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 p-5 space-y-3.5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <AlertCircle className="w-5 h-5" style={{ backgroundColor: '#f2ff00' }} />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-amber-950 dark:text-amber-100">
              Leftover Attendance Reminder ({unmarkedDates.length}{' '}
              {unmarkedDates.length === 1 ? 'day' : 'days'} unmarked)
            </h2>
            <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300/90">
              Missing entries detected between{' '}
              <span className="font-mono">{formatShortDate(trackingStartDate)}</span> and today.
              Click <span className="font-semibold">Mark Now</span> or bulk mark all dates below.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {/* Bulk Mark All Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onMarkAll('Full Day')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-white" />
            <span>Mark All Full</span>
          </button>

          <button
            type="button"
            onClick={() => onMarkAll('Half Day')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 shrink-0 text-white" />
            <span>Mark All Half</span>
          </button>

          <button
            type="button"
            onClick={() => onMarkAll('Off')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <CalendarOff className="w-3.5 h-3.5 shrink-0 text-white" />
            <span>Mark All Off</span>
          </button>
        </div>

        {/* Individual Unmarked Dates */}
        <div className="flex flex-wrap gap-2">
          {unmarkedDates.map((dateISO) => (
            <div
              key={dateISO}
              className="inline-flex items-center gap-2.5 pl-3 pr-1.5 py-1.5 rounded-xl bg-white dark:bg-zinc-950 border border-amber-200 dark:border-amber-800/70"
            >
              <span className="text-xs font-medium text-slate-800 dark:text-white font-mono tabular-nums whitespace-nowrap">
                {getDayOfWeek(dateISO, 'short')}, {formatShortDate(dateISO)}
              </span>
              <button
                type="button"
                onClick={() => onMarkNow(dateISO)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-black text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Mark Now</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
