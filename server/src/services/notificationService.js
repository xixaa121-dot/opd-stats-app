import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pad2 } from '../constants.js';
import {
  fetchMissingCaseEntriesForDay,
  fetchUnconsultedCaseEntriesForDay,
  localDateStr
} from './opdQueryService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../../data');
const NOTIF_PATH = path.join(DATA_DIR, 'notifications.json');
const MAX_HISTORY = 90;

const SCHEDULE_STR = process.env.DAILY_NOTIFY_TIME || '23:30';

function parseScheduleTime(str) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || '23:30').trim());
  if (!m) return { hour: 23, minute: 30, label: '23:30' };
  const hour = Math.min(23, Math.max(0, Number(m[1])));
  const minute = Math.min(59, Math.max(0, Number(m[2])));
  return { hour, minute, label: `${pad2(hour)}:${pad2(minute)}` };
}

export const SCHEDULE_CONFIG = parseScheduleTime(SCHEDULE_STR);

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readRawNotifications() {
  ensureDataDir();
  if (!fs.existsSync(NOTIF_PATH)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(NOTIF_PATH, 'utf8'));
    return Array.isArray(parsed.notifications) ? parsed.notifications : [];
  } catch {
    return [];
  }
}

function writeRawNotifications(list) {
  ensureDataDir();
  const trimmed = list.slice(0, MAX_HISTORY);
  fs.writeFileSync(NOTIF_PATH, JSON.stringify({ notifications: trimmed }, null, 2) + '\n', 'utf8');
}

function formatForUser(item, userId) {
  const readBy = Array.isArray(item.readBy) ? item.readBy : [];
  const isRead = item.totalPending === 0 ? true : readBy.includes(userId);
  return {
    id: item.id,
    date: item.date,
    triggeredAt: item.triggeredAt,
    triggerType: item.triggerType,
    missingCount: item.missingCount,
    unconsultedCount: item.unconsultedCount,
    totalPending: item.totalPending,
    missingCaseEntries: item.missingCaseEntries || [],
    unconsultedCaseEntries: item.unconsultedCaseEntries || [],
    isRead
  };
}

export function listNotificationsForUser(userId) {
  const raw = readRawNotifications();
  const items = raw.map((n) => formatForUser(n, userId));
  const unreadCount = items.filter((n) => !n.isRead && n.totalPending > 0).length;
  return {
    scheduleTime: SCHEDULE_CONFIG.label,
    unreadCount,
    notifications: items
  };
}

export function markNotificationRead(id, userId) {
  const raw = readRawNotifications();
  const target = raw.find((n) => n.id === id);
  if (!target) throw new Error('Notification not found.');
  if (!Array.isArray(target.readBy)) target.readBy = [];
  if (!target.readBy.includes(userId)) {
    target.readBy.push(userId);
    writeRawNotifications(raw);
  }
  return formatForUser(target, userId);
}

export function markAllNotificationsRead(userId) {
  const raw = readRawNotifications();
  let changed = false;
  for (const item of raw) {
    if (!Array.isArray(item.readBy)) item.readBy = [];
    if (!item.readBy.includes(userId)) {
      item.readBy.push(userId);
      changed = true;
    }
  }
  if (changed) writeRawNotifications(raw);
  return { ok: true };
}

export async function runDailyNotificationCheck(dateStr = localDateStr(), triggerType = 'scheduled') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const nextDate = new Date(y, m - 1, d + 1);
  const startStr = `${dateStr} 00:00:00`;
  const endStr = `${nextDate.getFullYear()}-${pad2(nextDate.getMonth() + 1)}-${pad2(nextDate.getDate())} 00:00:00`;

  const [missingCaseEntries, unconsultedCaseEntries] = await Promise.all([
    fetchMissingCaseEntriesForDay(startStr, endStr),
    fetchUnconsultedCaseEntriesForDay(startStr, endStr)
  ]);

  const missingCount = missingCaseEntries.length;
  const unconsultedCount = unconsultedCaseEntries.length;
  const totalPending = missingCount + unconsultedCount;

  const snapshot = {
    id: crypto.randomUUID(),
    date: dateStr,
    triggeredAt: new Date().toISOString(),
    triggerType,
    missingCount,
    unconsultedCount,
    totalPending,
    missingCaseEntries,
    unconsultedCaseEntries,
    readBy: []
  };

  const raw = readRawNotifications();
  // Replace previous scheduled snapshot for the same day if re-run, otherwise prepend
  const filtered =
    triggerType === 'scheduled'
      ? raw.filter((n) => !(n.date === dateStr && n.triggerType === 'scheduled'))
      : raw;
  filtered.unshift(snapshot);
  writeRawNotifications(filtered);

  console.log(
    `[Notify ${triggerType}] ${dateStr}: ${missingCount} Case Entry Pending, ${unconsultedCount} Queue Status Not Consulted`
  );
  return snapshot;
}

let schedulerTimer = null;
let lastScheduledRunDate = null;
let isRunningCheck = false;

async function tickScheduler() {
  if (isRunningCheck) return;
  const now = new Date();
  const today = localDateStr(now);

  // Fire once per day at or after configured local time (default 23:30 / 11:30 PM)
  const minsNow = now.getHours() * 60 + now.getMinutes();
  const minsTarget = SCHEDULE_CONFIG.hour * 60 + SCHEDULE_CONFIG.minute;
  if (minsNow < minsTarget) return;

  if (lastScheduledRunDate === today) return;

  const existing = readRawNotifications();
  if (existing.some((n) => n.date === today && n.triggerType === 'scheduled')) {
    lastScheduledRunDate = today;
    return;
  }

  isRunningCheck = true;
  try {
    await runDailyNotificationCheck(today, 'scheduled');
    lastScheduledRunDate = today;
  } catch (err) {
    console.error('[Notify Scheduler Error]', err.message);
  } finally {
    isRunningCheck = false;
  }
}

export function startDailyNotificationScheduler() {
  if (schedulerTimer) return;
  console.log(
    `[Notify Scheduler] Daily end-of-day check armed for ${SCHEDULE_CONFIG.label} (11:30 PM local time)`
  );
  // Check 5s after startup (in case server restarted after 23:30), then every 30s
  setTimeout(() => {
    tickScheduler().catch(() => {});
  }, 5000);
  schedulerTimer = setInterval(() => {
    tickScheduler().catch(() => {});
  }, 30000);
}

export function stopDailyNotificationScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}
