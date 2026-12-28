import type {
  DailyReportResponse,
  DoctorMappingRow,
  HealthInfo,
  MappingConfig,
  MonthlyReportResponse,
  YearlyReportResponse
} from './types';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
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
