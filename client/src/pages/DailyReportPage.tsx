import { useCallback, useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Printer, RefreshCw } from 'lucide-react';
import { getDailyReport } from '../api';
import type { DailyReportResponse } from '../types';
import { KpiCards } from '../components/KpiCards';
import { DepartmentAgeMatrix } from '../components/DepartmentAgeMatrix';
import { DoctorBreakdownTable } from '../components/DoctorBreakdownTable';

function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
}

interface DailyReportPageProps {
  defaultDate: string;
}

export function DailyReportPage({ defaultDate }: DailyReportPageProps) {
  const [date, setDate] = useState(defaultDate);
  const [data, setData] = useState<DailyReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (targetDate: string, refresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await getDailyReport(targetDate, refresh);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load daily report');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(date, false);
  }, [date, load]);

  return (
    <div className="space-y-4">
      {/* Print header */}
      <div className="hidden print-only mb-3 border-b border-slate-400 pb-2">
        <h1 className="text-lg font-bold">OPD Daily Patient Statistics Report</h1>
        <p className="text-xs text-slate-600">
          Date: {formatReadableDate(date)} ({date}) · Source: HIS_V3_9
        </p>
      </div>

      {/* Controls */}
      <div className="no-print bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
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
              <Calendar className="w-4 h-4 text-teal-600" />
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="text-sm font-medium text-slate-800 outline-none py-1.5"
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

          <span className="text-sm font-medium text-slate-600 ml-1">
            {formatReadableDate(date)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => load(date, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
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
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500 text-sm">
          Querying HIS_V3_9 for {date}...
        </div>
      ) : data ? (
        <>
          {data.unmappedCount > 0 && (
            <div className="no-print bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3 text-xs">
              <strong>Warning:</strong> {data.unmappedCount} consultation(s) matched <em>Other / Unmapped</em>. Visit <strong>Mapping Settings</strong> to assign the doctor/designation.
            </div>
          )}

          <KpiCards
            totals={data.totals}
            subtitle={`${data.doctors.length} active clinician breakdown row(s)`}
          />

          <DepartmentAgeMatrix
            title={`Daily Report — ${formatReadableDate(date)}`}
            ageBands={data.ageBands}
            departments={data.departments}
            totals={data.totals}
            defaultHideZeroDepts={false}
          />

          <DoctorBreakdownTable doctors={data.doctors} defaultExpanded={true} />
        </>
      ) : null}
    </div>
  );
}
