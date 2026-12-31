import assert from 'assert';
import ExcelJS from 'exceljs';
import { closePool, getPool, sql } from '../src/db.js';
import { getIpdAdmissionReport } from '../src/services/ipdQueryService.js';
import { buildIpdWorkbookBuffer } from '../src/services/ipdExcelExportService.js';

async function getRawCount(startSql, endSql) {
  const pool = await getPool();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startSql);
  req.input('EndDate', sql.VarChar(25), endSql);
  const res = await req.query(`
    SELECT
      COUNT(*) AS Total,
      SUM(CASE WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 1 ELSE 0 END) AS Male,
      SUM(CASE WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 0 ELSE 1 END) AS Female
    FROM dbo.tblIPDAdmission a WITH (NOLOCK)
    LEFT JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = a.ptIdxNo
    WHERE a.AdmitDate >= CONVERT(DATETIME, @StartDate, 120)
      AND a.AdmitDate < CONVERT(DATETIME, @EndDate, 120)
  `);
  return {
    total: Number(res.recordset[0]?.Total || 0),
    male: Number(res.recordset[0]?.Male || 0),
    female: Number(res.recordset[0]?.Female || 0)
  };
}

function assertReportInvariants(label, report, raw) {
  const ageM = report.ageGroupSummary.reduce((s, r) => s + r.male, 0);
  const ageF = report.ageGroupSummary.reduce((s, r) => s + r.female, 0);
  const ageT = report.ageGroupSummary.reduce((s, r) => s + r.total, 0);

  const specM = report.specialties.reduce((s, r) => s + r.male, 0);
  const specF = report.specialties.reduce((s, r) => s + r.female, 0);
  const specT = report.specialties.reduce((s, r) => s + r.total, 0);

  const wardT = report.wards.reduce((s, r) => s + r.total, 0);
  const outcomeT = report.outcomes.reduce((s, r) => s + r.total, 0);
  const docT = report.doctors.reduce((s, r) => s + r.total, 0);

  const childAdultTotal =
    report.totals.childrenM + report.totals.childrenF + report.totals.adultsM + report.totals.adultsF;

  assert.strictEqual(report.totals.total, raw.total, `${label}: total mismatch vs raw SQL`);
  assert.strictEqual(report.totals.male, raw.male, `${label}: male mismatch vs raw SQL`);
  assert.strictEqual(report.totals.female, raw.female, `${label}: female mismatch vs raw SQL`);
  assert.strictEqual(report.totals.male + report.totals.female, report.totals.total, `${label}: M+F != Total`);
  assert.strictEqual(childAdultTotal, report.totals.total, `${label}: Children+Adults != Total`);

  assert.strictEqual(ageM, report.totals.male, `${label}: Age group M mismatch`);
  assert.strictEqual(ageF, report.totals.female, `${label}: Age group F mismatch`);
  assert.strictEqual(ageT, report.totals.total, `${label}: Age group Total mismatch`);

  assert.strictEqual(specM, report.totals.male, `${label}: Specialty M mismatch`);
  assert.strictEqual(specF, report.totals.female, `${label}: Specialty F mismatch`);
  assert.strictEqual(specT, report.totals.total, `${label}: Specialty Total mismatch`);

  assert.strictEqual(wardT, report.totals.total, `${label}: Ward Total mismatch`);
  assert.strictEqual(outcomeT, report.totals.total, `${label}: Outcome Total mismatch`);
  assert.strictEqual(docT, report.totals.total, `${label}: Doctor Total mismatch`);

  if (report.trendSeries.length > 0) {
    const trendT = report.trendSeries.reduce((s, p) => s + p.total, 0);
    assert.strictEqual(trendT, report.totals.total, `${label}: Trend Total mismatch`);
  }

  console.log(
    `[PASS] ${label}: Total=${report.totals.total} (M=${report.totals.male}, F=${report.totals.female}, Children=${
      report.totals.childrenM + report.totals.childrenF
    }, Adults=${report.totals.adultsM + report.totals.adultsF})`
  );
}

async function main() {
  const daily = await getIpdAdmissionReport({ mode: 'daily', date: '2026-12-28' }, true);
  const rawDaily = await getRawCount('2026-12-28 00:00:00', '2026-12-29 00:00:00');
  assertReportInvariants('Daily 2026-12-28', daily, rawDaily);

  const monthly = await getIpdAdmissionReport({ mode: 'monthly', year: 2026, month: 12 }, true);
  const rawMonthly = await getRawCount('2026-12-01 00:00:00', '2027-01-01 00:00:00');
  assertReportInvariants('Monthly Dec 2026', monthly, rawMonthly);

  const yearly = await getIpdAdmissionReport({ mode: 'yearly', year: 2026 }, true);
  const rawYearly = await getRawCount('2026-01-01 00:00:00', '2027-01-01 00:00:00');
  assertReportInvariants('Yearly 2026', yearly, rawYearly);

  const range = await getIpdAdmissionReport(
    { mode: 'range', startDate: '2026-10-01', endDate: '2026-12-31' },
    true
  );
  const rawRange = await getRawCount('2026-10-01 00:00:00', '2027-01-01 00:00:00');
  assertReportInvariants('Range Q4 2026', range, rawRange);

  console.log('\n--- 2026 Admissions by Age Group ---');
  console.table(yearly.ageGroupSummary.map((r) => ({ AgeGroup: r.label, Male: r.male, Female: r.female, Total: r.total })));

  console.log('\n--- 2026 Admissions Under Specialty ---');
  console.table(
    yearly.specialties
      .filter((s) => s.total > 0)
      .map((s) => ({ Specialty: s.name, Male: s.male, Female: s.female, Total: s.total }))
  );

  // Verify Excel Export workbook
  const buf = await buildIpdWorkbookBuffer(yearly);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const sheetNames = wb.worksheets.map((w) => w.name);
  assert.deepStrictEqual(sheetNames, ['Admission Summary', 'Specialty x Age', 'Ward & Outcomes', 'Trend']);
  console.log(`[PASS] Excel export verified (${buf.byteLength.toLocaleString()} bytes, sheets: ${sheetNames.join(', ')})`);

  await closePool();
}

main().catch(async (err) => {
  console.error('[FAIL]', err);
  await closePool().catch(() => {});
  process.exit(1);
});
