import { AttendanceEntry, AttendanceStatus, ShiftOption, UserAccount } from '../types';

export interface UserWithEntries {
  user: UserAccount;
  entries: AttendanceEntry[];
}

export interface AuthResponse {
  token: string;
  user: UserAccount;
  entries: AttendanceEntry[];
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'ShiftLedger');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const data = (await response.json().catch(() => ({}))) as {
    error?: string;
  } & T;

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data;
}

export function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

// --- User API ---
export function apiLogin(email: string, password: string): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export interface SignupPayload {
  email: string;
  fullName: string;
  password: string;
  salaryPerDay: number;
  currencySymbol: string;
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  morningShift: string;
  eveningShift: string;
  trackingStartDate: string;
}

export function apiSignup(payload: SignupPayload): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function apiRestoreSession(): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/api/me', {
    method: 'GET',
    cache: 'no-store',
  });
}

export function apiLogout(): Promise<{ loggedOut: boolean }> {
  return apiRequest<{ loggedOut: boolean }>('/api/auth/logout', {
    method: 'POST',
  });
}

export function apiUpdateProfile(
  token: string,
  updatedUser: UserAccount
): Promise<{ user: UserAccount }> {
  return apiRequest<{ user: UserAccount }>(
    '/api/me',
    {
      method: 'PUT',
      body: JSON.stringify(updatedUser),
    },
    token
  );
}

export function apiUpdateUserPassword(
  token: string,
  existingPassword: string,
  newPassword: string
): Promise<{ token: string; updated: boolean }> {
  return apiRequest<{ token: string; updated: boolean }>(
    '/api/me/password',
    {
      method: 'POST',
      body: JSON.stringify({ existingPassword, newPassword }),
    },
    token
  );
}

export function apiUpsertEntry(
  token: string,
  entry: {
    date: string;
    status: AttendanceStatus;
    shift: ShiftOption | null;
    note: string;
  }
): Promise<{ entries: AttendanceEntry[] }> {
  return apiRequest<{ entries: AttendanceEntry[] }>(
    '/api/me/entries',
    {
      method: 'PUT',
      body: JSON.stringify(entry),
    },
    token
  );
}

export function apiBulkMarkEntries(
  token: string,
  dates: string[],
  status: AttendanceStatus
): Promise<{ entries: AttendanceEntry[] }> {
  return apiRequest<{ entries: AttendanceEntry[] }>(
    '/api/me/entries/bulk',
    {
      method: 'POST',
      body: JSON.stringify({ dates, status }),
    },
    token
  );
}

export function apiDeleteEntry(
  token: string,
  dateISO: string
): Promise<{ entries: AttendanceEntry[] }> {
  return apiRequest<{ entries: AttendanceEntry[] }>(
    `/api/me/entries/${encodeURIComponent(dateISO)}`,
    {
      method: 'DELETE',
    },
    token
  );
}

export function apiResetAllEntries(
  token: string,
  password: string
): Promise<{ entries: AttendanceEntry[] }> {
  return apiRequest<{ entries: AttendanceEntry[] }>(
    '/api/me/entries/reset',
    {
      method: 'POST',
      body: JSON.stringify({ password }),
    },
    token
  );
}

export async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const migratedFlag = localStorage.getItem('shiftledger_migrated_v1');
    if (migratedFlag === 'true') return;

    const rawUsers = localStorage.getItem('shiftledger_users');
    if (!rawUsers) {
      localStorage.setItem('shiftledger_migrated_v1', 'true');
      return;
    }

    const parsedUsers = JSON.parse(rawUsers) as Record<string, Record<string, unknown>>;
    const users = Object.values(parsedUsers || {}).filter(
      (u) => u && typeof u === 'object' && typeof u.email === 'string'
    );

    if (users.length === 0) {
      localStorage.setItem('shiftledger_migrated_v1', 'true');
      return;
    }

    const entriesByEmail: Record<string, unknown> = {};
    for (const user of users) {
      const email = String(user.email).trim().toLowerCase();
      const rawEntries = localStorage.getItem(`shiftledger_records_${email}`);
      if (rawEntries) {
        try {
          entriesByEmail[email] = JSON.parse(rawEntries);
        } catch {
          entriesByEmail[email] = [];
        }
      }
    }

    await apiRequest<{ migrated: boolean }>('/api/migrate-local', {
      method: 'POST',
      body: JSON.stringify({ users, entriesByEmail }),
    });

    // Clear sensitive legacy plaintext user/password records from localStorage
    for (const user of users) {
      const email = String(user.email).trim().toLowerCase();
      localStorage.removeItem(`shiftledger_records_${email}`);
    }
    localStorage.removeItem('shiftledger_users');
    localStorage.removeItem('shiftledger_session');
    localStorage.removeItem('shiftledger_admin_password');
    localStorage.setItem('shiftledger_migrated_v1', 'true');
  } catch {
    // Allow retry on next boot if server was temporarily unavailable
  }
}

// --- Super Admin API ---
export function apiAdminUnlock(
  password: string
): Promise<{ token: string; users: UserWithEntries[] }> {
  return apiRequest<{ token: string; users: UserWithEntries[] }>(
    '/api/admin/unlock',
    {
      method: 'POST',
      body: JSON.stringify({ password }),
    }
  );
}

export function apiAdminLock(token: string): Promise<{ locked: boolean }> {
  return apiRequest<{ locked: boolean }>(
    '/api/admin/lock',
    {
      method: 'POST',
    },
    token
  );
}

export function apiAdminFetchUsers(
  token: string
): Promise<{ users: UserWithEntries[] }> {
  return apiRequest<{ users: UserWithEntries[] }>(
    '/api/admin/users',
    {
      method: 'GET',
    },
    token
  );
}

export function apiAdminUpdatePassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<{ token: string; updated: boolean }> {
  return apiRequest<{ token: string; updated: boolean }>(
    '/api/admin/password',
    {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    },
    token
  );
}

export function apiAdminDeleteUser(
  token: string,
  email: string
): Promise<{ deleted: boolean; email: string }> {
  return apiRequest<{ deleted: boolean; email: string }>(
    `/api/admin/users/${encodeURIComponent(email)}`,
    {
      method: 'DELETE',
    },
    token
  );
}
