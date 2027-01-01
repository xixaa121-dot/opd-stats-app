import { Router } from 'express';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SEC,
  authenticateUser,
  changeOwnPassword,
  createSessionToken,
  createUser,
  deleteUser,
  listUsers,
  resetUserPassword,
  updateUser
} from '../services/authService.js';
import { requireAuth, requireSuperAdmin } from '../middleware/auth.js';

const router = Router();

// Simple in-memory rate limiter for failed logins (per IP)
const failedLogins = new Map();
const MAX_ATTEMPTS = 20;
const WINDOW_MS = 15 * 60 * 1000;

function checkRateLimit(ip) {
  const rec = failedLogins.get(ip);
  if (!rec) return true;
  if (Date.now() > rec.resetAt) {
    failedLogins.delete(ip);
    return true;
  }
  return rec.count < MAX_ATTEMPTS;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const rec = failedLogins.get(ip);
  if (!rec || now > rec.resetAt) {
    failedLogins.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

function setSessionCookie(res, token) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SEC}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
  );
}

router.post('/login', (req, res) => {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ error: 'Too many failed login attempts. Try again in 15 minutes.' });
  }
  const { username, password } = req.body || {};
  const user = authenticateUser(username, password);
  if (!user) {
    recordFailedLogin(ip);
    return res.status(401).json({ error: 'Invalid username or password, or account is disabled.' });
  }
  failedLogins.delete(ip);
  const token = createSessionToken(user);
  setSessionCookie(res, token);
  return res.json({ ok: true, user });
});

router.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ authenticated: false, user: null });
  }
  return res.json({ authenticated: true, user: req.user });
});

router.post('/change-password', requireAuth, (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const user = changeOwnPassword(req.user.id, currentPassword, newPassword);
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// --- Super Admin Only User Management Routes ---

router.get('/users', requireSuperAdmin, (_req, res) => {
  res.json({ users: listUsers() });
});

router.post('/users', requireSuperAdmin, (req, res) => {
  try {
    const user = createUser(req.body || {});
    res.status(201).json({ ok: true, user });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

router.put('/users/:id', requireSuperAdmin, (req, res) => {
  try {
    const user = updateUser(req.params.id, req.body || {}, req.user.id);
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

router.post('/users/:id/reset-password', requireSuperAdmin, (req, res) => {
  try {
    const { newPassword } = req.body || {};
    const user = resetUserPassword(req.params.id, newPassword);
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

router.delete('/users/:id', requireSuperAdmin, (req, res) => {
  try {
    const result = deleteUser(req.params.id, req.user.id);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

export default router;
