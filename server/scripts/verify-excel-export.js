import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import ExcelJS from 'exceljs';
import { closePool } from '../src/db.js';
import { getYearlyReport } from '../src/services/opdQueryService.js';
import { buildYearlyWorkbookBuffer } from '../src/services/excelExportService.js';
import { MONTH_NAMES } from '../src/constants.js';

async function main() {
  console.log('1. Building full 2026 Excel workbook from live HIS_V3_9 data...');
  const yr = await getYearlyReport(2026, true);
  const buf = await buildYearlyWorkbookBuffer(yr);

  const outPath = path.join(os.tmpdir(), 'OPD_Total_2026_verify.xlsx');
  fs.writeFileSync(outPath, Buffer.from(buf));
  console.log(`   Wrote ${outPath} (${buf.byteLength.toLocaleString()} bytes)`);

  console.log('2. Re-reading generated workbook with ExcelJS to verify structure & formulas...');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(outPath);

  const expectedSheets = [...MONTH_NAMES, 'Yearly'];
  const actualSheets = wb.worksheets.map((w) => w.name);
  assert.deepStrictEqual(actualSheets, expectedSheets, `Unexpected sheet list: ${actualSheets.join(', ')}`);

  // Verify Yearly sheet totals and all active departments
  const yearlyWs = wb.getWorksheet('Yearly');
  const yearlyTotalCell = yearlyWs.getCell('O2').value;
  assert.strictEqual(yearlyTotalCell.result, yr.totals.total, 'Yearly!O2 cached result mismatch');
  assert.strictEqual(yearlyTotalCell.formula, 'SUM(C2:N2)', 'Yearly!O2 formula mismatch');

  // Verify Physiotherapist, Psychiatrist, Speech are present in Yearly sheet
  const colALabels = [];
  for (let r = 5; r <= yearlyWs.rowCount; r += 21) {
    const v = yearlyWs.getCell(r, 1).value;
    if (v) colALabels.push(String(v));
  }
  for (const required of ['General Medicine', 'Physiotherapist', 'Psychiatrist', 'Speech']) {
    assert(colALabels.includes(required), `Yearly sheet missing department: ${required}`);
  }
  console.log(`   Yearly sheet contains all ${colALabels.length} departments:`, colALabels.join(', '));

  // Verify OCTOBER has NO AI->AJ column-shift bug and NO blank DAILY TOTAL formulas
  const octWs = wb.getWorksheet('OCTOBER');
  for (let dIdx = 0; dIdx < yr.departments.length; dIdx++) {
    const startRow = 5 + dIdx * 21;
    const totRow = startRow + 20;
    for (let day = 1; day <= 31; day++) {
      const cell = octWs.getCell(totRow, 2 + day);
      const col = cell.address.replace(/\d+/g, '');
      assert(cell.value && typeof cell.value === 'object' && cell.value.formula, `Blank DAILY TOTAL at OCTOBER!${cell.address}`);
      const expectedFormula = `SUM(${col}${startRow}:${col}${startRow + 19})`;
      assert.strictEqual(
        cell.value.formula,
        expectedFormula,
        `Formula mismatch at OCTOBER!${cell.address}: got ${cell.value.formula}, expected ${expectedFormula}`
      );
    }
  }
  console.log('   PASS: All OCTOBER DAILY TOTAL cells have exact column-aligned SUM formulas.');

  // Verify Yearly Monthly Report Adults F does NOT double-count 10-14 F (row 11)
  // Monthly Report rows 8..11 = Children (0-14), rows 12..17 = Adults (15+)
  const monthlyAdultFCell = yearlyWs.getCell(26, 18); // R26
  assert(
    monthlyAdultFCell.value?.formula?.includes('12:') && !monthlyAdultFCell.value?.formula?.includes('11:'),
    `Monthly Report Adults F formula should start at row 12, got: ${monthlyAdultFCell.value?.formula}`
  );
  console.log(`   PASS: Yearly Monthly Report Adults F formula = ${monthlyAdultFCell.value.formula} (no double-count!)`);

  fs.unlinkSync(outPath);
  console.log('\nPASS: Excel export integrity fully verified!');
}

main()
  .catch((err) => {
    console.error('FAIL:', err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
