export function padTwo(num: number): string {
  return String(num).padStart(2, '0');
}

export function getTodayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${padTwo(now.getMonth() + 1)}-${padTwo(now.getDate())}`;
}

export function getCurrentMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${padTwo(now.getMonth() + 1)}`;
}

export function getFirstOfMonthISO(monthISO?: string): string {
  const target = monthISO || getCurrentMonthISO();
  return `${target}-01`;
}

export function parseLocalDate(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function formatDisplayDate(dateISO: string): string {
  if (!dateISO) return '';
  const date = parseLocalDate(dateISO);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateISO: string): string {
  if (!dateISO) return '';
  const date = parseLocalDate(dateISO);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthLabel(monthISO: string): string {
  if (!monthISO) return '';
  const [y, m] = monthISO.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, 1, 12, 0, 0);
  return date.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function getDayOfWeek(dateISO: string, style: 'short' | 'long' = 'short'): string {
  if (!dateISO) return '';
  const date = parseLocalDate(dateISO);
  return date.toLocaleDateString('en-US', { weekday: style });
}

export function getDatesInRange(startISO: string, endISO: string): string[] {
  if (!startISO || !endISO || startISO > endISO) return [];
  const dates: string[] = [];
  const cursor = parseLocalDate(startISO);
  const end = parseLocalDate(endISO);

  let guard = 0;
  while (cursor <= end && guard < 1500) {
    const iso = `${cursor.getFullYear()}-${padTwo(cursor.getMonth() + 1)}-${padTwo(cursor.getDate())}`;
    dates.push(iso);
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }

  return dates;
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24;
  const [hourStr, minStr] = time24.split(':');
  const hour24 = Number(hourStr);
  const minutes = padTwo(Number(minStr));
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${padTwo(hour12)}:${minutes} ${period}`;
}

export function formatShiftRange(start24: string, end24: string): string {
  return `${formatTime12h(start24)} - ${formatTime12h(end24)}`;
}

export function calculateEarnedAmount(status: 'Full Day' | 'Half Day' | 'Off', salaryPerDay: number): number {
  const rate = Number.isFinite(salaryPerDay) ? salaryPerDay : 0;
  if (status === 'Full Day') return rate;
  if (status === 'Half Day') return rate * 0.5;
  return 0;
}

export function formatCurrency(amount: number, symbol: string = '$'): string {
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}
