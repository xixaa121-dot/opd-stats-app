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
  console.log(`Testing 3-Tier RBAC (Super Admin / Admin / OPD Staff) against ${BASE} ...`);

  // 1. Unauthenticated requests must be rejected (401)
  for (const ep of [
    '/api/health',
    '/api/opd/daily?date=2026-12-29',
    '/api/ipd/report?mode=yearly&year=2026',
    '/api/foreign/report?mode=yearly&year=2026',
    '/api/auth/users'
  ]) {
    const r = await req(ep);
    assert.strictEqual(r.status, 401, `Expected 401 on unauthenticated ${ep}, got ${r.status}`);
  }
  console.log('  PASS: Unauthenticated endpoints return 401');

  // 2. Super Admin login & full access including User Management
  const saLogin = await req('/api/auth/login', {
    method: 'POST',
    body: {
      username: 'superadmin',
      password: process.env.DEFAULT_SUPERADMIN_PASSWORD || 'SuperAdmin@2026'
    }
  });
  assert.strictEqual(saLogin.status, 200, `Super Admin login failed: ${JSON.stringify(saLogin.data)}`);
  assert.strictEqual(saLogin.data.user.role, 'superadmin');
  const saCookie = saLogin.cookie;

  assert.strictEqual((await req('/api/auth/users', { cookie: saCookie })).status, 200);
  assert.strictEqual((await req('/api/config/mappings', { cookie: saCookie })).status, 200);
  assert.strictEqual((await req('/api/ipd/report?mode=daily&date=2026-12-28', { cookie: saCookie })).status, 200);
  assert.strictEqual((await req('/api/foreign/report?mode=daily&date=2026-12-30', { cookie: saCookie })).status, 200);
  console.log('  PASS: Super Admin can access User Management, Mappings, OPD, IPD, and Foreign reports');

  // Create temporary Admin and OPD Staff users for isolated RBAC verification
  const tempAdminRes = await req('/api/auth/users', {
    method: 'POST',
    cookie: saCookie,
    body: { username: 'rbac_test_admin', fullName: 'RBAC Test Admin', role: 'admin', password: 'TestUser@1' }
  });
  assert.strictEqual(tempAdminRes.status, 201, `Create temp admin failed: ${JSON.stringify(tempAdminRes.data)}`);
  const tempAdminId = tempAdminRes.data.user.id;

  const tempStaffRes = await req('/api/auth/users', {
    method: 'POST',
    cookie: saCookie,
    body: { username: 'rbac_test_staff', fullName: 'RBAC Test Staff', role: 'staff', password: 'TestUser@1' }
  });
  assert.strictEqual(tempStaffRes.status, 201, `Create temp staff failed: ${JSON.stringify(tempStaffRes.data)}`);
  const tempStaffId = tempStaffRes.data.user.id;

  try {
    // 3. Admin: can access OPD, IPD, Foreign, Mappings — BLOCKED (403) from User Management!
    const adminLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { username: 'rbac_test_admin', password: 'TestUser@1' }
    });
    assert.strictEqual(adminLogin.status, 200);
    assert.strictEqual(adminLogin.data.user.role, 'admin');
    const adminCookie = adminLogin.cookie;

    assert.strictEqual((await req('/api/opd/daily?date=2026-12-29', { cookie: adminCookie })).status, 200);
    assert.strictEqual((await req('/api/ipd/report?mode=daily&date=2026-12-28', { cookie: adminCookie })).status, 200);
    assert.strictEqual((await req('/api/foreign/report?mode=daily&date=2026-12-30', { cookie: adminCookie })).status, 200);
    assert.strictEqual((await req('/api/config/mappings', { cookie: adminCookie })).status, 200);

    // Must be 403 on all user management routes
    assert.strictEqual((await req('/api/auth/users', { cookie: adminCookie })).status, 403);
    assert.strictEqual(
      (await req('/api/auth/users', {
        method: 'POST',
        cookie: adminCookie,
        body: { username: 'should_fail', fullName: 'Fail', role: 'staff', password: 'TestUser@1' }
      })).status,
      403
    );
    console.log('  PASS: Admin can access OPD, IPD, Foreign, and Mappings, and is blocked (403) from User Management');

    // 4. OPD Staff: can access OPD only — BLOCKED (403) from IPD, Foreign, Mappings, and User Management!
    const staffLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { username: 'rbac_test_staff', password: 'TestUser@1' }
    });
    assert.strictEqual(staffLogin.status, 200);
    assert.strictEqual(staffLogin.data.user.role, 'staff');
    const staffCookie = staffLogin.cookie;

    assert.strictEqual((await req('/api/opd/daily?date=2026-12-29', { cookie: staffCookie })).status, 200);
    assert.strictEqual((await req('/api/ipd/report?mode=daily&date=2026-12-28', { cookie: staffCookie })).status, 403);
    assert.strictEqual((await req('/api/ipd/export?mode=daily&date=2026-12-28', { cookie: staffCookie })).status, 403);
    assert.strictEqual((await req('/api/foreign/report?mode=daily&date=2026-12-30', { cookie: staffCookie })).status, 403);
    assert.strictEqual((await req('/api/foreign/export?mode=daily&date=2026-12-30', { cookie: staffCookie })).status, 403);
    assert.strictEqual((await req('/api/config/mappings', { cookie: staffCookie })).status, 403);
    assert.strictEqual((await req('/api/auth/users', { cookie: staffCookie })).status, 403);
    console.log('  PASS: OPD Staff can view OPD reports only, and is blocked (403) from IPD, Foreign, Mappings, and User Management');
  } finally {
    await req(`/api/auth/users/${tempAdminId}`, { method: 'DELETE', cookie: saCookie });
    await req(`/api/auth/users/${tempStaffId}`, { method: 'DELETE', cookie: saCookie });
  }

  console.log('\nPASS: All 3-tier RBAC checks passed!');
}

main().catch((err) => {
  console.error('FAIL:', err);
  process.exit(1);
});
