import { useState } from 'react';
import { ChevronDown, ChevronRight, Stethoscope } from 'lucide-react';
import type { DoctorBreakdown } from '../types';

interface DoctorBreakdownTableProps {
  doctors: DoctorBreakdown[];
  defaultExpanded?: boolean;
}

export function DoctorBreakdownTable({ doctors, defaultExpanded = false }: DoctorBreakdownTableProps) {
  const [open, setOpen] = useState(defaultExpanded);

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-normal-table ${
        open ? '' : 'no-print'
      }`}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between bg-slate-50/70 hover:bg-slate-100/70 transition-colors text-left"
      >
        <div className="flex items-center gap-2">
          <span className="no-print">
            {open ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
          </span>
          <Stethoscope className="w-4 h-4 text-teal-600" />
          <span className="text-sm font-semibold text-slate-800">
            Consultations by Doctor ({doctors.length} clinician rows)
          </span>
        </div>
        <span className="no-print text-xs text-slate-500">{open ? 'Click to collapse' : 'Click to expand'}</span>
      </button>

      {open && (
        <div className="overflow-x-auto border-t border-slate-200">
          <table className="w-full text-xs tabular-nums">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-2 font-semibold">Doctor / Clinic</th>
                <th className="text-left px-4 py-2 font-semibold">HIS Designation (MPDesig)</th>
                <th className="text-left px-4 py-2 font-semibold">Mapped Department</th>
                <th className="text-right px-4 py-2 font-semibold text-blue-700">Male</th>
                <th className="text-right px-4 py-2 font-semibold text-rose-700">Female</th>
                <th className="text-right px-4 py-2 font-bold text-slate-900">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {doctors.map((d) => (
                <tr key={`${d.docId}_${d.departmentKey}`} className="hover:bg-slate-50">
                  <td className="px-4 py-2 font-medium text-slate-800">{d.name}</td>
                  <td className="px-4 py-2 text-slate-500">{d.designation || '—'}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium ${
                        d.departmentKey === 'unmapped'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {d.departmentName}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right text-blue-700">{d.male.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right text-rose-700">{d.female.toLocaleString()}</td>
                  <td className="px-4 py-2 text-right font-bold text-slate-900">{d.total.toLocaleString()}</td>
                </tr>
              ))}
              {doctors.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No consultations recorded in this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
