import { useCallback, useEffect, useState } from 'react';
import {
  BedDouble,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Globe,
  Printer,
  RefreshCw,
  User,
  Users
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { getForeignExportUrl, getForeignReport } from '../api';
import type { ForeignReportResponse, IpdMode } from '../types';

const MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function pct(part: number, total: number): string {
  if (!total) return '0.0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

interface ForeignPatientsReportPageProps {
  availableYears: number[];
  defaultDate: string;
  defaultYear: number;
  defaultMonth: number;
}

export function ForeignPatientsReportPage({
  availableYears,
  defaultDate,
  defaultYear,
  defaultMonth
}: ForeignPatientsReportPageProps) {
  const [mode, setMode] = useState<IpdMode>('monthly');
  const [date, setDate] = useState(defaultDate);
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(defaultMonth);
  const [startDate, setStartDate] = useState(`${defaultYear}-${String(defaultMonth).padStart(2, '0')}-01`);
  const [endDate, setEndDate] = useState(defaultDate);

  const [data, setData] = useState<ForeignReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hideZeroOpd, setHideZeroOpd] = useState(true);
  const [hideZeroIpd, setHideZeroIpd] = useState(true);
  const [showNationalities, setShowNationalities] = useState(true);

  const buildParams = useCallback(
    (refresh = false) => ({
      mode,
      date,
      year,
      month,
      startDate,
      endDate,
      refresh
    }),
    [mode, date, year, month, startDate, endDate]
  );

  const load = useCallback(
    async (refresh = false) => {
      if (mode === 'range' && startDate > endDate) {
        setError('Start date must be on or before end date.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await getForeignReport(buildParams(refresh));
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load foreign patients report');
      } finally {
        setLoading(false);
      }
    },
    [buildParams, mode, startDate, endDate]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const exportUrl = getForeignExportUrl(buildParams(false));
  const years = availableYears.length > 0 ? availableYears : [defaultYear];

  const visibleOpdSpecs = data
    ? hideZeroOpd
      ? data.opdSpecialties.filter((s) => s.total > 0)
      : data.opdSpecialties
    : [];
  const hiddenOpdCount = data ? data.opdSpecialties.length - visibleOpdSpecs.length : 0;

  const visibleIpdSpecs = data
    ? hideZeroIpd
      ? data.ipdSpecialties.filter((s) => s.total > 0)
      : data.ipdSpecialties
    : [];
  const hiddenIpdCount = data ? data.ipdSpecialties.length - visibleIpdSpecs.length : 0;

  const opdChartData = (data?.opdSpecialties || [])
    .filter((s) => s.total > 0)
    .map((s) => ({
      name: s.shortName,
      fullName: s.name,
      Male: s.male,
      Female: s.female
    }));

  return (
    <div className="space-y-4">
      {/* Print header */}
      <div className="hidden print-only mb-3 border-b border-slate-400 pb-2">
        <div className="flex items-center gap-3">
          <img src="/hospital-logo.jpg" alt="Tha Atoll Hospital Logo" className="w-12 h-12 object-contain" />
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-700">Tha Atoll Hospital</div>
            <h1 className="text-lg font-bold">Foreign Patients Statistics Report</h1>
            <p className="text-xs text-slate-600">
              Period: {data?.periodLabel || ''} ({data?.startDate} to {data?.endDate}) · Source: HIS_V3_9 (Foreign Patients)
            </p>
          </div>
        </div>
      </div>

      {/* Header + Controls */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center">
              <Globe className="w-4 h-4 text-amber-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Foreign Patients Report</h2>
              <p className="text-xs text-slate-500">
                Separate census for foreign patients (HIS Foreign registry) — Male, Female, Total &amp; Specialties (no age grouping)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => load(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <a
              href={exportUrl}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-amber-600 text-white hover:bg-amber-700"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-slate-800 text-white hover:bg-slate-700"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>

        {/* Period mode selector + date controls */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {([
              { key: 'daily', label: 'Daily' },
              { key: 'monthly', label: 'Monthly' },
              { key: 'yearly', label: 'Yearly' },
              { key: 'range', label: 'Custom Range' }
            ] as { key: IpdMode; label: string }[]).map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMode(m.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  mode === m.key
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'daily' && (
              <>
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                  <button
                    type="button"
                    onClick={() => setDate((d) => shiftDate(d, -1))}
                    className="p-2 hover:bg-slate-100 text-slate-600 border-r border-slate-200"
                    title="Previous day"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-1.5 px-3">
                    <Calendar className="w-4 h-4 text-amber-600" />
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => e.target.value && setDate(e.target.value)}
                      className="text-sm font-medium text-slate-800 outline-none py-1"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setDate((d) => shiftDate(d, 1))}
                    className="p-2 hover:bg-slate-100 text-slate-600 border-l border-slate-200"
                    title="Next day"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setDate(defaultDate)}
                  className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
                >
                  Latest Day
                </button>
              </>
            )}

            {mode === 'monthly' && (
              <>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="text-sm font-medium border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-slate-800"
                >
                  {MONTH_OPTIONS.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="text-sm font-medium border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-slate-800"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </>
            )}

            {mode === 'yearly' && (
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="text-sm font-medium border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-slate-800"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}

            {mode === 'range' && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 text-slate-600">
                  From
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => e.target.value && setStartDate(e.target.value)}
                    className="text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1 bg-white text-slate-800"
                  />
                </label>
                <label className="flex items-center gap-1.5 text-slate-600">
                  To
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => e.target.value && setEndDate(e.target.value)}
                    className="text-sm font-medium border border-slate-300 rounded-lg px-2.5 py-1 bg-white text-slate-800"
                  />
                </label>
              </div>
            )}

            {data && (
              <span className="text-xs text-slate-500 ml-1">
                Showing <strong className="text-slate-700">{data.periodLabel}</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          Querying HIS_V3_9 foreign patient records...
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards — Male / Female / Total ONLY (no age groups) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print-kpi-grid-4 print-break-avoid">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
                <span>Foreign OPD Visits</span>
                <Users className="w-4 h-4 text-teal-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                {data.opdTotals.total.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {data.opdSpecialties.filter((s) => s.total > 0).length} active specialt
                {data.opdSpecialties.filter((s) => s.total > 0).length === 1 ? 'y' : 'ies'}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
                <span>Foreign OPD Males</span>
                <User className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-blue-700 tabular-nums">
                {data.opdTotals.male.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {pct(data.opdTotals.male, data.opdTotals.total)} of foreign OPD
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
                <span>Foreign OPD Females</span>
                <User className="w-4 h-4 text-rose-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-rose-700 tabular-nums">
                {data.opdTotals.female.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                {pct(data.opdTotals.female, data.opdTotals.total)} of foreign OPD
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
                <span>Foreign IPD Admissions</span>
                <BedDouble className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-indigo-700 tabular-nums">
                {data.ipdTotals.total.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-slate-500 tabular-nums">
                M: {data.ipdTotals.male.toLocaleString()} · F: {data.ipdTotals.female.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Primary Tables: (1) Foreign OPD Specialties & (2) Foreign IPD Specialties */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 print-two-col">
            {/* Table 1: Foreign OPD by Specialty */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col print-normal-table print-break-avoid">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    1. Foreign OPD Consultations by Specialty
                  </h3>
                  <p className="text-xs text-slate-500">
                    Male / Female / Total · {data.periodLabel}
                  </p>
                </div>
                <label className="no-print inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideZeroOpd}
                    onChange={(e) => setHideZeroOpd(e.target.checked)}
                    className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  Hide zero ({hiddenOpdCount})
                </label>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="text-left px-4 py-2.5 border-b border-r border-slate-200 font-semibold">
                        Specialty / Department
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-r border-slate-200 font-semibold text-blue-800 w-24">
                        Male
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-r border-slate-200 font-semibold text-rose-800 w-24">
                        Female
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-r border-slate-200 font-bold text-slate-900 bg-slate-200/70 w-24">
                        Total
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-slate-200 font-semibold text-slate-600 w-20">
                        %
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleOpdSpecs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                          No foreign OPD consultations recorded for {data.periodLabel}.
                        </td>
                      </tr>
                    ) : (
                      visibleOpdSpecs.map((spec, idx) => (
                        <tr
                          key={spec.key}
                          className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-amber-50/40`}
                        >
                          <td className="px-4 py-2.5 border-b border-r border-slate-200 font-medium text-slate-800">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle"
                              style={{ backgroundColor: spec.badgeColor }}
                            />
                            {spec.name}
                          </td>
                          <td className={`px-3 py-2.5 border-b border-r border-slate-200 text-center ${spec.male > 0 ? 'text-blue-800 font-medium' : 'text-slate-300'}`}>
                            {spec.male.toLocaleString()}
                          </td>
                          <td className={`px-3 py-2.5 border-b border-r border-slate-200 text-center ${spec.female > 0 ? 'text-rose-800 font-medium' : 'text-slate-300'}`}>
                            {spec.female.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 border-b border-r border-slate-200 text-center font-bold bg-slate-100/70 text-slate-900">
                            {spec.total.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 border-b border-slate-200 text-center text-slate-500">
                            {pct(spec.total, data.opdTotals.total)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 text-white font-bold">
                      <td className="px-4 py-2.5 border-r border-slate-700">TOTAL FOREIGN OPD</td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-sky-200">
                        {data.opdTotals.male.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-rose-200">
                        {data.opdTotals.female.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center bg-teal-700">
                        {data.opdTotals.total.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {data.opdTotals.total > 0 ? '100.0%' : '0.0%'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Table 2: Foreign IPD Admissions by Specialty */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col print-normal-table print-break-avoid">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    2. Foreign Inpatient (IPD) Admissions by Specialty
                  </h3>
                  <p className="text-xs text-slate-500">
                    Male / Female / Total · Admitted Under · {data.periodLabel}
                  </p>
                </div>
                <label className="no-print inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideZeroIpd}
                    onChange={(e) => setHideZeroIpd(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Hide zero ({hiddenIpdCount})
                </label>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="text-left px-4 py-2.5 border-b border-r border-slate-200 font-semibold">
                        Admitting Specialty
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-r border-slate-200 font-semibold text-blue-800 w-24">
                        Male
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-r border-slate-200 font-semibold text-rose-800 w-24">
                        Female
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-r border-slate-200 font-bold text-slate-900 bg-slate-200/70 w-24">
                        Total
                      </th>
                      <th className="text-center px-3 py-2.5 border-b border-slate-200 font-semibold text-slate-600 w-20">
                        %
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleIpdSpecs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                          No foreign inpatient admissions recorded for {data.periodLabel}.
                        </td>
                      </tr>
                    ) : (
                      visibleIpdSpecs.map((spec, idx) => (
                        <tr
                          key={spec.key}
                          className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-indigo-50/40`}
                        >
                          <td className="px-4 py-2.5 border-b border-r border-slate-200 font-medium text-slate-800">
                            <span
                              className="inline-block w-2.5 h-2.5 rounded-full mr-2 align-middle"
                              style={{ backgroundColor: spec.badgeColor }}
                            />
                            {spec.name}
                          </td>
                          <td className={`px-3 py-2.5 border-b border-r border-slate-200 text-center ${spec.male > 0 ? 'text-blue-800 font-medium' : 'text-slate-300'}`}>
                            {spec.male.toLocaleString()}
                          </td>
                          <td className={`px-3 py-2.5 border-b border-r border-slate-200 text-center ${spec.female > 0 ? 'text-rose-800 font-medium' : 'text-slate-300'}`}>
                            {spec.female.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 border-b border-r border-slate-200 text-center font-bold bg-slate-100/70 text-slate-900">
                            {spec.total.toLocaleString()}
                          </td>
                          <td className="px-3 py-2.5 border-b border-slate-200 text-center text-slate-500">
                            {pct(spec.total, data.ipdTotals.total)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 text-white font-bold">
                      <td className="px-4 py-2.5 border-r border-slate-700">TOTAL FOREIGN IPD</td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-sky-200">
                        {data.ipdTotals.male.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-rose-200">
                        {data.ipdTotals.female.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center bg-indigo-700">
                        {data.ipdTotals.total.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {data.ipdTotals.total > 0 ? '100.0%' : '0.0%'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>

          {/* Visual Charts */}
          {data.opdTotals.total > 0 && (
            <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <h3 className="text-sm font-semibold text-slate-800 mb-1">
                  Foreign OPD Visits by Specialty (Male vs Female)
                </h3>
                <p className="text-xs text-slate-500 mb-3">{data.periodLabel}</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={opdChartData} margin={{ top: 5, right: 12, left: -10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.fullName || _label
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Male" stackId="sex" fill="#2563eb" />
                      <Bar dataKey="Female" stackId="sex" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {data.trendSeries && data.trendSeries.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                  <h3 className="text-sm font-semibold text-slate-800 mb-1">
                    Foreign OPD Trend — {data.periodLabel}
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">Male vs Female visits over time</p>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.trendSeries} margin={{ top: 5, right: 12, left: -10, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <Tooltip
                          labelFormatter={(_label, payload) =>
                            payload?.[0]?.payload?.subLabel || _label
                          }
                        />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="opdMale" name="Male" stackId="t" fill="#2563eb" />
                        <Bar dataKey="opdFemale" name="Female" stackId="t" fill="#e11d48" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Country / Nationality Breakdown (OPD & IPD, Male / Female / Total) */}
          {data.nationalities.length > 0 && (
            <div
              className={`bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-normal-table ${
                showNationalities ? '' : 'no-print'
              }`}
            >
              <button
                type="button"
                onClick={() => setShowNationalities((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between bg-slate-50/70 hover:bg-slate-100/70 text-left border-b border-slate-200"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    3. Foreign Patients by Nationality / Country (Male / Female / Total)
                  </h3>
                  <p className="text-xs text-slate-500">
                    {data.nationalities.length} nationalit{data.nationalities.length === 1 ? 'y' : 'ies'} recorded in {data.periodLabel}
                  </p>
                </div>
                <span className="no-print inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  {showNationalities ? (
                    <>
                      Hide <ChevronUp className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      Show <ChevronDown className="w-4 h-4" />
                    </>
                  )}
                </span>
              </button>

              {showNationalities && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs tabular-nums">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700">
                        <th className="text-left px-4 py-2 border-b border-r border-slate-200 font-semibold">
                          Country / Nationality
                        </th>
                        <th className="text-center px-3 py-2 border-b border-r border-slate-200 font-semibold text-blue-800">
                          OPD Male
                        </th>
                        <th className="text-center px-3 py-2 border-b border-r border-slate-200 font-semibold text-rose-800">
                          OPD Female
                        </th>
                        <th className="text-center px-3 py-2 border-b border-r border-slate-300 font-bold text-slate-900 bg-slate-200/60">
                          OPD Total
                        </th>
                        <th className="text-center px-3 py-2 border-b border-r border-slate-200 font-semibold text-blue-800">
                          IPD Male
                        </th>
                        <th className="text-center px-3 py-2 border-b border-r border-slate-200 font-semibold text-rose-800">
                          IPD Female
                        </th>
                        <th className="text-center px-3 py-2 border-b border-slate-200 font-bold text-slate-900 bg-slate-200/60">
                          IPD Total
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.nationalities.map((row, idx) => (
                        <tr
                          key={row.country}
                          className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-amber-50/30`}
                        >
                          <td className="px-4 py-2 border-b border-r border-slate-200 font-medium text-slate-800">
                            {row.country}
                          </td>
                          <td className="px-3 py-2 border-b border-r border-slate-200 text-center text-blue-800">
                            {row.opdMale.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-r border-slate-200 text-center text-rose-800">
                            {row.opdFemale.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-r border-slate-300 text-center font-bold bg-slate-100/60 text-slate-900">
                            {row.opdTotal.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-r border-slate-200 text-center text-blue-800">
                            {row.ipdMale.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-r border-slate-200 text-center text-rose-800">
                            {row.ipdFemale.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-slate-200 text-center font-bold bg-slate-100/60 text-slate-900">
                            {row.ipdTotal.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-800 text-white font-bold">
                        <td className="px-4 py-2.5 border-r border-slate-700">TOTAL</td>
                        <td className="px-3 py-2.5 border-r border-slate-700 text-center text-sky-200">
                          {data.opdTotals.male.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-700 text-center text-rose-200">
                          {data.opdTotals.female.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-700 text-center bg-teal-700">
                          {data.opdTotals.total.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-700 text-center text-sky-200">
                          {data.ipdTotals.male.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 border-r border-slate-700 text-center text-rose-200">
                          {data.ipdTotals.female.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-center bg-indigo-700">
                          {data.ipdTotals.total.toLocaleString()}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
