import { ThemeMode } from '../types';

const THEME_KEY = 'shiftledger_theme_mode';

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function saveTheme(theme: ThemeMode): void {
  localStorage.setItem(THEME_KEY, theme);
}
