import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarDays,
  CalendarRange,
  Database,
  Settings2
} from 'lucide-react';
import { getHealth } from './api';
import type { HealthInfo } from './types';
import { DailyReportPage } from './pages/DailyReportPage';
import { MonthlyReportPage } from './pages/MonthlyReportPage';
import { YearlyReportPage } from './pages/YearlyReportPage';
import { MappingSettingsPage } from './pages/MappingSettingsPage';

type TabKey = 'daily' | 'monthly' | 'yearly' | 'settings';

export function App() {
  const [tab, setTab] = useState<TabKey>('daily');
  const [health, setHealth] = useState<HealthInfo | null>(null);

  useEffect(() => {
    getHealth()
      .then(setHealth)
      .catch((err) =>
        setHealth({ ok: false, error: err instanceof Error ? err.message : 'Connection failed' })
      );
  }, []);

  const maxDateStr = health?.maxConsultDate
    ? String(health.maxConsultDate).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const [defaultYear, defaultMonth] = maxDateStr.split('-').map(Number);
  const availableYears = health?.availableYears?.length ? health.availableYears : [defaultYear || 2026];

  const tabs: { key: TabKey; label: string; icon: typeof CalendarDays }[] = [
    { key: 'daily', label: 'Daily Report', icon: CalendarDays },
    { key: 'monthly', label: 'Monthly Report', icon: CalendarRange },
    { key: 'yearly', label: 'Yearly Report', icon: BarChart3 },
    { key: 'settings', label: 'Mapping Settings', icon: Settings2 }
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="no-print bg-slate-900 text-white shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-500/20 border border-teal-400/40 flex items-center justify-center">
              <Activity className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">OPD Patient Statistics</h1>
              <p className="text-[11px] text-slate-400">
                Live Consultation Census · HIS V 3.9 Read-Only Reporting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border ${
                health?.ok
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : health === null
                  ? 'bg-slate-800 border-slate-700 text-slate-300'
                  : 'bg-red-950/60 border-red-500/40 text-red-200'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              {health === null ? (
                <span>Connecting to HIS_V3_9...</span>
              ) : health.ok ? (
                <span>
                  Connected: <strong>{health.database}</strong> ({health.server}) · Latest:{' '}
                  <strong>{maxDateStr}</strong>
                </span>
              ) : (
                <span>DB Offline: {health.error}</span>
              )}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-[1600px] mx-auto px-4 flex gap-1 border-t border-slate-800">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-teal-400 text-teal-300 bg-slate-800/60'
                    : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 py-5">
        {tab === 'daily' && <DailyReportPage key={maxDateStr} defaultDate={maxDateStr} />}
        {tab === 'monthly' && (
          <MonthlyReportPage
            key={`${defaultYear}-${defaultMonth}`}
            availableYears={availableYears}
            defaultYear={defaultYear || 2026}
            defaultMonth={defaultMonth || 12}
          />
        )}
        {tab === 'yearly' && (
          <YearlyReportPage
            key={defaultYear}
            availableYears={availableYears}
            defaultYear={defaultYear || 2026}
          />
        )}
        {tab === 'settings' && (
          <MappingSettingsPage
            availableYears={availableYears}
            defaultYear={defaultYear || 2026}
          />
        )}
      </main>
    </div>
  );
}

export default App;
