import { useState } from 'react';
import type { AgeBandMeta, AgeMatrix, DepartmentSummary } from '../types';

interface DepartmentAgeMatrixProps {
  title: string;
  ageBands: AgeBandMeta[];
  departments: DepartmentSummary[];
  totals: AgeMatrix;
  defaultHideZeroDepts?: boolean;
  entitySingular?: string;
  entityPlural?: string;
  totalLabel?: string;
}

export function DepartmentAgeMatrix({
  title,
  ageBands,
  departments,
  totals,
  defaultHideZeroDepts = false,
  entitySingular = 'department',
  entityPlural = 'departments',
  totalLabel = 'Total Patients'
}: DepartmentAgeMatrixProps) {
  const [hideZero, setHideZero] = useState(defaultHideZeroDepts);

  const visibleDepts = hideZero
    ? departments.filter((d) => d.total > 0)
    : departments;

  const hiddenCount = departments.length - visibleDepts.length;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden print-table-wrap print-wide-table">
      <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
        <div>
          <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
          <p className="text-xs text-slate-500">
            Showing {visibleDepts.length} {visibleDepts.length === 1 ? entitySingular : entityPlural} · 10 age bands split by Male (M) / Female (F)
          </p>
        </div>
        <label className="no-print inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={hideZero}
            onChange={(e) => setHideZero(e.target.checked)}
            className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
          />
          Hide zero-count {entityPlural} {hiddenCount > 0 ? `(${hiddenCount} hidden)` : ''}
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs tabular-nums">
          <thead>
            <tr className="bg-slate-100 text-slate-700">
              <th
                rowSpan={2}
                className="sticky left-0 z-10 bg-slate-100 text-left px-3 py-2 border-b border-r border-slate-300 font-semibold min-w-[140px]"
              >
                Age Group
              </th>
              {visibleDepts.map((dept) => (
                <th
                  key={dept.key}
                  colSpan={2}
                  title={dept.name}
                  className="px-2 py-2 border-b border-r border-slate-300 text-center font-semibold leading-tight min-w-[76px]"
                >
                  <span
                    className="inline-block w-2 h-2 rounded-full mr-1 align-middle"
                    style={{ backgroundColor: dept.badgeColor }}
                  />
                  {dept.shortName}
                </th>
              ))}
              <th
                colSpan={3}
                className="px-2 py-2 border-b border-slate-300 text-center font-bold bg-slate-200 text-slate-900 min-w-[110px]"
              >
                {totalLabel}
              </th>
            </tr>
            <tr className="bg-slate-50 text-slate-600 text-[11px]">
              {visibleDepts.map((dept) => (
                <FragmentMF key={dept.key} />
              ))}
              <th className="px-2 py-1 border-b border-r border-slate-300 bg-slate-200/80 font-semibold text-blue-800">M</th>
              <th className="px-2 py-1 border-b border-r border-slate-300 bg-slate-200/80 font-semibold text-rose-800">F</th>
              <th className="px-2 py-1 border-b border-slate-300 bg-slate-200 font-bold text-slate-900">Sum</th>
            </tr>
          </thead>
          <tbody>
            {ageBands.map((band, idx) => {
              const rowTot = totals.bands[band.key] || { M: 0, F: 0, total: 0 };
              const isChildDivider = band.key === '10_14';
              return (
                <tr
                  key={band.key}
                  className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} hover:bg-teal-50/40 ${
                    isChildDivider ? 'border-b-2 border-b-slate-300' : ''
                  }`}
                >
                  <td className="sticky left-0 z-10 bg-inherit px-3 py-1.5 border-b border-r border-slate-200 font-medium text-slate-700 whitespace-nowrap">
                    {band.label}
                    {band.isChild && (
                      <span className="ml-1.5 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1 no-print">
                        Child
                      </span>
                    )}
                  </td>
                  {visibleDepts.map((dept) => {
                    const c = dept.bands[band.key] || { M: 0, F: 0, total: 0 };
                    return (
                      <FragmentMFCells key={dept.key} m={c.M} f={c.F} />
                    );
                  })}
                  <td className="px-2 py-1.5 border-b border-r border-slate-200 text-center font-semibold bg-slate-100/70 text-blue-800">
                    {rowTot.M.toLocaleString()}
                  </td>
                  <td className="px-2 py-1.5 border-b border-r border-slate-200 text-center font-semibold bg-slate-100/70 text-rose-800">
                    {rowTot.F.toLocaleString()}
                  </td>
                  <td className="px-2 py-1.5 border-b border-slate-200 text-center font-bold bg-slate-200/60 text-slate-900">
                    {rowTot.total.toLocaleString()}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-200/80 font-semibold text-slate-800">
              <td className="sticky left-0 z-10 bg-slate-200 px-3 py-2 border-t border-r border-slate-300">
                Sex Subtotals (M / F)
              </td>
              {visibleDepts.map((dept) => (
                <FragmentMFCells key={dept.key} m={dept.male} f={dept.female} bold />
              ))}
              <td className="px-2 py-2 border-t border-r border-slate-300 text-center text-blue-900 font-bold">
                {totals.male.toLocaleString()}
              </td>
              <td className="px-2 py-2 border-t border-r border-slate-300 text-center text-rose-900 font-bold">
                {totals.female.toLocaleString()}
              </td>
              <td className="px-2 py-2 border-t border-slate-300 text-center text-slate-900 font-bold">
                {totals.total.toLocaleString()}
              </td>
            </tr>
            <tr className="bg-slate-800 text-white font-bold">
              <td className="sticky left-0 z-10 bg-slate-800 px-3 py-2 border-r border-slate-700">
                {totalLabel.toUpperCase()}
              </td>
              {visibleDepts.map((dept) => (
                <td
                  key={dept.key}
                  colSpan={2}
                  className="px-2 py-2 text-center border-r border-slate-700"
                >
                  {dept.total.toLocaleString()}
                </td>
              ))}
              <td colSpan={3} className="px-2 py-2 text-center bg-teal-700 text-white">
                {totals.total.toLocaleString()}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function FragmentMF() {
  return (
    <>
      <th className="px-1.5 py-1 border-b border-r border-slate-200 font-medium text-blue-700">M</th>
      <th className="px-1.5 py-1 border-b border-r border-slate-300 font-medium text-rose-700">F</th>
    </>
  );
}

function FragmentMFCells({ m, f, bold = false }: { m: number; f: number; bold?: boolean }) {
  return (
    <>
      <td
        className={`px-1.5 py-1.5 border-b border-r border-slate-200 text-center ${
          bold ? 'font-semibold text-blue-900' : m > 0 ? 'text-slate-800' : 'text-slate-300'
        }`}
      >
        {m > 0 || bold ? m.toLocaleString() : '0'}
      </td>
      <td
        className={`px-1.5 py-1.5 border-b border-r border-slate-300 text-center ${
          bold ? 'font-semibold text-rose-900' : f > 0 ? 'text-slate-800' : 'text-slate-300'
        }`}
      >
        {f > 0 || bold ? f.toLocaleString() : '0'}
      </td>
    </>
  );
}
