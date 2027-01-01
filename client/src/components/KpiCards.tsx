import { Baby, User, UserCheck, Users } from 'lucide-react';
import type { AgeMatrix } from '../types';

interface KpiCardsProps {
  totals: AgeMatrix;
  subtitle?: string;
  totalLabel?: string;
}

function pct(part: number, total: number): string {
  if (!total) return '0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

export function KpiCards({ totals, subtitle, totalLabel = 'Total Patients' }: KpiCardsProps) {
  const childrenTotal = totals.childrenM + totals.childrenF;
  const adultsTotal = totals.adultsM + totals.adultsF;

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 print-kpi-grid-5 print-break-avoid">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
          <span>{totalLabel}</span>
          <Users className="w-4 h-4 text-teal-600" />
        </div>
        <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
          {totals.total.toLocaleString()}
        </div>
        {subtitle && <div className="mt-1 text-xs text-slate-500">{subtitle}</div>}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
          <span>Males</span>
          <User className="w-4 h-4 text-blue-600" />
        </div>
        <div className="mt-2 text-2xl font-bold text-blue-700 tabular-nums">
          {totals.male.toLocaleString()}
        </div>
        <div className="mt-1 text-xs text-slate-500 tabular-nums">
          {pct(totals.male, totals.total)} of total
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
          <span>Females</span>
          <User className="w-4 h-4 text-rose-600" />
        </div>
        <div className="mt-2 text-2xl font-bold text-rose-700 tabular-nums">
          {totals.female.toLocaleString()}
        </div>
        <div className="mt-1 text-xs text-slate-500 tabular-nums">
          {pct(totals.female, totals.total)} of total
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
          <span>Children (0–14)</span>
          <Baby className="w-4 h-4 text-amber-600" />
        </div>
        <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
          {childrenTotal.toLocaleString()}
        </div>
        <div className="mt-1 text-xs text-slate-500 tabular-nums">
          M: {totals.childrenM.toLocaleString()} · F: {totals.childrenF.toLocaleString()} ({pct(childrenTotal, totals.total)})
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs col-span-2 md:col-span-1">
        <div className="flex items-center justify-between text-slate-500 text-xs font-medium uppercase tracking-wide">
          <span>Adults (15+)</span>
          <UserCheck className="w-4 h-4 text-indigo-600" />
        </div>
        <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
          {adultsTotal.toLocaleString()}
        </div>
        <div className="mt-1 text-xs text-slate-500 tabular-nums">
          M: {totals.adultsM.toLocaleString()} · F: {totals.adultsF.toLocaleString()} ({pct(adultsTotal, totals.total)})
        </div>
      </div>
    </div>
  );
}
