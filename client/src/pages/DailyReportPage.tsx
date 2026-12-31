import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Calendar, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Printer, RefreshCw } from 'lucide-react';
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
  const [showMissingCases, setShowMissingCases] = useState(true);
  const [showUnconsultedCases, setShowUnconsultedCases] = useState(true);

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
        <div className="flex items-center gap-3">
          <img src="/hospital-logo.jpg" alt="Tha Atoll Hospital Logo" className="w-12 h-12 object-contain" />
          <div>
            <div className="text-sm font-bold uppercase tracking-wide text-slate-700">Tha Atoll Hospital</div>
            <h1 className="text-lg font-bold">OPD Daily Patient Statistics Report</h1>
            <p className="text-xs text-slate-600">
              Date: {formatReadableDate(date)} ({date}) · Source: HIS_V3_9
            </p>
          </div>
        </div>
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

          {data.missingCaseEntries && data.missingCaseEntries.length > 0 && (
            <div className="no-print bg-amber-50 border border-amber-300 rounded-xl overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setShowMissingCases((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-amber-100/60 transition-colors"
              >
                <div className="flex items-center gap-2.5 text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold">
                    Case Entry Pending: {data.missingCaseEntries.length} consulted patient
                    {data.missingCaseEntries.length === 1 ? '' : 's'} marked{' '}
                    <span className="underline">Consulted</span> without a saved Case Entry in HIS on {date}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 shrink-0 ml-2">
                  {showMissingCases ? (
                    <>
                      Hide details <ChevronUp className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      Show details <ChevronDown className="w-4 h-4" />
                    </>
                  )}
                </span>
              </button>

              {showMissingCases && (
                <div className="border-t border-amber-200 bg-white overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="bg-amber-50/70 text-amber-950 border-b border-amber-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Token</th>
                        <th className="text-left px-3 py-2 font-semibold">Hosp No</th>
                        <th className="text-left px-3 py-2 font-semibold">Patient Name</th>
                        <th className="text-center px-3 py-2 font-semibold">Sex / Age</th>
                        <th className="text-left px-3 py-2 font-semibold">Doctor</th>
                        <th className="text-left px-3 py-2 font-semibold">Department</th>
                        <th className="text-left px-3 py-2 font-semibold">Bill No</th>
                        <th className="text-left px-3 py-2 font-semibold">Consulted By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {data.missingCaseEntries.map((item) => (
                        <tr key={`${item.hospNo}_${item.docId}`} className="hover:bg-amber-50/40">
                          <td className="px-3 py-2 font-mono text-slate-700">#{item.tokenNo}</td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">{item.hospNo}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">{item.patientName || '—'}</td>
                          <td className="px-3 py-2 text-center text-slate-700">
                            {item.sex} / {item.ageYears}y
                          </td>
                          <td className="px-3 py-2 text-slate-800">{item.doctorName}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 text-amber-900">
                              {item.departmentName}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-mono text-slate-600">
                            {item.billId > 0 ? item.billId : '—'}
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {item.consultedBy || '—'}
                            {item.consultedAt ? (
                              <span className="text-slate-400 ml-1">
                                ({String(item.consultedAt).slice(11, 16)})
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {data.unconsultedCaseEntries && data.unconsultedCaseEntries.length > 0 && (
            <div className="no-print bg-sky-50 border border-sky-300 rounded-xl overflow-hidden shadow-xs">
              <button
                type="button"
                onClick={() => setShowUnconsultedCases((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-sky-100/60 transition-colors"
              >
                <div className="flex items-center gap-2.5 text-sky-950">
                  <AlertCircle className="w-4 h-4 text-sky-600 shrink-0" />
                  <span className="text-xs sm:text-sm font-semibold">
                    Queue Status Not Consulted: {data.unconsultedCaseEntries.length} patient
                    {data.unconsultedCaseEntries.length === 1 ? '' : 's'} with a saved Case Entry on {date}{' '}
                    <span className="font-normal text-sky-800">(included in count)</span> whose queue status is not marked{' '}
                    <span className="underline">Consulted</span>
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-800 shrink-0 ml-2">
                  {showUnconsultedCases ? (
                    <>
                      Hide details <ChevronUp className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      Show details <ChevronDown className="w-4 h-4" />
                    </>
                  )}
                </span>
              </button>

              {showUnconsultedCases && (
                <div className="border-t border-sky-200 bg-white overflow-x-auto">
                  <table className="w-full text-xs tabular-nums">
                    <thead className="bg-sky-50/70 text-sky-950 border-b border-sky-200">
                      <tr>
                        <th className="text-left px-3 py-2 font-semibold">Case ID</th>
                        <th className="text-left px-3 py-2 font-semibold">Token</th>
                        <th className="text-left px-3 py-2 font-semibold">Hosp No</th>
                        <th className="text-left px-3 py-2 font-semibold">Patient Name</th>
                        <th className="text-center px-3 py-2 font-semibold">Sex / Age</th>
                        <th className="text-left px-3 py-2 font-semibold">Doctor</th>
                        <th className="text-left px-3 py-2 font-semibold">Department</th>
                        <th className="text-left px-3 py-2 font-semibold">Queue Status</th>
                        <th className="text-left px-3 py-2 font-semibold">Case Entered By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sky-100">
                      {data.unconsultedCaseEntries.map((item) => (
                        <tr key={`${item.hospNo}_${item.docId}`} className="hover:bg-sky-50/40">
                          <td className="px-3 py-2 font-mono text-slate-700">{item.caseId}</td>
                          <td className="px-3 py-2 font-mono text-slate-700">
                            {item.tokenNo > 0 ? `#${item.tokenNo}` : '—'}
                          </td>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-900">{item.hospNo}</td>
                          <td className="px-3 py-2 font-medium text-slate-800">{item.patientName || '—'}</td>
                          <td className="px-3 py-2 text-center text-slate-700">
                            {item.sex} / {item.ageYears}y
                          </td>
                          <td className="px-3 py-2 text-slate-800">{item.doctorName}</td>
                          <td className="px-3 py-2">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-800">
                              {item.departmentName}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                item.queueStatusId === 3
                                  ? 'bg-rose-100 text-rose-800'
                                  : item.queueStatusId === 1
                                  ? 'bg-sky-100 text-sky-800'
                                  : item.queueStatusId === 0
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {item.queueStatusName}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            {item.createdBy || '—'}
                            {item.consultDate ? (
                              <span className="text-slate-400 ml-1">
                                ({String(item.consultDate).slice(11, 16)})
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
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
