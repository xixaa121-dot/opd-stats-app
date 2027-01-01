import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../../data');
const USERS_PATH = path.join(DATA_DIR, 'users.json');
const SECRET_PATH = path.join(DATA_DIR, '.auth_secret');

export const SESSION_COOKIE_NAME = 'opd_session';
export const SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

let cachedSecret = null;

function getAuthSecret() {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    return process.env.AUTH_SECRET;
  }
  if (cachedSecret) return cachedSecret;
  ensureDataDir();
  if (fs.existsSync(SECRET_PATH)) {
    cachedSecret = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (cachedSecret.length >= 32) return cachedSecret;
  }
  cachedSecret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, cachedSecret + '\n', { encoding: 'utf8', mode: 0o600 });
  return cachedSecret;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function sanitizeUser(u) {
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    active: Boolean(u.active),
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    lastLoginAt: u.lastLoginAt || null
  };
}

function writeUsersFile(users) {
  ensureDataDir();
  fs.writeFileSync(USERS_PATH, JSON.stringify({ users }, null, 2) + '\n', 'utf8');
}

export function ensureSeedUsers() {
  ensureDataDir();
  const now = new Date().toISOString();
  const defaultSuperAdminPass = process.env.DEFAULT_SUPERADMIN_PASSWORD || 'SuperAdmin@2026';
  const defaultAdminPass = process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@2026';
  const defaultStaffPass = process.env.DEFAULT_STAFF_PASSWORD || 'Opd@2026';

  if (fs.existsSync(USERS_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(USERS_PATH, 'utf8'));
    const existing = Array.isArray(parsed.users) ? parsed.users : [];
    const hasSuperAdmin = existing.some((u) => u.role === 'superadmin' || u.username === 'superadmin');
    if (!hasSuperAdmin) {
      existing.unshift({
        id: crypto.randomUUID(),
        username: 'superadmin',
        fullName: 'Super Administrator',
        role: 'superadmin',
        active: true,
        passwordHash: hashPassword(defaultSuperAdminPass),
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null
      });
      writeUsersFile(existing);
      console.log('[Auth] Added default superadmin user to existing server/data/users.json');
    }
    return;
  }

  const initialUsers = [
    {
      id: crypto.randomUUID(),
      username: 'superadmin',
      fullName: 'Super Administrator',
      role: 'superadmin',
      active: true,
      passwordHash: hashPassword(defaultSuperAdminPass),
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null
    },
    {
      id: crypto.randomUUID(),
      username: 'admin',
      fullName: 'Administrator',
      role: 'admin',
      active: true,
      passwordHash: hashPassword(defaultAdminPass),
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null
    },
    {
      id: crypto.randomUUID(),
      username: 'opdstaff',
      fullName: 'OPD Staff',
      role: 'staff',
      active: true,
      passwordHash: hashPassword(defaultStaffPass),
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null
    }
  ];

  writeUsersFile(initialUsers);
  console.log('[Auth] Seeded default users (superadmin, admin, opdstaff) in server/data/users.json');
}

function readAllUsersRaw() {
  ensureSeedUsers();
  const parsed = JSON.parse(fs.readFileSync(USERS_PATH, 'utf8'));
  return Array.isArray(parsed.users) ? parsed.users : [];
}

export function listUsers() {
  return readAllUsersRaw().map(sanitizeUser);
}

export function findUserById(id) {
  const u = readAllUsersRaw().find((x) => x.id === id);
  return u ? sanitizeUser(u) : null;
}

export function authenticateUser(username, password) {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser || !password) return null;

  const users = readAllUsersRaw();
  const user = users.find((u) => u.username === cleanUser);
  if (!user || !user.active) return null;
  if (!verifyPassword(password, user.passwordHash)) return null;

  user.lastLoginAt = new Date().toISOString();
  writeUsersFile(users);
  return sanitizeUser(user);
}

function validateUsername(username) {
  const clean = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(clean)) {
    throw new Error('Username must be 3-32 characters (letters, numbers, ., _, -).');
  }
  return clean;
}

function validatePassword(password) {
  const p = String(password || '');
  if (p.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }
  return p;
}

function validateRole(role) {
  if (role !== 'superadmin' && role !== 'admin' && role !== 'staff') {
    throw new Error('Role must be "superadmin", "admin", or "staff".');
  }
  return role;
}

export function createUser({ username, fullName, role, password }) {
  const cleanUsername = validateUsername(username);
  const cleanRole = validateRole(role);
  const cleanPass = validatePassword(password);
  const cleanName = String(fullName || '').trim() || cleanUsername;

  const users = readAllUsersRaw();
  if (users.some((u) => u.username === cleanUsername)) {
    throw new Error(`Username "${cleanUsername}" already exists.`);
  }

  const now = new Date().toISOString();
  const newUser = {
    id: crypto.randomUUID(),
    username: cleanUsername,
    fullName: cleanName,
    role: cleanRole,
    active: true,
    passwordHash: hashPassword(cleanPass),
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null
  };
  users.push(newUser);
  writeUsersFile(users);
  return sanitizeUser(newUser);
}

export function updateUser(id, updates, actingUserId) {
  const users = readAllUsersRaw();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error('User not found.');

  const target = users[idx];
  const nextRole = updates.role !== undefined ? validateRole(updates.role) : target.role;
  const nextActive = updates.active !== undefined ? Boolean(updates.active) : target.active;
  const nextFullName = updates.fullName !== undefined
    ? String(updates.fullName || '').trim() || target.username
    : target.fullName;

  if (target.id === actingUserId && !nextActive) {
    throw new Error('You cannot deactivate your own account.');
  }
  if (target.id === actingUserId && nextRole !== 'superadmin') {
    throw new Error('You cannot remove your own Super Admin role.');
  }

  const otherActiveSuperAdmins = users.filter(
    (u) => u.id !== target.id && u.role === 'superadmin' && u.active
  ).length;
  if (
    target.role === 'superadmin' &&
    target.active &&
    (!nextActive || nextRole !== 'superadmin') &&
    otherActiveSuperAdmins === 0
  ) {
    throw new Error('At least one active Super Admin account must remain.');
  }

  target.fullName = nextFullName;
  target.role = nextRole;
  target.active = nextActive;
  target.updatedAt = new Date().toISOString();
  writeUsersFile(users);
  return sanitizeUser(target);
}

export function resetUserPassword(id, newPassword) {
  const cleanPass = validatePassword(newPassword);
  const users = readAllUsersRaw();
  const target = users.find((u) => u.id === id);
  if (!target) throw new Error('User not found.');

  target.passwordHash = hashPassword(cleanPass);
  target.updatedAt = new Date().toISOString();
  writeUsersFile(users);
  return sanitizeUser(target);
}

export function changeOwnPassword(userId, currentPassword, newPassword) {
  const cleanPass = validatePassword(newPassword);
  const users = readAllUsersRaw();
  const target = users.find((u) => u.id === userId);
  if (!target || !target.active) throw new Error('Account not found or disabled.');
  if (!verifyPassword(currentPassword, target.passwordHash)) {
    throw new Error('Current password is incorrect.');
  }
  target.passwordHash = hashPassword(cleanPass);
  target.updatedAt = new Date().toISOString();
  writeUsersFile(users);
  return sanitizeUser(target);
}

export function deleteUser(id, actingUserId) {
  const users = readAllUsersRaw();
  const idx = users.findIndex((u) => u.id === id);
  if (idx === -1) throw new Error('User not found.');
  const target = users[idx];

  if (target.id === actingUserId) {
    throw new Error('You cannot delete your own account.');
  }
  const otherActiveSuperAdmins = users.filter(
    (u) => u.id !== target.id && u.role === 'superadmin' && u.active
  ).length;
  if (target.role === 'superadmin' && target.active && otherActiveSuperAdmins === 0) {
    throw new Error('At least one active Super Admin account must remain.');
  }

  users.splice(idx, 1);
  writeUsersFile(users);
  return { deleted: true, id };
}

// --- Signed Stateless Session Token (HMAC-SHA256) ---

export function createSessionToken(user) {
  const payload = {
    uid: user.id,
    usr: user.username,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload.uid || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    const user = findUserById(payload.uid);
    if (!user || !user.active) return null;
    return user;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}
