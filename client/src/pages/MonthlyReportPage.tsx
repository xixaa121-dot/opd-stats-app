import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { ChevronDown, ChevronRight, Download, Printer, RefreshCw } from 'lucide-react';
import { getMonthlyExportUrl, getMonthlyReport } from '../api';
import type { MonthlyReportResponse } from '../types';
import { KpiCards } from '../components/KpiCards';
import { DepartmentAgeMatrix } from '../components/DepartmentAgeMatrix';
import { DoctorBreakdownTable } from '../components/DoctorBreakdownTable';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

interface MonthlyReportPageProps {
  availableYears: number[];
  defaultYear: number;
  defaultMonth: number;
}

export function MonthlyReportPage({ availableYears, defaultYear, defaultMonth }: MonthlyReportPageProps) {
  const [year, setYear] = useState(defaultYear);
  const [month, setMonth] = useState(defaultMonth);
  const [viewMode, setViewMode] = useState<'summary' | 'dailyGrid'>('summary');
  const [expandedDepts, setExpandedDepts] = useState<Record<string, boolean>>({});
  const [data, setData] = useState<MonthlyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (y: number, m: number, refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getMonthlyReport(y, m, refresh);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load monthly report');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(year, month, false);
  }, [year, month, load]);

  const toggleDept = (key: string) => {
    setExpandedDepts((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const monthLabel = `${MONTHS[month - 1]} ${year}`;

  return (
    <div className="space-y-4">
      <div className="hidden print-only mb-3 border-b border-slate-400 pb-2">
        <div className="flex items-center gap-3">
          <img src="/hospital-logo.jpg" alt="Tha Atoll Hospital Logo" className="w-12 h-12 object-contain" />
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-700">Tha Atoll Hospital</div>
            <h1 className="text-lg font-bold">OPD Monthly Patient Statistics Report — {monthLabel}</h1>
            <p className="text-xs text-slate-600">Source: HIS_V3_9 (Live Consultation Database)</p>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            {(availableYears.length > 0 ? availableYears : [defaultYear]).map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="px-3 py-2 text-sm font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            {MONTHS.map((label, idx) => (
              <option key={label} value={idx + 1}>{label}</option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden ml-1">
            <button
              type="button"
              onClick={() => setViewMode('summary')}
              className={`px-3 py-2 text-xs font-medium ${
                viewMode === 'summary' ? 'bg-teal-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Monthly Summary Matrix
            </button>
            <button
              type="button"
              onClick={() => setViewMode('dailyGrid')}
              className={`px-3 py-2 text-xs font-medium border-l border-slate-300 ${
                viewMode === 'dailyGrid' ? 'bg-teal-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Day-by-Day Grid (1–{data?.daysInMonth ?? 31})
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => load(year, month, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={getMonthlyExportUrl(year, month)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Download className="w-3.5 h-3.5" />
            Export Month .xlsx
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

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">{error}</div>
      )}

      {loading && !data ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          Querying HIS_V3_9 for {monthLabel}...
        </div>
      ) : data ? (
        <>
          <KpiCards
            totals={data.totals}
            subtitle={`${data.populatedDays} of ${data.daysInMonth} days active · Avg ${
              data.populatedDays ? Math.round(data.totals.total / data.populatedDays) : 0
            }/active day`}
          />

          {/* Daily Trend Chart */}
          <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-800">Daily Patient Volume — {monthLabel}</h3>
              <span className="text-xs text-slate-500">Stacked by Male / Female</span>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    labelFormatter={(d) => {
                      const item = data.dailySeries[Number(d) - 1];
                      return item ? `${item.date} (${item.weekday})` : `Day ${d}`;
                    }}
                  />
                  <Bar dataKey="male" name="Male" stackId="a" fill="#2563eb" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="female" name="Female" stackId="a" fill="#e11d48" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {viewMode === 'summary' ? (
            <DepartmentAgeMatrix
              title={`Monthly Report — ${monthLabel}`}
              ageBands={data.ageBands}
              departments={data.departments}
              totals={data.totals}
            />
          ) : (
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-table-wrap print-wide-table">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
                <h3 className="text-sm font-semibold text-slate-800">
                  Day-by-Day Department Grid — {monthLabel}
                </h3>
                <p className="text-xs text-slate-500">
                  Click any department row to expand all 10 age bands (M/F) across Days 1–{data.daysInMonth}
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700">
                      <th className="sticky left-0 z-10 bg-slate-100 text-left px-3 py-2 border-b border-r border-slate-300 min-w-[210px]">
                        Department / Age Band
                      </th>
                      {data.dailySeries.map((d) => (
                        <th
                          key={d.day}
                          title={`${d.date} (${d.weekday})`}
                          className={`px-1.5 py-2 border-b border-r border-slate-200 text-center min-w-[30px] ${
                            d.isFriday ? 'bg-amber-50 text-amber-800' : ''
                          }`}
                        >
                          <div>{d.day}</div>
                          <div className="text-[9px] font-normal opacity-75">{d.weekday.slice(0, 2)}</div>
                        </th>
                      ))}
                      <th className="px-3 py-2 border-b border-slate-300 bg-slate-200 text-slate-900 font-bold text-right">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Top Totals */}
                    <tr className="bg-teal-50/80 font-bold text-slate-900">
                      <td className="sticky left-0 z-10 bg-teal-50 px-3 py-2 border-b border-r border-slate-300">
                        TOTAL PATIENTS
                      </td>
                      {data.dailySeries.map((d) => (
                        <td key={d.day} className="px-1.5 py-2 border-b border-r border-slate-200 text-center">
                          {d.total}
                        </td>
                      ))}
                      <td className="px-3 py-2 border-b border-slate-300 bg-teal-100 text-right">
                        {data.totals.total.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="bg-blue-50/40 text-blue-900">
                      <td className="sticky left-0 z-10 bg-blue-50/90 px-3 py-1.5 border-b border-r border-slate-300 font-medium">
                        Total Males
                      </td>
                      {data.dailySeries.map((d) => (
                        <td key={d.day} className="px-1.5 py-1.5 border-b border-r border-slate-200 text-center">
                          {d.male}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 border-b border-slate-300 bg-blue-50 text-right font-semibold">
                        {data.totals.male.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="bg-rose-50/40 text-rose-900">
                      <td className="sticky left-0 z-10 bg-rose-50/90 px-3 py-1.5 border-b-2 border-r border-slate-300 font-medium">
                        Total Females
                      </td>
                      {data.dailySeries.map((d) => (
                        <td key={d.day} className="px-1.5 py-1.5 border-b-2 border-r border-slate-200 text-center">
                          {d.female}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 border-b-2 border-slate-300 bg-rose-50 text-right font-semibold">
                        {data.totals.female.toLocaleString()}
                      </td>
                    </tr>

                    {data.departmentDaily.map((dept) => {
                      const isOpen = Boolean(expandedDepts[dept.key]);
                      return (
                        <DeptDailyRows
                          key={dept.key}
                          dept={dept}
                          ageBands={data.ageBands}
                          isOpen={isOpen}
                          onToggle={() => toggleDept(dept.key)}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <DoctorBreakdownTable doctors={data.doctors} />
        </>
      ) : null}
    </div>
  );
}

function DeptDailyRows({
  dept,
  ageBands,
  isOpen,
  onToggle
}: {
  dept: MonthlyReportResponse['departmentDaily'][number];
  ageBands: MonthlyReportResponse['ageBands'];
  isOpen: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className="cursor-pointer bg-white hover:bg-slate-50 font-semibold text-slate-800"
      >
        <td className="sticky left-0 z-10 bg-inherit px-3 py-2 border-b border-r border-slate-300 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5">
            {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-slate-500" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-500" />}
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: dept.badgeColor }} />
            {dept.name}
          </span>
        </td>
        {dept.dailyTotals.map((val, idx) => (
          <td
            key={idx}
            className={`px-1.5 py-2 border-b border-r border-slate-200 text-center ${
              val > 0 ? 'text-slate-900' : 'text-slate-300 font-normal'
            }`}
          >
            {val || '·'}
          </td>
        ))}
        <td className="px-3 py-2 border-b border-slate-300 bg-slate-100 text-right font-bold text-slate-900">
          {dept.total.toLocaleString()}
        </td>
      </tr>

      {isOpen &&
        ageBands.map((band) => {
          const mArr = dept.bandDays[band.key]?.M || [];
          const fArr = dept.bandDays[band.key]?.F || [];
          const mSum = mArr.reduce((a, b) => a + b, 0);
          const fSum = fArr.reduce((a, b) => a + b, 0);
          return (
            <BandSubRows
              key={`${dept.key}_${band.key}`}
              label={band.label}
              mArr={mArr}
              fArr={fArr}
              mSum={mSum}
              fSum={fSum}
            />
          );
        })}
    </>
  );
}

function BandSubRows({
  label,
  mArr,
  fArr,
  mSum,
  fSum
}: {
  label: string;
  mArr: number[];
  fArr: number[];
  mSum: number;
  fSum: number;
}) {
  return (
    <>
      <tr className="bg-slate-50/70 text-[11px] text-slate-600">
        <td className="sticky left-0 z-10 bg-slate-50 pl-9 pr-3 py-1 border-b border-r border-slate-200">
          {label} <span className="text-blue-700 font-semibold ml-1">M</span>
        </td>
        {mArr.map((v, i) => (
          <td key={i} className={`px-1 py-1 border-b border-r border-slate-100 text-center ${v ? 'text-blue-800 font-medium' : 'text-slate-300'}`}>
            {v || ''}
          </td>
        ))}
        <td className="px-3 py-1 border-b border-slate-200 bg-slate-100/70 text-right font-semibold text-blue-800">
          {mSum}
        </td>
      </tr>
      <tr className="bg-white text-[11px] text-slate-600">
        <td className="sticky left-0 z-10 bg-white pl-9 pr-3 py-1 border-b border-r border-slate-200">
          {label} <span className="text-rose-700 font-semibold ml-1">F</span>
        </td>
        {fArr.map((v, i) => (
          <td key={i} className={`px-1 py-1 border-b border-r border-slate-100 text-center ${v ? 'text-rose-800 font-medium' : 'text-slate-300'}`}>
            {v || ''}
          </td>
        ))}
        <td className="px-3 py-1 border-b border-slate-200 bg-slate-100/70 text-right font-semibold text-rose-800">
          {fSum}
        </td>
      </tr>
    </>
  );
}
