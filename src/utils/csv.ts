import { AttendanceEntry, FilterScope, UserAccount } from '../types';
import { calculateEarnedAmount, getDayOfWeek } from './date';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatShiftForCsv(entry: AttendanceEntry, user: UserAccount): string {
  if (entry.status === 'Off' || !entry.shift) return 'N/A';
  if (entry.shift === 'Morning') return `Morning Shift (${user.morningShift})`;
  if (entry.shift === 'Evening') return `Evening Shift (${user.eveningShift})`;
  return `Both / Full Shift (${user.morningShift} & ${user.eveningShift})`;
}

export interface ExportCsvOptions {
  includeUserSlug?: boolean;
  includeUserInfo?: boolean;
}

function sanitizeFilenamePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function exportAttendanceCSV(
  entries: AttendanceEntry[],
  user: UserAccount,
  scope: FilterScope,
  selectedMonth: string,
  options?: ExportCsvOptions
): void {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));

  const headers = ['Date', 'Day', 'Status', 'Shift', 'Earned Amount', 'Notes'];
  const rows: string[][] = [headers];

  let totalFullDays = 0;
  let totalHalfDays = 0;
  let totalOffs = 0;
  let totalSalary = 0;

  for (const entry of sorted) {
    const earned = calculateEarnedAmount(entry.status, user.salaryPerDay);
    if (entry.status === 'Full Day') totalFullDays += 1;
    else if (entry.status === 'Half Day') totalHalfDays += 1;
    else totalOffs += 1;
    totalSalary += earned;

    rows.push([
      entry.date,
      getDayOfWeek(entry.date, 'long'),
      entry.status,
      formatShiftForCsv(entry, user),
      `${user.currencySymbol}${earned.toFixed(2)}`,
      entry.note || '',
    ]);
  }

  // Blank separator and summary section
  rows.push(['', '', '', '', '', '']);
  rows.push([
    'SUMMARY',
    `Total Logged Days: ${sorted.length}`,
    `Total Full Days: ${totalFullDays}`,
    `Total Half Days: ${totalHalfDays}`,
    `Total Offs: ${totalOffs}`,
    `Total Expected Salary: ${user.currencySymbol}${totalSalary.toFixed(2)}`,
  ]);

  if (options?.includeUserInfo) {
    rows.push([
      'USER',
      user.fullName,
      user.email,
      `Daily Rate: ${user.currencySymbol}${user.salaryPerDay.toFixed(2)}`,
      `Morning: ${user.morningShift}`,
      `Evening: ${user.eveningShift}`,
    ]);
  }

  const csvContent = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const fileSuffix = scope === 'month' ? selectedMonth : 'all_time';
  const userSlug = options?.includeUserSlug
    ? `${sanitizeFilenamePart(user.fullName || user.email) || 'user'}_`
    : '';
  const filename = `attendance_report_${userSlug}${fileSuffix}.csv`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

