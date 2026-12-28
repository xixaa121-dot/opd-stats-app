import { closePool, getHealthInfo } from '../src/db.js';
import { getYearlyReport } from '../src/services/opdQueryService.js';

async function main() {
  console.log('1. Testing read-only connection to HIS_V3_9...');
  const t0 = Date.now();
  const health = await getHealthInfo();
  console.log('   Connected:', health.database, 'on', `${health.server}:${health.port}`);
  console.log('   SQL Version:', health.sqlVersion);
  console.log('   Cases:', health.totalCases, '| Years:', health.availableYears.join(', '));
  console.log(`   Health check took ${Date.now() - t0} ms`);

  console.log('\n2. Testing full-year 2026 query performance...');
  const t1 = Date.now();
  const yr = await getYearlyReport(2026, true);
  const elapsed = Date.now() - t1;
  console.log(`   Full-year 2026 query completed in ${elapsed} ms`);
  console.log(`   Total 2026 visits: ${yr.totals.total} (M=${yr.totals.male}, F=${yr.totals.female})`);
  console.log(`   Active departments: ${yr.departments.filter((d) => d.total > 0).length}, Unmapped: ${yr.unmappedCount}`);

  if (yr.unmappedCount > 0) {
    throw new Error(`Found ${yr.unmappedCount} unmapped visits in 2026!`);
  }
  console.log('\nPASS: DB connectivity & performance verified.');
}

main()
  .catch((err) => {
    console.error('FAIL:', err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
