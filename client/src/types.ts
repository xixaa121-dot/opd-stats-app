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
  maxAdmitDate?: string;
  totalAdmissions?: number;
  ipdAvailableYears?: number[];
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

export type UserRole = 'superadmin' | 'admin' | 'staff';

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

// --- Inpatient (IPD) Admission Report Types ---

export type IpdMode = 'daily' | 'monthly' | 'yearly' | 'range';

export interface IpdAgeGroupRow {
  key: string;
  label: string;
  isChild: boolean;
  male: number;
  female: number;
  total: number;
}

export interface IpdWardSummary {
  name: string;
  male: number;
  female: number;
  total: number;
}

export interface IpdOutcomeSummary {
  statusId: number;
  name: string;
  male: number;
  female: number;
  total: number;
}

export interface IpdDoctorSummary {
  docId: string;
  name: string;
  designation: string;
  specialtyKey: string;
  specialtyName: string;
  male: number;
  female: number;
  total: number;
}

export interface IpdTrendPoint {
  key: string;
  label: string;
  subLabel: string;
  male: number;
  female: number;
  total: number;
}

export interface IpdReportResponse {
  mode: IpdMode;
  periodLabel: string;
  fileSlug: string;
  startDate: string;
  endDate: string;
  year: number | null;
  month: number | null;
  day: number | null;
  generatedAt: string;
  fromCache?: boolean;
  ageBands: AgeBandMeta[];
  totals: AgeMatrix;
  ageGroupSummary: IpdAgeGroupRow[];
  specialties: DepartmentSummary[];
  wards: IpdWardSummary[];
  outcomes: IpdOutcomeSummary[];
  doctors: IpdDoctorSummary[];
  trendSeries: IpdTrendPoint[];
}

// --- Foreign Patients Report Types (No Age Grouping — Male / Female / Total & Specialties) ---

export interface SexTotalSummary {
  male: number;
  female: number;
  total: number;
}

export interface ForeignSpecialtyRow extends SexTotalSummary {
  key: string;
  name: string;
  shortName: string;
  order: number;
  badgeColor: string;
}

export interface ForeignNationalityRow {
  country: string;
  opdMale: number;
  opdFemale: number;
  opdTotal: number;
  ipdMale: number;
  ipdFemale: number;
  ipdTotal: number;
}

export interface ForeignTrendPoint {
  key: string;
  label: string;
  subLabel: string;
  opdMale: number;
  opdFemale: number;
  opdTotal: number;
  ipdMale: number;
  ipdFemale: number;
  ipdTotal: number;
}

export interface ForeignReportResponse {
  mode: IpdMode;
  periodLabel: string;
  fileSlug: string;
  startDate: string;
  endDate: string;
  year: number | null;
  month: number | null;
  day: number | null;
  generatedAt: string;
  fromCache?: boolean;
  opdTotals: SexTotalSummary;
  ipdTotals: SexTotalSummary;
  opdSpecialties: ForeignSpecialtyRow[];
  ipdSpecialties: ForeignSpecialtyRow[];
  nationalities: ForeignNationalityRow[];
  trendSeries: ForeignTrendPoint[];
}
