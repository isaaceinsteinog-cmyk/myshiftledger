export type AttendanceStatus = 'Full Day' | 'Half Day' | 'Off';

export type ShiftOption = 'Morning' | 'Evening' | 'Both';

export type FilterScope = 'month' | 'all';

export type ThemeMode = 'light' | 'dark';

export interface UserAccount {
  email: string;
  fullName: string;
  salaryPerDay: number;
  morningShift: string;
  eveningShift: string;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  currencySymbol: string;
  trackingStartDate: string;
  createdAt: string;
}

export interface AttendanceEntry {
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  shift: ShiftOption | null;
  note: string;
  updatedAt: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

export interface KpiSummary {
  expectedSalary: number;
  totalLoggedDays: number;
  totalFullDays: number;
  totalHalfDays: number;
  totalOffs: number;
}
