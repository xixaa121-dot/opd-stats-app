import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Play,
  X
} from 'lucide-react';
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  runNotificationCheck
} from '../api';
import type { NotificationItem } from '../types';

interface NotificationBellProps {
  isAdmin: boolean;
  onOpenDate: (date: string) => void;
}

function formatScheduleLabel(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = mStr || '00';
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export function NotificationBell({ isAdmin, onOpenDate }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('23:30');
  const [unreadCount, setUnreadCount] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [liveToast, setLiveToast] = useState<NotificationItem | null>(null);
  const [desktopPerm, setDesktopPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );

  const seenIdsRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  const fireDesktopAlert = useCallback((item: NotificationItem) => {
    setLiveToast(item);
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      const parts: string[] = [];
      if (item.missingCount > 0) parts.push(`${item.missingCount} Case Entry Pending`);
      if (item.unconsultedCount > 0) parts.push(`${item.unconsultedCount} Queue Status Not Consulted`);
      try {
        const n = new Notification(`OPD Daily Alert — ${item.date}`, {
          body: parts.join(' · ') || 'Pending entries detected.',
          tag: `opd-alert-${item.id}`
        });
        n.onclick = () => {
          window.focus();
          onOpenDate(item.date);
          n.close();
        };
      } catch {
        // ignore browser notification errors
      }
    }
  }, [onOpenDate]);

  const load = useCallback(async () => {
    try {
      const res = await getNotifications();
      setScheduleTime(res.scheduleTime || '23:30');
      setUnreadCount(res.unreadCount);
      setItems(res.notifications);

      if (!initializedRef.current) {
        for (const n of res.notifications) seenIdsRef.current.add(n.id);
        initializedRef.current = true;
      } else {
        for (const n of res.notifications) {
          if (!seenIdsRef.current.has(n.id)) {
            seenIdsRef.current.add(n.id);
            if (!n.isRead && n.totalPending > 0) {
              fireDesktopAlert(n);
            }
          }
        }
      }
    } catch {
      // ignore transient poll failures
    }
  }, [fireDesktopAlert]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const requestDesktopPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setDesktopPerm(perm);
  };

  const handleMarkRead = async (id: string) => {
    try {
      await markNotificationRead(id);
      setItems((prev) => prev.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true })));
      setUnreadCount(0);
      setLiveToast(null);
    } catch {
      // ignore
    }
  };

  const handleRunNow = async () => {
    setRunning(true);
    setRunError(null);
    try {
      const res = await runNotificationCheck();
      seenIdsRef.current.add(res.notification.id);
      await load();
      if (res.notification.totalPending > 0) {
        fireDesktopAlert(res.notification);
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Check failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200"
        title={`Daily ${formatScheduleLabel(scheduleTime)} Pending Case Entry Notifications`}
      >
        {unreadCount > 0 ? (
          <BellRing className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
        ) : (
          <Bell className="w-3.5 h-3.5 text-slate-300" />
        )}
        <span className="hidden sm:inline">Alerts</span>
        {unreadCount > 0 && (
          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full bg-rose-500 text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Live Toast Popup when 11:30 PM alert arrives */}
      {liveToast && (
        <div className="no-print fixed bottom-4 right-4 z-50 max-w-sm bg-slate-900 text-white border border-amber-400/60 rounded-xl shadow-2xl p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>OPD Daily Alert ({liveToast.date})</span>
            </div>
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            {liveToast.missingCount > 0 && (
              <span className="block">
                • <strong>{liveToast.missingCount}</strong> Consulted patient(s) missing Case Entry
              </span>
            )}
            {liveToast.unconsultedCount > 0 && (
              <span className="block">
                • <strong>{liveToast.unconsultedCount}</strong> Case Entry patient(s) not marked Consulted
              </span>
            )}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                handleMarkRead(liveToast.id);
                setLiveToast(null);
                onOpenDate(liveToast.date);
              }}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400"
            >
              Open Daily Report
            </button>
            <button
              type="button"
              onClick={() => {
                setLiveToast(null);
                setOpen(true);
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700"
            >
              View Details
            </button>
          </div>
        </div>
      )}

      {/* Slide-over Notification History Drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-50 flex justify-end bg-slate-900/50">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col text-slate-900">
            {/* Header */}
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-teal-300" />
                <div>
                  <h2 className="text-sm font-bold">Daily Pending Entry Notifications</h2>
                  <p className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Auto-checks every day at <strong>{formatScheduleLabel(scheduleTime)}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Bar */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {desktopPerm !== 'unsupported' && desktopPerm !== 'granted' && (
                  <button
                    type="button"
                    onClick={requestDesktopPermission}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-teal-50 border border-teal-300 text-teal-800 hover:bg-teal-100"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    Enable Desktop Alerts
                  </button>
                )}
                {desktopPerm === 'granted' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-full">
                    <CheckCircle2 className="w-3 h-3" />
                    Desktop Alerts On
                  </span>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleRunNow}
                    disabled={running}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-800 text-white hover:bg-slate-700 disabled:opacity-50"
                  >
                    <Play className="w-3 h-3" />
                    {running ? 'Checking...' : 'Run Check Now'}
                  </button>
                )}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            {runError && (
              <div className="mx-5 mt-3 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs">
                {runError}
              </div>
            )}

            {/* List */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {items.length === 0 ? (
                <div className="text-center py-12 text-slate-500 text-xs space-y-2">
                  <Clock className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-medium text-slate-700">No daily notifications recorded yet</p>
                  <p>
                    The automatic end-of-day check runs every night at{' '}
                    <strong>{formatScheduleLabel(scheduleTime)}</strong> and logs all pending case entries here.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className={`rounded-xl border overflow-hidden ${
                      !item.isRead && item.totalPending > 0
                        ? 'border-amber-400 bg-amber-50/30 shadow-xs'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-slate-50/80 border-b border-slate-200">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">{item.date}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 font-medium uppercase">
                            {item.triggerType === 'scheduled' ? `${formatScheduleLabel(scheduleTime)} Auto` : 'Manual'}
                          </span>
                          {!item.isRead && item.totalPending > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500 text-white font-bold">
                              NEW
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Checked at {new Date(item.triggeredAt).toLocaleString()}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!item.isRead) handleMarkRead(item.id);
                            setOpen(false);
                            onOpenDate(item.date);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-teal-600 text-white hover:bg-teal-700"
                        >
                          <ExternalLink className="w-3 h-3" />
                          Open Day
                        </button>
                      </div>
                    </div>

                    <div className="p-4 space-y-3 text-xs">
                      {item.totalPending === 0 ? (
                        <div className="flex items-center gap-2 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-4 h-4" />
                          All Clear — every consulted patient has a saved Case Entry and matching Consulted status.
                        </div>
                      ) : (
                        <>
                          {item.missingCount > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                                Case Entry Pending ({item.missingCount})
                              </div>
                              <div className="divide-y divide-amber-100 border border-amber-200 rounded-lg overflow-hidden bg-white">
                                {item.missingCaseEntries.map((m) => (
                                  <div
                                    key={`${m.hospNo}_${m.docId}`}
                                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                                  >
                                    <div>
                                      <span className="font-mono font-semibold text-slate-900">#{m.tokenNo}</span>{' '}
                                      <span className="font-mono text-slate-600">({m.hospNo})</span>{' '}
                                      <span className="font-medium text-slate-800">{m.patientName}</span>
                                    </div>
                                    <div className="text-right text-slate-600">
                                      <span className="font-medium text-slate-800">{m.doctorName}</span>
                                      <span className="block text-[10px] text-amber-800">{m.departmentName}</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {item.unconsultedCount > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5 font-semibold text-sky-900">
                                <AlertCircle className="w-3.5 h-3.5 text-sky-600" />
                                Queue Status Not Consulted ({item.unconsultedCount})
                              </div>
                              <div className="divide-y divide-sky-100 border border-sky-200 rounded-lg overflow-hidden bg-white">
                                {item.unconsultedCaseEntries.map((u) => (
                                  <div
                                    key={`${u.hospNo}_${u.docId}`}
                                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                                  >
                                    <div>
                                      <span className="font-mono text-slate-600">Case {u.caseId}</span>{' '}
                                      <span className="font-mono text-slate-600">({u.hospNo})</span>{' '}
                                      <span className="font-medium text-slate-800">{u.patientName}</span>
                                    </div>
                                    <div className="text-right">
                                      <span className="font-medium text-slate-800">{u.doctorName}</span>
                                      <span className="ml-1.5 inline-flex px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-semibold">
                                        {u.queueStatusName}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
