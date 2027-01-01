import { useEffect, useState } from 'react';
import {
  BarChart3,
  BedDouble,
  CalendarDays,
  CalendarRange,
  Crown,
  Database,
  Globe,
  KeyRound,
  LogOut,
  Settings2,
  ShieldCheck,
  User as UserIcon,
  Users
} from 'lucide-react';
import { getCurrentUser, getHealth, logout, setUnauthorizedHandler } from './api';
import type { AppUser, HealthInfo } from './types';
import { LoginPage } from './pages/LoginPage';
import { DailyReportPage } from './pages/DailyReportPage';
import { MonthlyReportPage } from './pages/MonthlyReportPage';
import { YearlyReportPage } from './pages/YearlyReportPage';
import { InpatientReportPage } from './pages/InpatientReportPage';
import { ForeignPatientsReportPage } from './pages/ForeignPatientsReportPage';
import { MappingSettingsPage } from './pages/MappingSettingsPage';
import { UserManagementPage } from './pages/UserManagementPage';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { NotificationBell } from './components/NotificationBell';

type TabKey = 'daily' | 'monthly' | 'yearly' | 'inpatient' | 'foreign' | 'settings' | 'users';

export function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [tab, setTab] = useState<TabKey>('daily');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [showChangePw, setShowChangePw] = useState(false);
  const [jumpDate, setJumpDate] = useState<string | null>(null);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setHealth(null);
    });
    getCurrentUser()
      .then((u) => setUser(u))
      .finally(() => setAuthChecked(true));

    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    if (!user) {
      setHealth(null);
      return;
    }
    const canManageUsers = user.role === 'superadmin';
    const canAccessAdmin = user.role === 'superadmin' || user.role === 'admin';
    if (!canManageUsers && tab === 'users') {
      setTab('daily');
    } else if (!canAccessAdmin && (tab === 'inpatient' || tab === 'foreign' || tab === 'settings')) {
      setTab('daily');
    }
    getHealth()
      .then(setHealth)
      .catch((err) =>
        setHealth({ ok: false, error: err instanceof Error ? err.message : 'Connection failed' })
      );
  }, [user, tab]);

  const handleLogout = async () => {
    await logout().catch(() => {});
    setUser(null);
    setHealth(null);
    setTab('daily');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-slate-300 text-sm">
        Checking session...
      </div>
    );
  }

  if (!user) {
    return <LoginPage onSuccess={(u) => { setUser(u); setTab('daily'); }} />;
  }

  const maxDateStr = health?.maxConsultDate
    ? String(health.maxConsultDate).slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const [defaultYear, defaultMonth] = maxDateStr.split('-').map(Number);
  const availableYears = health?.availableYears?.length ? health.availableYears : [defaultYear || 2026];

  const maxAdmitDateStr = health?.maxAdmitDate
    ? String(health.maxAdmitDate).slice(0, 10)
    : maxDateStr;
  const [ipdDefaultYear, ipdDefaultMonth] = maxAdmitDateStr.split('-').map(Number);
  const ipdAvailableYears = health?.ipdAvailableYears?.length
    ? health.ipdAvailableYears
    : availableYears;

  const isSuperAdmin = user.role === 'superadmin';
  const isAdminOrAbove = user.role === 'superadmin' || user.role === 'admin';
  const tabs: {
    key: TabKey;
    label: string;
    icon: typeof CalendarDays;
    adminOnly?: boolean;
    superAdminOnly?: boolean;
    accent?: 'indigo' | 'amber';
  }[] = [
    { key: 'daily', label: 'OPD Daily', icon: CalendarDays },
    { key: 'monthly', label: 'OPD Monthly', icon: CalendarRange },
    { key: 'yearly', label: 'OPD Yearly', icon: BarChart3 },
    { key: 'inpatient', label: 'Inpatient (IPD)', icon: BedDouble, adminOnly: true, accent: 'indigo' },
    { key: 'foreign', label: 'Foreign Patients', icon: Globe, adminOnly: true, accent: 'amber' },
    { key: 'settings', label: 'Mapping Settings', icon: Settings2, adminOnly: true },
    { key: 'users', label: 'User Management', icon: Users, superAdminOnly: true }
  ];
  const visibleTabs = tabs.filter((t) => {
    if (t.superAdminOnly) return isSuperAdmin;
    if (t.adminOnly) return isAdminOrAbove;
    return true;
  });

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="no-print bg-slate-900 text-white shadow-sm">
        <div className="max-w-[1600px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 shadow-xs">
              <img
                src="/hospital-logo.jpg"
                alt="Tha Atoll Hospital Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight">Tha Atoll Hospital</h1>
              <p className="text-[11px] text-slate-400">
                OPD &amp; Inpatient Statistics · HIS V 3.9 Read-Only Reporting
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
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
                <span>Connecting...</span>
              ) : health.ok ? (
                <span>
                  <strong>{health.database}</strong> · Latest: <strong>{maxDateStr}</strong>
                </span>
              ) : (
                <span>DB Offline: {health.error}</span>
              )}
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200">
              {isSuperAdmin ? (
                <Crown className="w-3.5 h-3.5 text-amber-300" />
              ) : isAdminOrAbove ? (
                <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
              ) : (
                <UserIcon className="w-3.5 h-3.5 text-sky-300" />
              )}
              <span className="font-medium">{user.fullName}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded uppercase font-bold ${
                  isSuperAdmin
                    ? 'bg-amber-500/20 text-amber-200'
                    : isAdminOrAbove
                    ? 'bg-teal-500/20 text-teal-200'
                    : 'bg-sky-500/20 text-sky-200'
                }`}
              >
                {isSuperAdmin ? 'Super Admin' : isAdminOrAbove ? 'Admin' : 'OPD Staff'}
              </span>
            </div>

            <NotificationBell
              isAdmin={isAdminOrAbove}
              onOpenDate={(dt) => {
                setJumpDate(dt);
                setTab('daily');
              }}
            />

            <button
              type="button"
              onClick={() => setShowChangePw(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
              title="Change my password"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Password</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/70 border border-slate-700 text-slate-200"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="max-w-[1600px] mx-auto px-4 flex items-center gap-1 border-t border-slate-800 overflow-x-auto">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            const activeClasses =
              t.accent === 'indigo'
                ? 'border-indigo-400 text-indigo-300 bg-slate-800/60'
                : t.accent === 'amber'
                ? 'border-amber-400 text-amber-300 bg-slate-800/60'
                : 'border-teal-400 text-teal-300 bg-slate-800/60';
            return (
              <div key={t.key} className="flex items-center">
                {t.key === 'inpatient' && (
                  <span className="h-5 w-px bg-slate-700 mx-1.5" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                    active
                      ? activeClasses
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {t.label}
                </button>
                {t.key === 'foreign' && isAdminOrAbove && (
                  <span className="h-5 w-px bg-slate-700 mx-1.5" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 py-5">
        {tab === 'daily' && (
          <DailyReportPage
            key={jumpDate || maxDateStr}
            defaultDate={jumpDate || maxDateStr}
          />
        )}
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
        {tab === 'inpatient' && isAdminOrAbove && (
          <InpatientReportPage
            key={`ipd-${maxAdmitDateStr}`}
            availableYears={ipdAvailableYears}
            defaultDate={maxAdmitDateStr}
            defaultYear={ipdDefaultYear || 2026}
            defaultMonth={ipdDefaultMonth || 12}
          />
        )}
        {tab === 'foreign' && isAdminOrAbove && (
          <ForeignPatientsReportPage
            key={`foreign-${maxDateStr}`}
            availableYears={availableYears}
            defaultDate={maxDateStr}
            defaultYear={defaultYear || 2026}
            defaultMonth={defaultMonth || 12}
          />
        )}
        {tab === 'settings' && isAdminOrAbove && (
          <MappingSettingsPage
            availableYears={availableYears}
            defaultYear={defaultYear || 2026}
          />
        )}
        {tab === 'users' && isSuperAdmin && <UserManagementPage currentUser={user} />}
      </main>

      {showChangePw && (
        <ChangePasswordModal username={user.username} onClose={() => setShowChangePw(false)} />
      )}
    </div>
  );
}

export default App;
