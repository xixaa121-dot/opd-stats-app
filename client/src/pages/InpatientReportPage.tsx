import { useCallback, useEffect, useState } from 'react';
import {
  BedDouble,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Printer,
  RefreshCw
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
import { getIpdExportUrl, getIpdReport } from '../api';
import type { IpdMode, IpdReportResponse } from '../types';
import { KpiCards } from '../components/KpiCards';
import { DepartmentAgeMatrix } from '../components/DepartmentAgeMatrix';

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

interface InpatientReportPageProps {
  availableYears: number[];
  defaultDate: string;
  defaultYear: number;
  defaultMonth: number;
}

export function InpatientReportPage({
  availableYears,
  defaultDate,
  defaultYear,
  defaultMonth
}: InpatientReportPageProps) {
  const [mode, setMode] = useState<IpdMode>('monthly');
  const [date, setDate] = useState(defaultDate);
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(defaultMonth);
  const [startDate, setStartDate] = useState(`${defaultYear}-${String(defaultMonth).padStart(2, '0')}-01`);
  const [endDate, setEndDate] = useState(defaultDate);

  const [data, setData] = useState<IpdReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hideZeroSpecialties, setHideZeroSpecialties] = useState(true);
  const [showSecondary, setShowSecondary] = useState(false);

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
        const res = await getIpdReport(buildParams(refresh));
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load inpatient report');
      } finally {
        setLoading(false);
      }
    },
    [buildParams, mode, startDate, endDate]
  );

  useEffect(() => {
    load(false);
  }, [load]);

  const exportUrl = getIpdExportUrl(buildParams(false));
  const years = availableYears.length > 0 ? availableYears : [defaultYear];

  const visibleSpecialties = data
    ? hideZeroSpecialties
      ? data.specialties.filter((s) => s.total > 0)
      : data.specialties
    : [];
  const hiddenSpecCount = data ? data.specialties.length - visibleSpecialties.length : 0;

  const childrenTotal = data ? data.totals.childrenM + data.totals.childrenF : 0;
  const adultsTotal = data ? data.totals.adultsM + data.totals.adultsF : 0;

  const specialtyChartData = (data?.specialties || [])
    .filter((s) => s.total > 0)
    .map((s) => ({
      name: s.shortName,
      fullName: s.name,
      Male: s.male,
      Female: s.female,
      Total: s.total
    }));

  const ageChartData = (data?.ageGroupSummary || []).map((b) => ({
    name: b.label.replace(' yrs', '').replace('Below 1 yr', '<1'),
    fullName: b.label,
    Male: b.male,
    Female: b.female,
    Total: b.total
  }));

  return (
    <div className="space-y-4">
      {/* Print header */}
      <div className="hidden print-only mb-3 border-b border-slate-400 pb-2">
        <div className="flex items-center gap-3">
          <img src="/hospital-logo.jpg" alt="Tha Atoll Hospital Logo" className="w-12 h-12 object-contain" />
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-700">Tha Atoll Hospital</div>
            <h1 className="text-lg font-bold">Inpatient (IPD) Admission Statistics Report</h1>
            <p className="text-xs text-slate-600">
              Period: {data?.periodLabel || ''} ({data?.startDate} to {data?.endDate}) · Source: HIS_V3_9 (tblIPDAdmission)
            </p>
          </div>
        </div>
      </div>

      {/* Header + Controls */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center">
              <BedDouble className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Inpatient (IPD) Admission Report</h2>
              <p className="text-xs text-slate-500">
                Separate admission census by standard 10 age groups (M/F/Total) and admitting specialty (M/F/Total)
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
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
                    ? 'bg-indigo-600 text-white shadow-xs'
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
                    <Calendar className="w-4 h-4 text-indigo-600" />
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
          Querying HIS_V3_9 inpatient admissions...
        </div>
      ) : data ? (
        <>
          <KpiCards
            totals={data.totals}
            totalLabel="Total Admissions"
            subtitle={`${data.specialties.filter((s) => s.total > 0).length} active specialt${
              data.specialties.filter((s) => s.total > 0).length === 1 ? 'y' : 'ies'
            } · ${data.wards.length} ward${data.wards.length === 1 ? '' : 's'}`}
          />

          {/* Primary Two Requested Tables: (1) Age Groups M/F/Total and (2) Specialty M/F/Total */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 print-two-col">
            {/* Table 1: Admissions by Age Group (Male / Female / Total) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-normal-table print-break-avoid">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
                <h3 className="text-sm font-semibold text-slate-800">
                  1. Admissions by Age Group (Male / Female / Total)
                </h3>
                <p className="text-xs text-slate-500">
                  Same 10 standard age bands · Age calculated on admission date · {data.periodLabel}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="text-left px-4 py-2.5 border-b border-r border-slate-200 font-semibold">
                        Age Group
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
                    {data.ageGroupSummary.map((row, idx) => {
                      const isChildDivider = row.key === '10_14';
                      return (
                        <tr
                          key={row.key}
                          className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-indigo-50/40 ${
                            isChildDivider ? 'border-b-2 border-b-slate-300' : ''
                          }`}
                        >
                          <td className="px-4 py-2 border-b border-r border-slate-200 font-medium text-slate-800">
                            {row.label}
                            {row.isChild && (
                              <span className="ml-1.5 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 no-print">
                                Child
                              </span>
                            )}
                          </td>
                          <td className={`px-3 py-2 border-b border-r border-slate-200 text-center ${row.male > 0 ? 'text-blue-800 font-medium' : 'text-slate-300'}`}>
                            {row.male.toLocaleString()}
                          </td>
                          <td className={`px-3 py-2 border-b border-r border-slate-200 text-center ${row.female > 0 ? 'text-rose-800 font-medium' : 'text-slate-300'}`}>
                            {row.female.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-r border-slate-200 text-center font-bold bg-slate-100/70 text-slate-900">
                            {row.total.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 border-b border-slate-200 text-center text-slate-500">
                            {pct(row.total, data.totals.total)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-amber-50/80 font-semibold text-slate-800">
                      <td className="px-4 py-2 border-t border-r border-slate-200">
                        Subtotal — Children (0–14 yrs)
                      </td>
                      <td className="px-3 py-2 border-t border-r border-slate-200 text-center text-blue-800">
                        {data.totals.childrenM.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 border-t border-r border-slate-200 text-center text-rose-800">
                        {data.totals.childrenF.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 border-t border-r border-slate-200 text-center font-bold text-slate-900">
                        {childrenTotal.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 border-t border-slate-200 text-center text-slate-600">
                        {pct(childrenTotal, data.totals.total)}
                      </td>
                    </tr>
                    <tr className="bg-indigo-50/80 font-semibold text-slate-800">
                      <td className="px-4 py-2 border-t border-r border-slate-200">
                        Subtotal — Adults (15+ yrs)
                      </td>
                      <td className="px-3 py-2 border-t border-r border-slate-200 text-center text-blue-800">
                        {data.totals.adultsM.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 border-t border-r border-slate-200 text-center text-rose-800">
                        {data.totals.adultsF.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 border-t border-r border-slate-200 text-center font-bold text-slate-900">
                        {adultsTotal.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 border-t border-slate-200 text-center text-slate-600">
                        {pct(adultsTotal, data.totals.total)}
                      </td>
                    </tr>
                    <tr className="bg-slate-800 text-white font-bold">
                      <td className="px-4 py-2.5 border-r border-slate-700">TOTAL ADMISSIONS</td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-sky-200">
                        {data.totals.male.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-rose-200">
                        {data.totals.female.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center bg-indigo-700">
                        {data.totals.total.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {data.totals.total > 0 ? '100.0%' : '0.0%'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Table 2: Admissions Under Specialty (Male / Female / Total) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden flex flex-col print-normal-table print-break-avoid">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">
                    2. Admissions Under Specialty (Male / Female / Total)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Grouped by HIS <em>Admitted Under</em> specialty · {data.periodLabel}
                  </p>
                </div>
                <label className="no-print inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={hideZeroSpecialties}
                    onChange={(e) => setHideZeroSpecialties(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Hide zero ({hiddenSpecCount})
                </label>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="text-left px-4 py-2.5 border-b border-r border-slate-200 font-semibold">
                        Specialty (Admitted Under)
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
                    {visibleSpecialties.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                          No inpatient admissions recorded for {data.periodLabel}.
                        </td>
                      </tr>
                    ) : (
                      visibleSpecialties.map((spec, idx) => (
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
                            {pct(spec.total, data.totals.total)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-800 text-white font-bold">
                      <td className="px-4 py-2.5 border-r border-slate-700">TOTAL ADMISSIONS</td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-sky-200">
                        {data.totals.male.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center text-rose-200">
                        {data.totals.female.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 border-r border-slate-700 text-center bg-indigo-700">
                        {data.totals.total.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {data.totals.total > 0 ? '100.0%' : '0.0%'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>

          {/* Visual Charts */}
          {data.totals.total > 0 && (
            <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <h3 className="text-sm font-semibold text-slate-800 mb-1">
                  Admissions by Age Group (Male vs Female)
                </h3>
                <p className="text-xs text-slate-500 mb-3">{data.periodLabel}</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ageChartData} margin={{ top: 5, right: 12, left: -10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Male" stackId="sex" fill="#2563eb" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="Female" stackId="sex" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                <h3 className="text-sm font-semibold text-slate-800 mb-1">
                  Admissions Under Specialty (Male vs Female)
                </h3>
                <p className="text-xs text-slate-500 mb-3">{data.periodLabel}</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={specialtyChartData} margin={{ top: 5, right: 12, left: -10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.fullName || _label
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="Male" stackId="sex" fill="#2563eb" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="Female" stackId="sex" fill="#e11d48" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* Trend chart for Monthly / Yearly / Custom Range */}
          {data.trendSeries && data.trendSeries.length > 0 && (
            <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-800 mb-1">
                Admission Trend — {data.periodLabel}
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                {data.mode === 'yearly'
                  ? 'Monthly inpatient admissions split by sex'
                  : 'Period-by-period inpatient admissions split by sex'}
              </p>
              <div className="h-60">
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
                    <Bar dataKey="male" name="Male" stackId="t" fill="#2563eb" />
                    <Bar dataKey="female" name="Female" stackId="t" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Table 3: Specialty x Age Group Cross-Tabulation Matrix */}
          <DepartmentAgeMatrix
            title={`3. Specialty × Age Group Matrix — ${data.periodLabel}`}
            ageBands={data.ageBands}
            departments={data.specialties}
            totals={data.totals}
            defaultHideZeroDepts={true}
            entitySingular="specialty"
            entityPlural="specialties"
            totalLabel="Total Admissions"
          />

          {/* Collapsible Secondary Breakdowns: Wards, Outcomes, Admitting Doctors */}
          <div
            className={`bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-normal-table ${
              showSecondary ? '' : 'no-print'
            }`}
          >
            <button
              type="button"
              onClick={() => setShowSecondary((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between bg-slate-50/70 hover:bg-slate-100/70 text-left"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-800">
                  Additional Inpatient Breakdowns (Ward · Outcome · Admitting Doctor)
                </h3>
                <p className="text-xs text-slate-500">
                  {data.wards.length} ward{data.wards.length === 1 ? '' : 's'} · {data.outcomes.length} status outcome{data.outcomes.length === 1 ? '' : 's'} · {data.doctors.length} admitting doctor row{data.doctors.length === 1 ? '' : 's'}
                </p>
              </div>
              <span className="no-print inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                {showSecondary ? (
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

            {showSecondary && (
              <div className="p-4 border-t border-slate-200 space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Wards */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      By Initial Admitting Ward
                    </div>
                    <table className="w-full text-xs tabular-nums">
                      <thead className="bg-slate-50/50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">Ward</th>
                          <th className="text-center px-2 py-2 font-semibold text-blue-700 w-16">M</th>
                          <th className="text-center px-2 py-2 font-semibold text-rose-700 w-16">F</th>
                          <th className="text-center px-2 py-2 font-bold text-slate-900 w-20">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.wards.map((w) => (
                          <tr key={w.name} className="hover:bg-slate-50">
                            <td className="px-3 py-1.5 font-medium text-slate-800">{w.name}</td>
                            <td className="px-2 py-1.5 text-center text-blue-800">{w.male.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-center text-rose-800">{w.female.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-center font-bold text-slate-900">{w.total.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Outcomes */}
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      By Admission Status / Outcome
                    </div>
                    <table className="w-full text-xs tabular-nums">
                      <thead className="bg-slate-50/50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">Status</th>
                          <th className="text-center px-2 py-2 font-semibold text-blue-700 w-16">M</th>
                          <th className="text-center px-2 py-2 font-semibold text-rose-700 w-16">F</th>
                          <th className="text-center px-2 py-2 font-bold text-slate-900 w-20">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.outcomes.map((o) => (
                          <tr key={`${o.statusId}_${o.name}`} className="hover:bg-slate-50">
                            <td className="px-3 py-1.5 font-medium text-slate-800">{o.name}</td>
                            <td className="px-2 py-1.5 text-center text-blue-800">{o.male.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-center text-rose-800">{o.female.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-center font-bold text-slate-900">{o.total.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Admitting Doctors */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    By Admitting Doctor & Specialty
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs tabular-nums">
                      <thead className="bg-slate-50/50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">Doctor</th>
                          <th className="text-left px-3 py-2 font-semibold">Designation</th>
                          <th className="text-left px-3 py-2 font-semibold">Admitted Under</th>
                          <th className="text-center px-2 py-2 font-semibold text-blue-700 w-16">M</th>
                          <th className="text-center px-2 py-2 font-semibold text-rose-700 w-16">F</th>
                          <th className="text-center px-2 py-2 font-bold text-slate-900 w-20">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.doctors.map((d) => (
                          <tr key={`${d.docId}_${d.specialtyKey}`} className="hover:bg-slate-50">
                            <td className="px-3 py-1.5 font-medium text-slate-800">{d.name}</td>
                            <td className="px-3 py-1.5 text-slate-500">{d.designation || '—'}</td>
                            <td className="px-3 py-1.5">
                              <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-800">
                                {d.specialtyName}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 text-center text-blue-800">{d.male.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-center text-rose-800">{d.female.toLocaleString()}</td>
                            <td className="px-2 py-1.5 text-center font-bold text-slate-900">{d.total.toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
