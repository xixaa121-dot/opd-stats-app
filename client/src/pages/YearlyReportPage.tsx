import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Download, Printer, RefreshCw } from 'lucide-react';
import { getYearlyExportUrl, getYearlyReport } from '../api';
import type { YearlyReportResponse } from '../types';
import { KpiCards } from '../components/KpiCards';
import { DepartmentAgeMatrix } from '../components/DepartmentAgeMatrix';
import { DoctorBreakdownTable } from '../components/DoctorBreakdownTable';

interface YearlyReportPageProps {
  availableYears: number[];
  defaultYear: number;
}

export function YearlyReportPage({ availableYears, defaultYear }: YearlyReportPageProps) {
  const [year, setYear] = useState(defaultYear);
  const [data, setData] = useState<YearlyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (y: number, refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getYearlyReport(y, refresh);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load yearly report');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(year, false);
  }, [year, load]);

  const topDeptsChart = data
    ? [...data.departments]
        .filter((d) => d.total > 0)
        .sort((a, b) => b.total - a.total)
        .slice(0, 12)
    : [];

  return (
    <div className="space-y-4">
      <div className="hidden print-only mb-3 border-b border-slate-400 pb-2">
        <div className="flex items-center gap-3">
          <img src="/hospital-logo.jpg" alt="Tha Atoll Hospital Logo" className="w-12 h-12 object-contain" />
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-700">Tha Atoll Hospital</div>
            <h1 className="text-lg font-bold">OPD Yearly Patient Statistics Report — {year}</h1>
            <p className="text-xs text-slate-600">Source: HIS_V3_9 (All Active Departments Included)</p>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Report Year</label>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 text-sm font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            {(availableYears.length > 0 ? availableYears : [defaultYear]).map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => load(year, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={getYearlyExportUrl(year)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full {year} Workbook (.xlsx)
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
          Querying HIS_V3_9 for full year {year}...
        </div>
      ) : data ? (
        <>
          <KpiCards
            totals={data.totals}
            subtitle={`${data.departments.filter((d) => d.total > 0).length} active departments in ${year}`}
          />

          {/* Charts */}
          <div className="no-print grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Monthly Patient Trend — {year}</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="male" name="Male" stackId="a" fill="#2563eb" />
                    <Bar dataKey="female" name="Female" stackId="a" fill="#e11d48" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-800 mb-2">Top Departments — {year}</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topDeptsChart}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 20, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="shortName" type="category" width={92} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Patients" radius={[0, 4, 4, 0]}>
                      {topDeptsChart.map((d) => (
                        <Cell key={d.key} fill={d.badgeColor || '#0d9488'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Month-by-Month Department Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-table-wrap print-normal-table">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-800">
                Month-by-Month Department Totals — {year}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs tabular-nums">
                <thead>
                  <tr className="bg-slate-100 text-slate-700">
                    <th className="sticky left-0 z-10 bg-slate-100 text-left px-3 py-2 border-b border-r border-slate-300 min-w-[200px]">
                      Department
                    </th>
                    {data.monthlySeries.map((ms) => (
                      <th key={ms.month} className="px-2 py-2 border-b border-r border-slate-200 text-right">
                        {ms.label}
                      </th>
                    ))}
                    <th className="px-3 py-2 border-b border-slate-300 bg-slate-200 text-right font-bold text-slate-900">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.departmentMonthly.map((dept, idx) => (
                    <tr key={dept.key} className={idx % 2 === 0 ? 'bg-white hover:bg-slate-50' : 'bg-slate-50/50 hover:bg-slate-50'}>
                      <td className="sticky left-0 z-10 bg-inherit px-3 py-1.5 border-b border-r border-slate-200 font-medium text-slate-800 whitespace-nowrap">
                        <span
                          className="inline-block w-2 h-2 rounded-full mr-2"
                          style={{ backgroundColor: dept.badgeColor }}
                        />
                        {dept.name}
                      </td>
                      {dept.monthlyTotals.map((val, mIdx) => (
                        <td
                          key={mIdx}
                          className={`px-2 py-1.5 border-b border-r border-slate-200 text-right ${
                            val > 0 ? 'text-slate-800' : 'text-slate-300'
                          }`}
                        >
                          {val.toLocaleString()}
                        </td>
                      ))}
                      <td className="px-3 py-1.5 border-b border-slate-200 bg-slate-100 text-right font-bold text-slate-900">
                        {dept.total.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-800 text-white font-bold">
                    <td className="sticky left-0 z-10 bg-slate-800 px-3 py-2 border-r border-slate-700">
                      GRAND TOTAL
                    </td>
                    {data.monthlySeries.map((ms) => (
                      <td key={ms.month} className="px-2 py-2 border-r border-slate-700 text-right">
                        {ms.total.toLocaleString()}
                      </td>
                    ))}
                    <td className="px-3 py-2 bg-teal-700 text-right">
                      {data.totals.total.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* Full Yearly Report Matrix (Departments x Age Bands M/F) */}
          <DepartmentAgeMatrix
            title={`Yearly Report Matrix — ${year} (All Active Departments)`}
            ageBands={data.ageBands}
            departments={data.departments}
            totals={data.totals}
          />

          <DoctorBreakdownTable doctors={data.doctors} />
        </>
      ) : null}
    </div>
  );
}
