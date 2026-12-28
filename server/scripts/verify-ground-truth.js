import assert from 'assert';
import { closePool } from '../src/db.js';
import { getDailyReport, getYearlyReport } from '../src/services/opdQueryService.js';

async function main() {
  console.log('1. Verifying Jan 15, 2026 against Total 2026.xlsx ground truth...');
  const jan15 = await getDailyReport('2026-01-15', true);

  assert.strictEqual(jan15.totals.total, 77, `Expected 77 total, got ${jan15.totals.total}`);
  assert.strictEqual(jan15.totals.male, 27, `Expected 27 male, got ${jan15.totals.male}`);
  assert.strictEqual(jan15.totals.female, 50, `Expected 50 female, got ${jan15.totals.female}`);
  assert.strictEqual(jan15.totals.childrenM, 5, `Expected 5 children M, got ${jan15.totals.childrenM}`);
  assert.strictEqual(jan15.totals.childrenF, 8, `Expected 8 children F, got ${jan15.totals.childrenF}`);
  assert.strictEqual(jan15.totals.adultsM, 22, `Expected 22 adults M, got ${jan15.totals.adultsM}`);
  assert.strictEqual(jan15.totals.adultsF, 42, `Expected 42 adults F, got ${jan15.totals.adultsF}`);
  assert.strictEqual(jan15.unmappedCount, 0, 'Expected 0 unmapped visits on Jan 15');

  const expectedDepts = {
    anaesthesiology: 0,
    general_surgery: 0,
    internal_medicine: 10,
    obgyn_anc: 5,
    obgyn_other: 6,
    paediatrics: 8,
    general_medicine: 24,
    dental: 4,
    scan: 5,
    ortho: 11,
    ophthalmologist: 4
  };
  const byKey = Object.fromEntries(jan15.departments.map((d) => [d.key, d.total]));
  for (const [k, exp] of Object.entries(expectedDepts)) {
    assert.strictEqual(byKey[k], exp, `Jan 15 ${k}: expected ${exp}, got ${byKey[k]}`);
  }
  console.log('   PASS: Jan 15, 2026 matches Total 2026.xlsx 100% identically across all departments, sex & age splits!');

  console.log('\n2. Verifying internal arithmetic invariants across full year 2026...');
  const yr = await getYearlyReport(2026, true);
  assert.strictEqual(
    yr.totals.total,
    yr.totals.male + yr.totals.female,
    'Total must equal Male + Female'
  );
  assert.strictEqual(
    yr.totals.total,
    yr.totals.childrenM + yr.totals.childrenF + yr.totals.adultsM + yr.totals.adultsF,
    'Total must equal Children + Adults (no 10-14 double counting)'
  );
  const sumDepts = yr.departments.reduce((s, d) => s + d.total, 0);
  assert.strictEqual(yr.totals.total, sumDepts, 'Total must equal sum of all departments');
  const sumMonths = yr.monthlySeries.reduce((s, m) => s + m.total, 0);
  assert.strictEqual(yr.totals.total, sumMonths, 'Total must equal sum of all 12 months');
  assert.strictEqual(yr.unmappedCount, 0, 'Zero unmapped visits in 2026');

  console.log('   2026 Department Breakdown (Live HIS_V3_9):');
  for (const d of yr.departments) {
    console.log(`     - ${d.name.padEnd(38)} : ${String(d.total).padStart(6)} (M=${d.male}, F=${d.female})`);
  }
  console.log(`   GRAND TOTAL: ${yr.totals.total} (M=${yr.totals.male}, F=${yr.totals.female})`);
  console.log('\nPASS: All ground-truth & reconciliation checks passed!');
}

main()
  .catch((err) => {
    console.error('FAIL:', err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
