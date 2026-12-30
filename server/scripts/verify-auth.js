import assert from 'assert';

const BASE = process.env.APP_URL || 'http://localhost:8080';

async function req(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers['Cookie'] = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, cookie: nextCookie, contentType };
}

async function main() {
  console.log(`Testing Auth & RBAC against ${BASE} ...`);

  // 1. Unauthenticated requests must be rejected (401)
  for (const ep of ['/api/health', '/api/opd/daily?date=2026-01-15', '/api/export/monthly?year=2026&month=12', '/api/auth/users']) {
    const r = await req(ep);
    assert.strictEqual(r.status, 401, `Expected 401 on unauthenticated ${ep}, got ${r.status}`);
  }
  console.log('  PASS: Unauthenticated API & export endpoints return 401');

  // 2. OPD Staff login & permissions
  const staffLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { username: 'opdstaff', password: process.env.DEFAULT_STAFF_PASSWORD || 'Opd@2026' }
  });
  assert.strictEqual(staffLogin.status, 200, `Staff login failed: ${JSON.stringify(staffLogin.data)}`);
  assert.strictEqual(staffLogin.data.user.role, 'staff');
  const staffCookie = staffLogin.cookie;

  const staffDaily = await req('/api/opd/daily?date=2026-12-29', { cookie: staffCookie });
  assert.strictEqual(staffDaily.status, 200);
  const gm = staffDaily.data.departments.find((d) => d.key === 'general_medicine');
  assert.strictEqual(gm?.total, 19, `Expected 19 Consulted Medical Officer visits on 2026-12-29, got ${gm?.total}`);

  const staffExport = await req('/api/export/monthly?year=2026&month=12', { cookie: staffCookie });
  assert.strictEqual(staffExport.status, 200);
  assert(staffExport.data.byteLength > 10000, 'Expected valid .xlsx download for staff');

  const staffUsersBlocked = await req('/api/auth/users', { cookie: staffCookie });
  assert.strictEqual(staffUsersBlocked.status, 403, `Expected 403 for staff on /api/auth/users, got ${staffUsersBlocked.status}`);

  const staffConfigBlocked = await req('/api/config/mappings', { cookie: staffCookie });
  assert.strictEqual(staffConfigBlocked.status, 403, `Expected 403 for staff on /api/config/mappings, got ${staffConfigBlocked.status}`);
  console.log('  PASS: OPD Staff can view reports & export .xlsx, and is blocked (403) from Admin routes');

  // 3. Admin login & user lifecycle (create -> login -> reset password -> delete)
  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: process.env.DEFAULT_ADMIN_PASSWORD || 'Admin@2026' }
  });
  assert.strictEqual(adminLogin.status, 200, `Admin login failed: ${JSON.stringify(adminLogin.data)}`);
  assert.strictEqual(adminLogin.data.user.role, 'admin');
  const adminCookie = adminLogin.cookie;

  const adminConfig = await req('/api/config/mappings', { cookie: adminCookie });
  assert.strictEqual(adminConfig.status, 200);

  const created = await req('/api/auth/users', {
    method: 'POST',
    cookie: adminCookie,
    body: { username: 'reception_test', fullName: 'Reception Test', role: 'staff', password: 'TestUser@1' }
  });
  assert.strictEqual(created.status, 201, `Create user failed: ${JSON.stringify(created.data)}`);
  const newId = created.data.user.id;

  const newLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { username: 'reception_test', password: 'TestUser@1' }
  });
  assert.strictEqual(newLogin.status, 200);

  const reset = await req(`/api/auth/users/${newId}/reset-password`, {
    method: 'POST',
    cookie: adminCookie,
    body: { newPassword: 'TestUser@2' }
  });
  assert.strictEqual(reset.status, 200);

  const newLogin2 = await req('/api/auth/login', {
    method: 'POST',
    body: { username: 'reception_test', password: 'TestUser@2' }
  });
  assert.strictEqual(newLogin2.status, 200);

  const del = await req(`/api/auth/users/${newId}`, { method: 'DELETE', cookie: adminCookie });
  assert.strictEqual(del.status, 200);
  console.log('  PASS: Admin user management lifecycle (create, login, reset password, delete) verified');
  console.log('\nPASS: All Auth & RBAC checks passed!');
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
