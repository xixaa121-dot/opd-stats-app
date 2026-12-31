import assert from 'assert';
import { closePool } from '../src/db.js';
import { getDailyReport, getYearlyReport } from '../src/services/opdQueryService.js';

async function main() {
  console.log('1. Verifying 2026-12-28 (1 per patient/doctor/day; Scan=6, Physio=9, Total=99)...');
  const dec28 = await getDailyReport('2026-12-28', true);
  const dec28ByKey = Object.fromEntries(dec28.departments.map((d) => [d.key, d.total]));
  assert.strictEqual(dec28.totals.total, 99, `Expected 2026-12-28 total = 99, got ${dec28.totals.total}`);
  assert.strictEqual(dec28ByKey.scan, 6, `Expected 2026-12-28 Scan = 6, got ${dec28ByKey.scan}`);
  assert.strictEqual(dec28ByKey.physiotherapist, 9, `Expected 2026-12-28 Physiotherapist = 9, got ${dec28ByKey.physiotherapist}`);
  console.log(`   PASS: 2026-12-28 Total = ${dec28.totals.total} (Scan=${dec28ByKey.scan}, Physio=${dec28ByKey.physiotherapist})`);

  console.log('\n2. Verifying 2026-12-29 (Medical Officers=19, Total>=80 including multi-doctor visits)...');
  const dec29 = await getDailyReport('2026-12-29', true);
  const dec29ByKey = Object.fromEntries(dec29.departments.map((d) => [d.key, d.total]));
  assert.strictEqual(dec29ByKey.general_medicine, 19, `Expected 19 Medical Officers on 2026-12-29, got ${dec29ByKey.general_medicine}`);
  assert(dec29.totals.total >= 80, `Expected 2026-12-29 total >= 80, got ${dec29.totals.total}`);
  console.log(`   PASS: 2026-12-29 Medical Officers = ${dec29ByKey.general_medicine}, Total = ${dec29.totals.total}`);

  console.log('\n3. Verifying missing CaseDetail notifications on Dec 28, Dec 29, and Dec 30...');
  const dec30 = await getDailyReport('2026-12-30', true);
  const dec30MissingHospNos = dec30.missingCaseEntries.map((x) => x.hospNo);
  assert(dec30MissingHospNos.includes(9768), 'Expected HospNo 9768 in Dec 30 missingCaseEntries');
  assert(dec30MissingHospNos.includes(2818), 'Expected HospNo 2818 in Dec 30 missingCaseEntries');
  console.log(`   PASS: Dec 28 missing=${dec28.missingCaseEntries.length}, Dec 29 missing=${dec29.missingCaseEntries.length}, Dec 30 missing=${dec30.missingCaseEntries.length} (includes HospNo 9768 & 2818)`);
  for (const m of dec30.missingCaseEntries) {
    console.log(`     - Token #${m.tokenNo} | HospNo ${m.hospNo} (${m.patientName}) | ${m.doctorName} [${m.departmentName}]`);
  }

  console.log('\n4. Verifying Jan 15, 2026 OB/GYN ANC split (5 ANC / 6 Other Gynae)...');
  const jan15 = await getDailyReport('2026-01-15', true);
  const jan15ByKey = Object.fromEntries(jan15.departments.map((d) => [d.key, d.total]));
  assert.strictEqual(jan15ByKey.obgyn_anc, 5, `Expected Jan 15 ANC = 5, got ${jan15ByKey.obgyn_anc}`);
  assert.strictEqual(jan15ByKey.obgyn_other, 6, `Expected Jan 15 Other Gynae = 6, got ${jan15ByKey.obgyn_other}`);
  console.log('   PASS: Jan 15 OB/GYN = 5 ANC / 6 Other Gynae');

  console.log('\n4. Verifying internal arithmetic invariants across full year 2026...');
  const yr = await getYearlyReport(2026, true);
  assert.strictEqual(yr.totals.total, yr.totals.male + yr.totals.female, 'Total must equal Male + Female');
  assert.strictEqual(
    yr.totals.total,
    yr.totals.childrenM + yr.totals.childrenF + yr.totals.adultsM + yr.totals.adultsF,
    'Total must equal Children + Adults'
  );
  const sumDepts = yr.departments.reduce((s, d) => s + d.total, 0);
  assert.strictEqual(yr.totals.total, sumDepts, 'Total must equal sum of all departments');
  const sumMonths = yr.monthlySeries.reduce((s, m) => s + m.total, 0);
  assert.strictEqual(yr.totals.total, sumMonths, 'Total must equal sum of all 12 months');
  assert.strictEqual(yr.unmappedCount, 0, 'Zero unmapped visits in 2026');

  console.log(`   GRAND TOTAL 2026 (Consulted, distinct patient/doctor/day): ${yr.totals.total} (M=${yr.totals.male}, F=${yr.totals.female})`);
  console.log('\nPASS: All ground-truth & reconciliation checks passed!');
}

main()
  .catch((err) => {
    console.error('FAIL:', err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
