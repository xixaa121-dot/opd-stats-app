import assert from 'assert';
import ExcelJS from 'exceljs';
import { closePool, getPool, sql } from '../src/db.js';
import { FOREIGN_ATOLL_CODE, getForeignPatientReport } from '../src/services/foreignQueryService.js';
import { buildForeignWorkbookBuffer } from '../src/services/foreignExcelExportService.js';

async function getRawForeignCounts(startSql, endSql) {
  const pool = await getPool();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startSql);
  req.input('EndDate', sql.VarChar(25), endSql);
  req.input('ForeignAtoll', sql.Int, FOREIGN_ATOLL_CODE);

  const opdRes = await req.query(`
    DECLARE @StartDT DATETIME, @EndDT DATETIME;
    SET @StartDT = CONVERT(DATETIME, @StartDate, 120);
    SET @EndDT   = CONVERT(DATETIME, @EndDate, 120);

    WITH UnifiedVisits AS (
      SELECT CONVERT(VARCHAR(10), q.generatedTime, 120) AS VisitDay, q.HospNo, LTRIM(RTRIM(ISNULL(q.Doctor, ''))) AS DocId
      FROM dbo.qWaitingTokens q WITH (NOLOCK)
      WHERE q.generatedTime >= @StartDT AND q.generatedTime < @EndDT
        AND q.CalledStatus = 2 AND q.HospNo > 0 AND q.Canceled_Date IS NULL
      UNION
      SELECT CONVERT(VARCHAR(10), c.ConsultDate, 120) AS VisitDay, c.HospNo, LTRIM(RTRIM(ISNULL(c.DocId, ''))) AS DocId
      FROM dbo.CaseDetail c WITH (NOLOCK)
      WHERE c.ConsultDate >= @StartDT AND c.ConsultDate < @EndDT AND c.HospNo > 0
    )
    SELECT
      COUNT(*) AS Total,
      SUM(CASE WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 1 ELSE 0 END) AS Male,
      SUM(CASE WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 0 ELSE 1 END) AS Female
    FROM UnifiedVisits v
    INNER JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = v.HospNo AND p.RegAtoll = @ForeignAtoll
  `);

  const ipdRes = await req.query(`
    DECLARE @StartDT DATETIME, @EndDT DATETIME;
    SET @StartDT = CONVERT(DATETIME, @StartDate, 120);
    SET @EndDT   = CONVERT(DATETIME, @EndDate, 120);

    SELECT
      COUNT(*) AS Total,
      SUM(CASE WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 1 ELSE 0 END) AS Male,
      SUM(CASE WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 0 ELSE 1 END) AS Female
    FROM dbo.tblIPDAdmission a WITH (NOLOCK)
    INNER JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = a.ptIdxNo AND p.RegAtoll = @ForeignAtoll
    WHERE a.AdmitDate >= @StartDT AND a.AdmitDate < @EndDT
  `);

  return {
    opd: {
      total: Number(opdRes.recordset[0]?.Total || 0),
      male: Number(opdRes.recordset[0]?.Male || 0),
      female: Number(opdRes.recordset[0]?.Female || 0)
    },
    ipd: {
      total: Number(ipdRes.recordset[0]?.Total || 0),
      male: Number(ipdRes.recordset[0]?.Male || 0),
      female: Number(ipdRes.recordset[0]?.Female || 0)
    }
  };
}

function assertInvariants(label, report, raw) {
  assert.strictEqual(report.opdTotals.total, raw.opd.total, `${label}: OPD total mismatch`);
  assert.strictEqual(report.opdTotals.male, raw.opd.male, `${label}: OPD male mismatch`);
  assert.strictEqual(report.opdTotals.female, raw.opd.female, `${label}: OPD female mismatch`);
  assert.strictEqual(report.opdTotals.male + report.opdTotals.female, report.opdTotals.total, `${label}: OPD M+F != Total`);

  assert.strictEqual(report.ipdTotals.total, raw.ipd.total, `${label}: IPD total mismatch`);
  assert.strictEqual(report.ipdTotals.male, raw.ipd.male, `${label}: IPD male mismatch`);
  assert.strictEqual(report.ipdTotals.female, raw.ipd.female, `${label}: IPD female mismatch`);
  assert.strictEqual(report.ipdTotals.male + report.ipdTotals.female, report.ipdTotals.total, `${label}: IPD M+F != Total`);

  const opdSpecSum = report.opdSpecialties.reduce((s, x) => s + x.total, 0);
  const ipdSpecSum = report.ipdSpecialties.reduce((s, x) => s + x.total, 0);
  const natOpdSum = report.nationalities.reduce((s, x) => s + x.opdTotal, 0);
  const natIpdSum = report.nationalities.reduce((s, x) => s + x.ipdTotal, 0);

  assert.strictEqual(opdSpecSum, report.opdTotals.total, `${label}: OPD specialties sum mismatch`);
  assert.strictEqual(ipdSpecSum, report.ipdTotals.total, `${label}: IPD specialties sum mismatch`);
  assert.strictEqual(natOpdSum, report.opdTotals.total, `${label}: Nationality OPD sum mismatch`);
  assert.strictEqual(natIpdSum, report.ipdTotals.total, `${label}: Nationality IPD sum mismatch`);

  if (report.trendSeries.length > 0) {
    assert.strictEqual(
      report.trendSeries.reduce((s, x) => s + x.opdTotal, 0),
      report.opdTotals.total,
      `${label}: Trend OPD sum mismatch`
    );
    assert.strictEqual(
      report.trendSeries.reduce((s, x) => s + x.ipdTotal, 0),
      report.ipdTotals.total,
      `${label}: Trend IPD sum mismatch`
    );
  }

  console.log(
    `[PASS] ${label}: OPD=${report.opdTotals.total} (M=${report.opdTotals.male}, F=${report.opdTotals.female}) | IPD=${report.ipdTotals.total} (M=${report.ipdTotals.male}, F=${report.ipdTotals.female})`
  );
}

async function main() {
  const daily = await getForeignPatientReport({ mode: 'daily', date: '2026-12-30' }, true);
  assertInvariants('Daily 2026-12-30', daily, await getRawForeignCounts('2026-12-30 00:00:00', '2026-12-31 00:00:00'));

  const monthly = await getForeignPatientReport({ mode: 'monthly', year: 2026, month: 12 }, true);
  assertInvariants('Monthly Dec 2026', monthly, await getRawForeignCounts('2026-12-01 00:00:00', '2027-01-01 00:00:00'));

  const yearly = await getForeignPatientReport({ mode: 'yearly', year: 2026 }, true);
  assertInvariants('Yearly 2026', yearly, await getRawForeignCounts('2026-01-01 00:00:00', '2027-01-01 00:00:00'));

  const mappedOpdSpecs = yearly.opdSpecialties.filter((s) => s.total > 0 && s.key !== 'unmapped');
  assert(mappedOpdSpecs.length >= 5, `Expected at least 5 mapped OPD specialties, got ${mappedOpdSpecs.length}`);

  console.log('\n--- 2026 Foreign OPD by Specialty ---');
  console.table(
    yearly.opdSpecialties
      .filter((s) => s.total > 0)
      .map((s) => ({ Specialty: s.name, Male: s.male, Female: s.female, Total: s.total }))
  );

  console.log('\n--- 2026 Foreign IPD by Specialty ---');
  console.table(
    yearly.ipdSpecialties
      .filter((s) => s.total > 0)
      .map((s) => ({ Specialty: s.name, Male: s.male, Female: s.female, Total: s.total }))
  );

  console.log('\n--- Top 10 Nationalities (2026) ---');
  console.table(yearly.nationalities.slice(0, 10));

  const buf = await buildForeignWorkbookBuffer(yearly);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheetNames = wb.worksheets.map((w) => w.name);
  assert.deepStrictEqual(sheetNames, ['Foreign Summary', 'By Nationality', 'Trend']);
  console.log(`[PASS] Excel export verified (${buf.byteLength.toLocaleString()} bytes, sheets: ${sheetNames.join(', ')})`);

  await closePool();
}

main().catch(async (err) => {
  console.error('[FAIL]', err);
  await closePool().catch(() => {});
  process.exit(1);
});
