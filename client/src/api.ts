import type {
  AppUser,
  DailyReportResponse,
  DoctorMappingRow,
  ForeignReportResponse,
  HealthInfo,
  IpdMode,
  IpdReportResponse,
  MappingConfig,
  MonthlyReportResponse,
  NotificationItem,
  NotificationsResponse,
  UserRole,
  YearlyReportResponse
} from './types';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

async function fetchJson<T>(url: string, init?: RequestInit, suppressUnauth = false): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init
  });
  if (res.status === 401 && !suppressUnauth && unauthorizedHandler) {
    unauthorizedHandler();
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

// --- Auth ---

export async function getCurrentUser(): Promise<AppUser | null> {
  try {
    const res = await fetchJson<{ authenticated: boolean; user: AppUser }>('/api/auth/me', undefined, true);
    return res.authenticated ? res.user : null;
  } catch {
    return null;
  }
}

export function login(username: string, password: string): Promise<{ ok: boolean; user: AppUser }> {
  return fetchJson<{ ok: boolean; user: AppUser }>(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    },
    true
  );
}

export function logout(): Promise<{ ok: boolean }> {
  return fetchJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, true);
}

export function changeOwnPassword(currentPassword: string, newPassword: string): Promise<{ ok: boolean; user: AppUser }> {
  return fetchJson<{ ok: boolean; user: AppUser }>('/api/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword })
  });
}

// --- Admin User Management ---

export function listUsers(): Promise<{ users: AppUser[] }> {
  return fetchJson<{ users: AppUser[] }>('/api/auth/users');
}

export function createUser(payload: {
  username: string;
  fullName: string;
  role: UserRole;
  password: string;
}): Promise<{ ok: boolean; user: AppUser }> {
  return fetchJson<{ ok: boolean; user: AppUser }>('/api/auth/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export function updateUser(
  id: string,
  payload: { fullName?: string; role?: UserRole; active?: boolean }
): Promise<{ ok: boolean; user: AppUser }> {
  return fetchJson<{ ok: boolean; user: AppUser }>(`/api/auth/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

export function resetUserPassword(id: string, newPassword: string): Promise<{ ok: boolean; user: AppUser }> {
  return fetchJson<{ ok: boolean; user: AppUser }>(`/api/auth/users/${encodeURIComponent(id)}/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ newPassword })
  });
}

export function deleteUser(id: string): Promise<{ ok: boolean; deleted: boolean; id: string }> {
  return fetchJson<{ ok: boolean; deleted: boolean; id: string }>(`/api/auth/users/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

// --- OPD Reports ---

export function getHealth(): Promise<HealthInfo> {
  return fetchJson<HealthInfo>('/api/health');
}

export function getDailyReport(date: string, refresh = false): Promise<DailyReportResponse> {
  return fetchJson<DailyReportResponse>(`/api/opd/daily?date=${encodeURIComponent(date)}${refresh ? '&refresh=1' : ''}`);
}

export function getMonthlyReport(year: number, month: number, refresh = false): Promise<MonthlyReportResponse> {
  return fetchJson<MonthlyReportResponse>(`/api/opd/monthly?year=${year}&month=${month}${refresh ? '&refresh=1' : ''}`);
}

export function getYearlyReport(year: number, refresh = false): Promise<YearlyReportResponse> {
  return fetchJson<YearlyReportResponse>(`/api/opd/yearly?year=${year}${refresh ? '&refresh=1' : ''}`);
}

export function getMappingConfig(): Promise<MappingConfig> {
  return fetchJson<MappingConfig>('/api/config/mappings');
}

export function saveMappingConfig(cfg: MappingConfig): Promise<{ ok: boolean; config: MappingConfig }> {
  return fetchJson<{ ok: boolean; config: MappingConfig }>('/api/config/mappings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg)
  });
}

export function getDoctorsForYear(year: number): Promise<{ year: number; doctors: DoctorMappingRow[] }> {
  return fetchJson<{ year: number; doctors: DoctorMappingRow[] }>(`/api/doctors?year=${year}`);
}

export function getYearlyExportUrl(year: number, refresh = false): string {
  return `/api/export/yearly?year=${year}${refresh ? '&refresh=1' : ''}`;
}

export function getMonthlyExportUrl(year: number, month: number, refresh = false): string {
  return `/api/export/monthly?year=${year}&month=${month}${refresh ? '&refresh=1' : ''}`;
}

// --- Inpatient (IPD) Admission Reports ---

export interface IpdQueryParams {
  mode: IpdMode;
  date?: string;
  year?: number;
  month?: number;
  startDate?: string;
  endDate?: string;
  refresh?: boolean;
}

function buildIpdQueryString(params: IpdQueryParams): string {
  const qs = new URLSearchParams();
  qs.set('mode', params.mode);
  if (params.mode === 'daily' && params.date) qs.set('date', params.date);
  if (params.mode === 'monthly') {
    if (params.year) qs.set('year', String(params.year));
    if (params.month) qs.set('month', String(params.month));
  }
  if (params.mode === 'yearly' && params.year) {
    qs.set('year', String(params.year));
  }
  if (params.mode === 'range') {
    if (params.startDate) qs.set('startDate', params.startDate);
    if (params.endDate) qs.set('endDate', params.endDate);
  }
  if (params.refresh) qs.set('refresh', '1');
  return qs.toString();
}

export function getIpdReport(params: IpdQueryParams): Promise<IpdReportResponse> {
  return fetchJson<IpdReportResponse>(`/api/ipd/report?${buildIpdQueryString(params)}`);
}

export function getIpdExportUrl(params: IpdQueryParams): string {
  return `/api/ipd/export?${buildIpdQueryString(params)}`;
}

// --- Foreign Patients Reports ---

export function getForeignReport(params: IpdQueryParams): Promise<ForeignReportResponse> {
  return fetchJson<ForeignReportResponse>(`/api/foreign/report?${buildIpdQueryString(params)}`);
}

export function getForeignExportUrl(params: IpdQueryParams): string {
  return `/api/foreign/export?${buildIpdQueryString(params)}`;
}

// --- Daily 11:30 PM Notifications ---

export function getNotifications(): Promise<NotificationsResponse> {
  return fetchJson<NotificationsResponse>('/api/notifications');
}

export function markNotificationRead(id: string): Promise<{ ok: boolean; notification: NotificationItem }> {
  return fetchJson<{ ok: boolean; notification: NotificationItem }>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    { method: 'POST' }
  );
}

export function markAllNotificationsRead(): Promise<{ ok: boolean }> {
  return fetchJson<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' });
}

export function runNotificationCheck(date?: string): Promise<{ ok: boolean; notification: NotificationItem }> {
  return fetchJson<{ ok: boolean; notification: NotificationItem }>('/api/notifications/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(date ? { date } : {})
  });
}
