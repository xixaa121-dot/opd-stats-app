import assert from 'assert';
import { closePool } from '../src/db.js';
import { getDailyReport, getMonthlyReport, getYearlyReport } from '../src/services/opdQueryService.js';

async function main() {
  console.log('1. Verifying 2026-12-29 Medical Officers (Consulted only, excluding Missed)...');
  const dec29 = await getDailyReport('2026-12-29', true);
  const dec29ByKey = Object.fromEntries(dec29.departments.map((d) => [d.key, d.total]));
  assert.strictEqual(
    dec29ByKey.general_medicine,
    19,
    `Expected 19 Consulted Medical Officer visits on 2026-12-29, got ${dec29ByKey.general_medicine}`
  );
  console.log(`   PASS: 2026-12-29 General Medicine (Medical Officer) = ${dec29ByKey.general_medicine} (Total day = ${dec29.totals.total})`);

  console.log('\n2. Verifying Jan 2026 total & Jan 15 OB/GYN ANC split against Total 2026.xlsx...');
  const jan = await getMonthlyReport(2026, 1, true);
  assert.strictEqual(jan.totals.total, 2458, `Expected Jan 2026 total = 2458, got ${jan.totals.total}`);
  const jan15 = await getDailyReport('2026-01-15', true);
  const jan15ByKey = Object.fromEntries(jan15.departments.map((d) => [d.key, d.total]));
  assert.strictEqual(jan15ByKey.obgyn_anc, 5, `Expected Jan 15 ANC = 5, got ${jan15ByKey.obgyn_anc}`);
  assert.strictEqual(jan15ByKey.obgyn_other, 6, `Expected Jan 15 Other Gynae = 6, got ${jan15ByKey.obgyn_other}`);
  console.log(`   PASS: Jan 2026 total = ${jan.totals.total} (matches Excel 2,458); Jan 15 OB/GYN = 5 ANC / 6 Other Gynae`);

  console.log('\n3. Verifying internal arithmetic invariants across full year 2026...');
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

  console.log('   2026 Department Breakdown (Consulted Only — qWaitingTokens CalledStatus=2):');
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
