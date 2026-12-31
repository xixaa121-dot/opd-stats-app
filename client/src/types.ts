export interface AgeBandMeta {
  key: string;
  label: string;
  excelLabel: string;
  min: number;
  max: number;
  isChild: boolean;
}

export interface BandCount {
  M: number;
  F: number;
  total: number;
}

export interface AgeMatrix {
  bands: Record<string, BandCount>;
  male: number;
  female: number;
  childrenM: number;
  childrenF: number;
  adultsM: number;
  adultsF: number;
  total: number;
}

export interface DepartmentSummary extends AgeMatrix {
  key: string;
  name: string;
  shortName: string;
  order: number;
  alwaysShow: boolean;
  badgeColor: string;
  excelHeaderFill: string;
  excelAltFill: string;
}

export interface DoctorBreakdown {
  docId: string;
  name: string;
  designation: string;
  departmentKey: string;
  departmentName: string;
  male: number;
  female: number;
  total: number;
}

export interface HealthInfo {
  ok: boolean;
  connected?: boolean;
  server?: string;
  port?: number;
  database?: string;
  sqlVersion?: string;
  minConsultDate?: string;
  maxConsultDate?: string;
  totalCases?: number;
  availableYears?: number[];
  error?: string;
}

export interface MissingCaseEntry {
  tokenId: number;
  tokenNo: number;
  hospNo: number;
  patientName: string;
  sex: string;
  ageYears: number;
  docId: string;
  doctorName: string;
  designation: string;
  departmentKey: string;
  departmentName: string;
  billId: number;
  generatedTime: string;
  consultedBy: string;
  consultedAt: string;
}

export interface UnconsultedCaseEntry {
  caseId: number;
  hospNo: number;
  patientName: string;
  sex: string;
  ageYears: number;
  docId: string;
  doctorName: string;
  designation: string;
  departmentKey: string;
  departmentName: string;
  tokenNo: number;
  billId: number;
  queueStatusId: number | null;
  queueStatusName: string;
  consultDate: string;
  createdBy: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  date: string;
  triggeredAt: string;
  triggerType: 'scheduled' | 'manual';
  missingCount: number;
  unconsultedCount: number;
  totalPending: number;
  missingCaseEntries: MissingCaseEntry[];
  unconsultedCaseEntries: UnconsultedCaseEntry[];
  isRead: boolean;
}

export interface NotificationsResponse {
  scheduleTime: string;
  unreadCount: number;
  notifications: NotificationItem[];
}

export interface DailyReportResponse {
  date: string;
  year: number;
  month: number;
  day: number;
  generatedAt: string;
  fromCache?: boolean;
  ageBands: AgeBandMeta[];
  totals: AgeMatrix;
  departments: DepartmentSummary[];
  doctors: DoctorBreakdown[];
  unmappedCount: number;
  missingCaseEntries?: MissingCaseEntry[];
  unconsultedCaseEntries?: UnconsultedCaseEntry[];
}

export interface DailySeriesItem {
  day: number;
  date: string;
  weekday: string;
  isFriday: boolean;
  male: number;
  female: number;
  total: number;
}

export interface DepartmentDailyGrid {
  key: string;
  name: string;
  shortName: string;
  badgeColor: string;
  dailyTotals: number[];
  bandDays: Record<string, { M: number[]; F: number[] }>;
  total: number;
  male: number;
  female: number;
}

export interface MonthlyReportResponse {
  year: number;
  month: number;
  daysInMonth: number;
  populatedDays: number;
  generatedAt: string;
  fromCache?: boolean;
  ageBands: AgeBandMeta[];
  totals: AgeMatrix;
  departments: DepartmentSummary[];
  doctors: DoctorBreakdown[];
  unmappedCount: number;
  dailySeries: DailySeriesItem[];
  departmentDaily: DepartmentDailyGrid[];
}

export interface MonthlySeriesItem {
  month: number;
  label: string;
  male: number;
  female: number;
  total: number;
}

export interface DepartmentMonthlyGrid {
  key: string;
  name: string;
  shortName: string;
  badgeColor: string;
  monthlyTotals: number[];
  bandMonths: Record<string, { M: number[]; F: number[] }>;
  total: number;
  male: number;
  female: number;
}

export interface YearlyReportResponse {
  year: number;
  generatedAt: string;
  fromCache?: boolean;
  ageBands: AgeBandMeta[];
  totals: AgeMatrix;
  departments: DepartmentSummary[];
  doctors: DoctorBreakdown[];
  unmappedCount: number;
  monthlySeries: MonthlySeriesItem[];
  departmentMonthly: DepartmentMonthlyGrid[];
}

export interface DepartmentConfigItem {
  key: string;
  name: string;
  shortName: string;
  order: number;
  alwaysShow: boolean;
  excelHeaderFill: string;
  excelAltFill: string;
  badgeColor: string;
  isAncSplit?: 'anc' | 'other';
  patterns: string[];
  excludePatterns?: string[];
}

export interface MappingConfig {
  ancIcdPrefixes: string[];
  departments: DepartmentConfigItem[];
  doctorOverrides: Record<string, string>;
}

export type UserRole = 'admin' | 'staff';

export interface AppUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface DoctorMappingRow {
  docId: string;
  name: string;
  designation: string;
  isActive: boolean;
  visits: number;
  resolvedDepartmentKey: string;
  resolvedDepartmentName: string;
  isUnmapped: boolean;
}
