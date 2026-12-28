import ExcelJS from 'exceljs';
import { AGE_BANDS, MONTH_FULL, MONTH_NAMES, MONTH_SHORT } from '../constants.js';

function colLetter(n) {
  let s = '';
  let num = n;
  while (num > 0) {
    const m = (num - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    num = Math.floor((num - 1) / 26);
  }
  return s;
}

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin', color: { argb: 'FFBFBFBF' } }
};

function styleCell(cell, { fill, bold = false, fontColor = 'FF111827', align = 'center', size = 9, wrap = false, numFmt } = {}) {
  cell.font = { name: 'Calibri', size, bold, color: { argb: fontColor } };
  cell.alignment = { horizontal: align, vertical: 'middle', wrapText: wrap };
  cell.border = THIN_BORDER;
  if (fill) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
  }
  if (numFmt) cell.numFmt = numFmt;
}

/**
 * Builds one monthly worksheet (JAN..DECEMBER) with zero formula bugs
 * and a dynamic right-hand Daily Report panel covering all active departments.
 */
function buildMonthlySheet(wb, { year, month, daysInMonth, departments, deptDayData }) {
  const sheetName = MONTH_NAMES[month - 1];
  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }]
  });

  const firstDayColIdx = 3; // C
  const lastDayColIdx = firstDayColIdx + daysInMonth - 1;
  const totalColIdx = lastDayColIdx + 1;
  const firstDayCol = colLetter(firstDayColIdx);
  const lastDayCol = colLetter(lastDayColIdx);
  const totalCol = colLetter(totalColIdx);

  // Column widths
  ws.getColumn(1).width = 24;
  ws.getColumn(2).width = 43;
  for (let c = firstDayColIdx; c <= lastDayColIdx; c++) {
    ws.getColumn(c).width = 4.6;
  }
  ws.getColumn(totalColIdx).width = 8.5;

  // Row 1 header
  ws.getCell(1, 1).value = year;
  styleCell(ws.getCell(1, 1), { fill: 'FFC6D9F1', bold: true, size: 11 });
  ws.getCell(1, 2).value = `${MONTH_SHORT[month - 1]}/${year}`;
  styleCell(ws.getCell(1, 2), { fill: 'FFC6D9F1', bold: true, size: 11, align: 'left' });

  for (let d = 1; d <= daysInMonth; d++) {
    const cell = ws.getCell(1, firstDayColIdx + d - 1);
    cell.value = d;
    styleCell(cell, { fill: 'FFC6D9F1', bold: true });
  }
  ws.getCell(1, totalColIdx).value = 'Total';
  styleCell(ws.getCell(1, totalColIdx), { fill: 'FF8EB4E3', bold: true });

  // Precompute day totals (M/F/Total) and list of M/F row indices for formulas
  const maleRowNums = [];
  const femaleRowNums = [];
  const dayM = Array(daysInMonth).fill(0);
  const dayF = Array(daysInMonth).fill(0);

  departments.forEach((dept, deptIdx) => {
    const startRow = 5 + deptIdx * 21;
    const bandDays = deptDayData[dept.key] || {};
    AGE_BANDS.forEach((b, bIdx) => {
      const mRow = startRow + bIdx * 2;
      const fRow = mRow + 1;
      maleRowNums.push(mRow);
      femaleRowNums.push(fRow);
      const mArr = bandDays[b.key]?.M || [];
      const fArr = bandDays[b.key]?.F || [];
      for (let d = 0; d < daysInMonth; d++) {
        dayM[d] += mArr[d] || 0;
        dayF[d] += fArr[d] || 0;
      }
    });
  });

  const totalM = dayM.reduce((a, b) => a + b, 0);
  const totalF = dayF.reduce((a, b) => a + b, 0);
  const totalAll = totalM + totalF;

  // Rows 2-4: Top Totals (100% formula-driven)
  ws.mergeCells('A2:A4');
  ws.getCell('A2').value = 'Total';
  styleCell(ws.getCell('A2'), { fill: 'FFC6D9F1', bold: true, size: 10 });

  ws.getCell('B2').value = 'TOTAL NO OF PATIENTS';
  ws.getCell('B3').value = 'TOTAL NO OF MALES';
  ws.getCell('B4').value = 'TOTAL NO OF FEMALES';
  styleCell(ws.getCell('B2'), { fill: 'FFC6D9F1', bold: true, align: 'left' });
  styleCell(ws.getCell('B3'), { fill: 'FFDCE6F2', bold: true, align: 'left' });
  styleCell(ws.getCell('B4'), { fill: 'FFC6D9F1', bold: true, align: 'left' });

  for (let d = 0; d < daysInMonth; d++) {
    const colIdx = firstDayColIdx + d;
    const col = colLetter(colIdx);
    const mRefs = maleRowNums.map((r) => `${col}${r}`).join('+');
    const fRefs = femaleRowNums.map((r) => `${col}${r}`).join('+');

    ws.getCell(2, colIdx).value = { formula: `${col}3+${col}4`, result: dayM[d] + dayF[d] };
    ws.getCell(3, colIdx).value = { formula: mRefs || '0', result: dayM[d] };
    ws.getCell(4, colIdx).value = { formula: fRefs || '0', result: dayF[d] };

    styleCell(ws.getCell(2, colIdx), { fill: 'FFC6D9F1', bold: true, numFmt: '#,##0' });
    styleCell(ws.getCell(3, colIdx), { fill: 'FFDCE6F2', numFmt: '#,##0' });
    styleCell(ws.getCell(4, colIdx), { fill: 'FFC6D9F1', numFmt: '#,##0' });
  }

  ws.getCell(2, totalColIdx).value = { formula: `SUM(${firstDayCol}2:${lastDayCol}2)`, result: totalAll };
  ws.getCell(3, totalColIdx).value = { formula: `SUM(${firstDayCol}3:${lastDayCol}3)`, result: totalM };
  ws.getCell(4, totalColIdx).value = { formula: `SUM(${firstDayCol}4:${lastDayCol}4)`, result: totalF };
  styleCell(ws.getCell(2, totalColIdx), { fill: 'FF8EB4E3', bold: true, numFmt: '#,##0' });
  styleCell(ws.getCell(3, totalColIdx), { fill: 'FFC6D9F1', bold: true, numFmt: '#,##0' });
  styleCell(ws.getCell(4, totalColIdx), { fill: 'FF8EB4E3', bold: true, numFmt: '#,##0' });

  // Department Blocks (Rows 5+)
  departments.forEach((dept, deptIdx) => {
    const startRow = 5 + deptIdx * 21;
    const totRow = startRow + 20;
    const headerFill = dept.excelHeaderFill || 'FF8EB4E3';
    const altFill = dept.excelAltFill || 'FFC6D9F1';
    const bandDays = deptDayData[dept.key] || {};

    ws.mergeCells(startRow, 1, totRow, 1);
    const deptCell = ws.getCell(startRow, 1);
    deptCell.value = dept.name;
    styleCell(deptCell, { fill: headerFill, bold: true, size: 9, wrap: true });

    const deptDayTotals = Array(daysInMonth).fill(0);

    AGE_BANDS.forEach((b, bIdx) => {
      const mRow = startRow + bIdx * 2;
      const fRow = mRow + 1;
      const mArr = bandDays[b.key]?.M || [];
      const fArr = bandDays[b.key]?.F || [];

      ws.getCell(mRow, 2).value = `${b.excelLabel}  M`;
      ws.getCell(fRow, 2).value = `${b.excelLabel}  F`;
      styleCell(ws.getCell(mRow, 2), { fill: headerFill, align: 'left', size: 8 });
      styleCell(ws.getCell(fRow, 2), { fill: altFill, align: 'left', size: 8 });

      let mSum = 0;
      let fSum = 0;
      for (let d = 0; d < daysInMonth; d++) {
        const colIdx = firstDayColIdx + d;
        const mv = mArr[d] || 0;
        const fv = fArr[d] || 0;
        mSum += mv;
        fSum += fv;
        deptDayTotals[d] += mv + fv;

        const mCell = ws.getCell(mRow, colIdx);
        const fCell = ws.getCell(fRow, colIdx);
        if (mv > 0) mCell.value = mv;
        if (fv > 0) fCell.value = fv;
        styleCell(mCell, { fill: mv > 0 ? headerFill : undefined, numFmt: '#,##0' });
        styleCell(fCell, { fill: fv > 0 ? altFill : undefined, numFmt: '#,##0' });
      }

      ws.getCell(mRow, totalColIdx).value = { formula: `SUM(${firstDayCol}${mRow}:${lastDayCol}${mRow})`, result: mSum };
      ws.getCell(fRow, totalColIdx).value = { formula: `SUM(${firstDayCol}${fRow}:${lastDayCol}${fRow})`, result: fSum };
      styleCell(ws.getCell(mRow, totalColIdx), { fill: headerFill, bold: true, numFmt: '#,##0' });
      styleCell(ws.getCell(fRow, totalColIdx), { fill: altFill, bold: true, numFmt: '#,##0' });
    });

    // DAILY TOTAL row
    ws.getCell(totRow, 2).value = 'DAILY TOTAL';
    styleCell(ws.getCell(totRow, 2), { fill: headerFill, bold: true, align: 'left' });

    let deptGrand = 0;
    for (let d = 0; d < daysInMonth; d++) {
      const colIdx = firstDayColIdx + d;
      const col = colLetter(colIdx);
      deptGrand += deptDayTotals[d];
      ws.getCell(totRow, colIdx).value = {
        formula: `SUM(${col}${startRow}:${col}${startRow + 19})`,
        result: deptDayTotals[d]
      };
      styleCell(ws.getCell(totRow, colIdx), { fill: headerFill, bold: true, numFmt: '#,##0' });
    }
    ws.getCell(totRow, totalColIdx).value = {
      formula: `SUM(${firstDayCol}${totRow}:${lastDayCol}${totRow})`,
      result: deptGrand
    };
    styleCell(ws.getCell(totRow, totalColIdx), { fill: headerFill, bold: true, numFmt: '#,##0' });
  });

  // Right-hand Daily Report Panel
  let defaultDay = 1;
  for (let d = daysInMonth; d >= 1; d--) {
    if (dayM[d - 1] + dayF[d - 1] > 0) {
      defaultDay = d;
      break;
    }
  }

  const pStart = totalColIdx + 2; // 1 blank spacer column
  const labelCol = pStart;
  const valCol = pStart + 1;
  const firstDeptPanelCol = pStart + 2;

  ws.getColumn(pStart - 1).width = 3;
  ws.getColumn(labelCol).width = 38;
  ws.getColumn(valCol).width = 9;

  // Title bar
  const titleEndCol = firstDeptPanelCol + departments.length * 2 + 1;
  ws.mergeCells(2, labelCol, 2, labelCol + 1);
  ws.getCell(2, labelCol).value = 'Daily Report of';
  styleCell(ws.getCell(2, labelCol), { fill: 'FF1E3A5F', fontColor: 'FFFFFFFF', bold: true, size: 11 });

  const selectorCellRef = `${colLetter(firstDeptPanelCol)}2`;
  const selCell = ws.getCell(2, firstDeptPanelCol);
  selCell.value = defaultDay;
  styleCell(selCell, { fill: 'FFFFF2CC', bold: true, size: 11 });

  ws.mergeCells(2, firstDeptPanelCol + 1, 2, firstDeptPanelCol + 3);
  ws.getCell(2, firstDeptPanelCol + 1).value = `${MONTH_SHORT[month - 1]}/${String(year).slice(-2)} (Change day # in yellow cell)`;
  styleCell(ws.getCell(2, firstDeptPanelCol + 1), { fill: 'FFE2E8F0', bold: true, align: 'left', size: 9 });

  // Department headers (Row 4..6 merged per dept) + M/F row (Row 7)
  const totalPanelMColIdx = firstDeptPanelCol + departments.length * 2;
  const totalPanelFColIdx = totalPanelMColIdx + 1;
  const totalPanelMCol = colLetter(totalPanelMColIdx);
  const totalPanelFCol = colLetter(totalPanelFColIdx);

  departments.forEach((dept, idx) => {
    const mCol = firstDeptPanelCol + idx * 2;
    const fCol = mCol + 1;
    ws.getColumn(mCol).width = 5.5;
    ws.getColumn(fCol).width = 5.5;
    ws.mergeCells(4, mCol, 6, fCol);
    ws.getCell(4, mCol).value = dept.shortName || dept.name;
    styleCell(ws.getCell(4, mCol), { fill: dept.excelHeaderFill || 'FFD9E1F2', bold: true, wrap: true, size: 8 });
    ws.getCell(7, mCol).value = 'M';
    ws.getCell(7, fCol).value = 'F';
    styleCell(ws.getCell(7, mCol), { fill: 'FFE2E8F0', bold: true });
    styleCell(ws.getCell(7, fCol), { fill: 'FFE2E8F0', bold: true });
  });

  ws.getColumn(totalPanelMColIdx).width = 6.5;
  ws.getColumn(totalPanelFColIdx).width = 6.5;
  ws.mergeCells(4, totalPanelMColIdx, 6, totalPanelFColIdx);
  ws.getCell(4, totalPanelMColIdx).value = 'Total Patients';
  styleCell(ws.getCell(4, totalPanelMColIdx), { fill: 'FFA6A6A6', bold: true, wrap: true, size: 9 });
  ws.getCell(7, totalPanelMColIdx).value = 'M';
  ws.getCell(7, totalPanelFColIdx).value = 'F';
  styleCell(ws.getCell(7, totalPanelMColIdx), { fill: 'FFA6A6A6', bold: true });
  styleCell(ws.getCell(7, totalPanelFColIdx), { fill: 'FFA6A6A6', bold: true });

  // Rows 8..17 = 10 age bands
  const defaultDayIdx = defaultDay - 1;
  let defChildM = 0, defChildF = 0, defAdultM = 0, defAdultF = 0;

  AGE_BANDS.forEach((b, bIdx) => {
    const panelRow = 8 + bIdx;
    ws.getCell(panelRow, labelCol).value = b.excelLabel;
    styleCell(ws.getCell(panelRow, labelCol), { fill: bIdx % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF', align: 'left', size: 8 });
    styleCell(ws.getCell(panelRow, valCol), { fill: 'FFF1F5F9' });

    const mSumTerms = [];
    const fSumTerms = [];
    let rowMTotal = 0;
    let rowFTotal = 0;

    departments.forEach((dept, dIdx) => {
      const mColIdx = firstDeptPanelCol + dIdx * 2;
      const fColIdx = mColIdx + 1;
      const srcStartRow = 5 + dIdx * 21;
      const srcMRow = srcStartRow + bIdx * 2;
      const srcFRow = srcMRow + 1;

      const mv = (deptDayData[dept.key]?.[b.key]?.M?.[defaultDayIdx]) || 0;
      const fv = (deptDayData[dept.key]?.[b.key]?.F?.[defaultDayIdx]) || 0;
      rowMTotal += mv;
      rowFTotal += fv;

      ws.getCell(panelRow, mColIdx).value = {
        formula: `INDEX($${firstDayCol}$${srcMRow}:$${lastDayCol}$${srcMRow},1,$${selectorCellRef})`,
        result: mv
      };
      ws.getCell(panelRow, fColIdx).value = {
        formula: `INDEX($${firstDayCol}$${srcFRow}:$${lastDayCol}$${srcFRow},1,$${selectorCellRef})`,
        result: fv
      };
      styleCell(ws.getCell(panelRow, mColIdx), { numFmt: '#,##0' });
      styleCell(ws.getCell(panelRow, fColIdx), { numFmt: '#,##0' });

      mSumTerms.push(`${colLetter(mColIdx)}${panelRow}`);
      fSumTerms.push(`${colLetter(fColIdx)}${panelRow}`);
    });

    if (b.isChild) {
      defChildM += rowMTotal;
      defChildF += rowFTotal;
    } else {
      defAdultM += rowMTotal;
      defAdultF += rowFTotal;
    }

    ws.getCell(panelRow, totalPanelMColIdx).value = { formula: mSumTerms.join('+') || '0', result: rowMTotal };
    ws.getCell(panelRow, totalPanelFColIdx).value = { formula: fSumTerms.join('+') || '0', result: rowFTotal };
    styleCell(ws.getCell(panelRow, totalPanelMColIdx), { fill: 'FFD9D9D9', bold: true, numFmt: '#,##0' });
    styleCell(ws.getCell(panelRow, totalPanelFColIdx), { fill: 'FFD9D9D9', bold: true, numFmt: '#,##0' });
  });

  // Row 18: Department Totals in Daily Report Panel
  ws.getCell(18, labelCol).value = 'TOTAL NO OF PATIENTS:';
  styleCell(ws.getCell(18, labelCol), { fill: 'FFA6A6A6', bold: true, align: 'left' });
  styleCell(ws.getCell(18, valCol), { fill: 'FFA6A6A6' });

  departments.forEach((dept, dIdx) => {
    const mColIdx = firstDeptPanelCol + dIdx * 2;
    const fColIdx = mColIdx + 1;
    const mCol = colLetter(mColIdx);
    const fCol = colLetter(fColIdx);
    let dTot = 0;
    for (const b of AGE_BANDS) {
      dTot += (deptDayData[dept.key]?.[b.key]?.M?.[defaultDayIdx] || 0);
      dTot += (deptDayData[dept.key]?.[b.key]?.F?.[defaultDayIdx] || 0);
    }
    ws.mergeCells(18, mColIdx, 18, fColIdx);
    ws.getCell(18, mColIdx).value = {
      formula: `SUM(${mCol}8:${fCol}17)`,
      result: dTot
    };
    styleCell(ws.getCell(18, mColIdx), { fill: 'FFA6A6A6', bold: true, numFmt: '#,##0' });
  });

  ws.mergeCells(18, totalPanelMColIdx, 18, totalPanelFColIdx);
  ws.getCell(18, totalPanelMColIdx).value = {
    formula: `SUM(${totalPanelMCol}8:${totalPanelFCol}17)`,
    result: dayM[defaultDayIdx] + dayF[defaultDayIdx]
  };
  styleCell(ws.getCell(18, totalPanelMColIdx), { fill: 'FFA6A6A6', bold: true, numFmt: '#,##0' });

  // KPI block in Rows 20..26 under Daily Report (cleanly below, no overlap!)
  const kpiRows = [
    ['TOTAL NO OF PATIENTS', `=${totalPanelMCol}18`, dayM[defaultDayIdx] + dayF[defaultDayIdx]],
    ['TOTAL NO OF MALES', `=SUM(${totalPanelMCol}8:${totalPanelMCol}17)`, dayM[defaultDayIdx]],
    ['TOTAL NO OF FEMALES', `=SUM(${totalPanelFCol}8:${totalPanelFCol}17)`, dayF[defaultDayIdx]],
    ['TOTAL NO OF CHILDREN BELOW 14YS M', `=SUM(${totalPanelMCol}8:${totalPanelMCol}11)`, defChildM],
    ['TOTAL NO OF CHILDREN BELOW 14YS F', `=SUM(${totalPanelFCol}8:${totalPanelFCol}11)`, defChildF],
    ['TOTAL NO OF ADULTS ABOVE 14YS M', `=SUM(${totalPanelMCol}12:${totalPanelMCol}17)`, defAdultM],
    ['TOTAL NO OF ADULTS ABOVE 14YS F', `=SUM(${totalPanelFCol}12:${totalPanelFCol}17)`, defAdultF]
  ];
  kpiRows.forEach(([lbl, formula, res], idx) => {
    const r = 20 + idx;
    ws.getCell(r, labelCol).value = lbl;
    ws.getCell(r, valCol).value = { formula: formula.slice(1), result: res };
    const fill = idx === 0 ? 'FFC6D9F1' : idx <= 2 ? 'FFE2E8F0' : 'FFF8FAFC';
    styleCell(ws.getCell(r, labelCol), { fill, bold: idx <= 2, align: 'left', size: 9 });
    styleCell(ws.getCell(r, valCol), { fill, bold: true, numFmt: '#,##0', size: 9 });
  });

  // Page setup for clean A4 landscape printing
  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0
  };

  return { sheetName, totalCol };
}

/**
 * Builds the Yearly consolidation worksheet referencing all 12 monthly sheets
 * across ALL active departments, with both Monthly Report and Yearly Report panels.
 */
function buildYearlySheet(wb, { year, departments, yearlyData, monthSheetRefs }) {
  const ws = wb.addWorksheet('Yearly', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }]
  });

  const firstMonthColIdx = 3; // C = JAN
  const lastMonthColIdx = 14; // N = DEC
  const totalColIdx = 15;     // O = Total
  const firstMonthCol = colLetter(firstMonthColIdx);
  const lastMonthCol = colLetter(lastMonthColIdx);
  const totalCol = colLetter(totalColIdx);

  ws.getColumn(1).width = 24;
  ws.getColumn(2).width = 43;
  for (let c = firstMonthColIdx; c <= lastMonthColIdx; c++) ws.getColumn(c).width = 7.5;
  ws.getColumn(totalColIdx).width = 10;

  ws.getCell(1, 1).value = 'Yearly';
  ws.getCell(1, 2).value = year;
  styleCell(ws.getCell(1, 1), { fill: 'FFC6D9F1', bold: true, size: 11 });
  styleCell(ws.getCell(1, 2), { fill: 'FFC6D9F1', bold: true, size: 11, align: 'left' });

  MONTH_SHORT.forEach((mLabel, idx) => {
    const cell = ws.getCell(1, firstMonthColIdx + idx);
    cell.value = mLabel;
    styleCell(cell, { fill: 'FFC6D9F1', bold: true });
  });
  ws.getCell(1, totalColIdx).value = 'Total';
  styleCell(ws.getCell(1, totalColIdx), { fill: 'FF8EB4E3', bold: true });

  // Rows 2-4
  ws.mergeCells('A2:A4');
  ws.getCell('A2').value = 'Total';
  styleCell(ws.getCell('A2'), { fill: 'FFC6D9F1', bold: true, size: 10 });
  ws.getCell('B2').value = 'TOTAL NO OF PATIENTS';
  ws.getCell('B3').value = 'TOTAL NO OF MALES';
  ws.getCell('B4').value = 'TOTAL NO OF FEMALES';
  styleCell(ws.getCell('B2'), { fill: 'FFC6D9F1', bold: true, align: 'left' });
  styleCell(ws.getCell('B3'), { fill: 'FFDCE6F2', bold: true, align: 'left' });
  styleCell(ws.getCell('B4'), { fill: 'FFC6D9F1', bold: true, align: 'left' });

  for (let m = 0; m < 12; m++) {
    const colIdx = firstMonthColIdx + m;
    const col = colLetter(colIdx);
    const ref = monthSheetRefs[m];
    const ms = yearlyData.monthlySeries[m];

    ws.getCell(2, colIdx).value = { formula: `SUM(${col}3:${col}4)`, result: ms.total };
    ws.getCell(3, colIdx).value = { formula: `${ref.sheetName}!${ref.totalCol}3`, result: ms.male };
    ws.getCell(4, colIdx).value = { formula: `${ref.sheetName}!${ref.totalCol}4`, result: ms.female };
    styleCell(ws.getCell(2, colIdx), { fill: 'FFC6D9F1', bold: true, numFmt: '#,##0' });
    styleCell(ws.getCell(3, colIdx), { fill: 'FFDCE6F2', numFmt: '#,##0' });
    styleCell(ws.getCell(4, colIdx), { fill: 'FFC6D9F1', numFmt: '#,##0' });
  }

  ws.getCell(2, totalColIdx).value = { formula: `SUM(${firstMonthCol}2:${lastMonthCol}2)`, result: yearlyData.totals.total };
  ws.getCell(3, totalColIdx).value = { formula: `SUM(${firstMonthCol}3:${lastMonthCol}3)`, result: yearlyData.totals.male };
  ws.getCell(4, totalColIdx).value = { formula: `SUM(${firstMonthCol}4:${lastMonthCol}4)`, result: yearlyData.totals.female };
  styleCell(ws.getCell(2, totalColIdx), { fill: 'FF8EB4E3', bold: true, numFmt: '#,##0' });
  styleCell(ws.getCell(3, totalColIdx), { fill: 'FFC6D9F1', bold: true, numFmt: '#,##0' });
  styleCell(ws.getCell(4, totalColIdx), { fill: 'FF8EB4E3', bold: true, numFmt: '#,##0' });

  // Department Blocks (ALL active departments)
  const deptMonthlyByKey = Object.fromEntries(yearlyData.departmentMonthly.map((d) => [d.key, d]));

  departments.forEach((dept, deptIdx) => {
    const startRow = 5 + deptIdx * 21;
    const totRow = startRow + 20;
    const headerFill = dept.excelHeaderFill || 'FF8EB4E3';
    const altFill = dept.excelAltFill || 'FFC6D9F1';
    const dm = deptMonthlyByKey[dept.key];

    ws.mergeCells(startRow, 1, totRow, 1);
    ws.getCell(startRow, 1).value = dept.name;
    styleCell(ws.getCell(startRow, 1), { fill: headerFill, bold: true, size: 9, wrap: true });

    AGE_BANDS.forEach((b, bIdx) => {
      const mRow = startRow + bIdx * 2;
      const fRow = mRow + 1;
      ws.getCell(mRow, 2).value = `${b.excelLabel}  M`;
      ws.getCell(fRow, 2).value = `${b.excelLabel}  F`;
      styleCell(ws.getCell(mRow, 2), { fill: headerFill, align: 'left', size: 8 });
      styleCell(ws.getCell(fRow, 2), { fill: altFill, align: 'left', size: 8 });

      let mYearSum = 0;
      let fYearSum = 0;
      for (let m = 0; m < 12; m++) {
        const colIdx = firstMonthColIdx + m;
        const ref = monthSheetRefs[m];
        const mv = dm?.bandMonths?.[b.key]?.M?.[m] || 0;
        const fv = dm?.bandMonths?.[b.key]?.F?.[m] || 0;
        mYearSum += mv;
        fYearSum += fv;

        ws.getCell(mRow, colIdx).value = { formula: `${ref.sheetName}!${ref.totalCol}${mRow}`, result: mv };
        ws.getCell(fRow, colIdx).value = { formula: `${ref.sheetName}!${ref.totalCol}${fRow}`, result: fv };
        styleCell(ws.getCell(mRow, colIdx), { fill: headerFill, numFmt: '#,##0' });
        styleCell(ws.getCell(fRow, colIdx), { fill: altFill, numFmt: '#,##0' });
      }

      ws.getCell(mRow, totalColIdx).value = { formula: `SUM(${firstMonthCol}${mRow}:${lastMonthCol}${mRow})`, result: mYearSum };
      ws.getCell(fRow, totalColIdx).value = { formula: `SUM(${firstMonthCol}${fRow}:${lastMonthCol}${fRow})`, result: fYearSum };
      styleCell(ws.getCell(mRow, totalColIdx), { fill: headerFill, bold: true, numFmt: '#,##0' });
      styleCell(ws.getCell(fRow, totalColIdx), { fill: altFill, bold: true, numFmt: '#,##0' });
    });

    ws.getCell(totRow, 2).value = 'MONTHLY TOTAL';
    styleCell(ws.getCell(totRow, 2), { fill: headerFill, bold: true, align: 'left' });

    for (let m = 0; m < 12; m++) {
      const colIdx = firstMonthColIdx + m;
      const col = colLetter(colIdx);
      const val = dm?.monthlyTotals?.[m] || 0;
      ws.getCell(totRow, colIdx).value = {
        formula: `SUM(${col}${startRow}:${col}${startRow + 19})`,
        result: val
      };
      styleCell(ws.getCell(totRow, colIdx), { fill: headerFill, bold: true, numFmt: '#,##0' });
    }
    ws.getCell(totRow, totalColIdx).value = {
      formula: `SUM(${firstMonthCol}${totRow}:${lastMonthCol}${totRow})`,
      result: dm?.total || 0
    };
    styleCell(ws.getCell(totRow, totalColIdx), { fill: headerFill, bold: true, numFmt: '#,##0' });
  });

  // Right-hand Dashboards: (1) Dynamic Monthly Report (Rows 2..26), (2) Yearly Report (Rows 29..53)
  let defaultMonth = 1;
  for (let m = 12; m >= 1; m--) {
    if (yearlyData.monthlySeries[m - 1].total > 0) {
      defaultMonth = m;
      break;
    }
  }

  const pStart = totalColIdx + 2; // Q
  const labelCol = pStart;
  const valCol = pStart + 1;
  const firstDeptCol = pStart + 2;
  const totMColIdx = firstDeptCol + departments.length * 2;
  const totFColIdx = totMColIdx + 1;
  const totMCol = colLetter(totMColIdx);
  const totFCol = colLetter(totFColIdx);

  ws.getColumn(pStart - 1).width = 3;
  ws.getColumn(labelCol).width = 38;
  ws.getColumn(valCol).width = 10;
  for (let idx = 0; idx < departments.length; idx++) {
    ws.getColumn(firstDeptCol + idx * 2).width = 6.2;
    ws.getColumn(firstDeptCol + idx * 2 + 1).width = 6.2;
  }
  ws.getColumn(totMColIdx).width = 7.5;
  ws.getColumn(totFColIdx).width = 7.5;

  // --- PANEL A: Dynamic Monthly Report ---
  const monthSelRef = `${colLetter(firstDeptCol)}2`;
  ws.mergeCells(2, labelCol, 2, valCol);
  ws.getCell(2, labelCol).value = 'Monthly Report of';
  styleCell(ws.getCell(2, labelCol), { fill: 'FF1E3A5F', fontColor: 'FFFFFFFF', bold: true, size: 11 });

  ws.getCell(2, firstDeptCol).value = defaultMonth;
  styleCell(ws.getCell(2, firstDeptCol), { fill: 'FFFFF2CC', bold: true, size: 11 });

  ws.mergeCells(2, firstDeptCol + 1, 2, firstDeptCol + 4);
  ws.getCell(2, firstDeptCol + 1).value = `${MONTH_FULL[defaultMonth - 1]} ${year} (Change month 1-12 in yellow cell)`;
  styleCell(ws.getCell(2, firstDeptCol + 1), { fill: 'FFE2E8F0', bold: true, align: 'left', size: 9 });

  departments.forEach((dept, idx) => {
    const mCol = firstDeptCol + idx * 2;
    const fCol = mCol + 1;
    ws.mergeCells(4, mCol, 6, fCol);
    ws.getCell(4, mCol).value = dept.shortName || dept.name;
    styleCell(ws.getCell(4, mCol), { fill: dept.excelHeaderFill || 'FFD9E1F2', bold: true, wrap: true, size: 8 });
    ws.getCell(7, mCol).value = 'M';
    ws.getCell(7, fCol).value = 'F';
    styleCell(ws.getCell(7, mCol), { fill: 'FFE2E8F0', bold: true });
    styleCell(ws.getCell(7, fCol), { fill: 'FFE2E8F0', bold: true });
  });
  ws.mergeCells(4, totMColIdx, 6, totFColIdx);
  ws.getCell(4, totMColIdx).value = 'Total Patients';
  styleCell(ws.getCell(4, totMColIdx), { fill: 'FFA6A6A6', bold: true, wrap: true });
  ws.getCell(7, totMColIdx).value = 'M';
  ws.getCell(7, totFColIdx).value = 'F';
  styleCell(ws.getCell(7, totMColIdx), { fill: 'FFA6A6A6', bold: true });
  styleCell(ws.getCell(7, totFColIdx), { fill: 'FFA6A6A6', bold: true });

  const defMIdx = defaultMonth - 1;
  let mChildM = 0, mChildF = 0, mAdultM = 0, mAdultF = 0;

  AGE_BANDS.forEach((b, bIdx) => {
    const r = 8 + bIdx;
    ws.getCell(r, labelCol).value = b.excelLabel;
    styleCell(ws.getCell(r, labelCol), { fill: bIdx % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF', align: 'left', size: 8 });
    styleCell(ws.getCell(r, valCol), { fill: 'FFF1F5F9' });

    const mTerms = [];
    const fTerms = [];
    let rowM = 0, rowF = 0;

    departments.forEach((dept, dIdx) => {
      const mColIdx = firstDeptCol + dIdx * 2;
      const fColIdx = mColIdx + 1;
      const srcMRow = 5 + dIdx * 21 + bIdx * 2;
      const srcFRow = srcMRow + 1;

      const mv = deptMonthlyByKey[dept.key]?.bandMonths?.[b.key]?.M?.[defMIdx] || 0;
      const fv = deptMonthlyByKey[dept.key]?.bandMonths?.[b.key]?.F?.[defMIdx] || 0;
      rowM += mv;
      rowF += fv;

      ws.getCell(r, mColIdx).value = {
        formula: `INDEX($${firstMonthCol}$${srcMRow}:$${lastMonthCol}$${srcMRow},1,$${monthSelRef})`,
        result: mv
      };
      ws.getCell(r, fColIdx).value = {
        formula: `INDEX($${firstMonthCol}$${srcFRow}:$${lastMonthCol}$${srcFRow},1,$${monthSelRef})`,
        result: fv
      };
      styleCell(ws.getCell(r, mColIdx), { numFmt: '#,##0' });
      styleCell(ws.getCell(r, fColIdx), { numFmt: '#,##0' });
      mTerms.push(`${colLetter(mColIdx)}${r}`);
      fTerms.push(`${colLetter(fColIdx)}${r}`);
    });

    if (b.isChild) { mChildM += rowM; mChildF += rowF; }
    else { mAdultM += rowM; mAdultF += rowF; }

    ws.getCell(r, totMColIdx).value = { formula: mTerms.join('+') || '0', result: rowM };
    ws.getCell(r, totFColIdx).value = { formula: fTerms.join('+') || '0', result: rowF };
    styleCell(ws.getCell(r, totMColIdx), { fill: 'FFD9D9D9', bold: true, numFmt: '#,##0' });
    styleCell(ws.getCell(r, totFColIdx), { fill: 'FFD9D9D9', bold: true, numFmt: '#,##0' });
  });

  ws.getCell(18, labelCol).value = 'TOTAL NO OF PATIENTS:';
  styleCell(ws.getCell(18, labelCol), { fill: 'FFA6A6A6', bold: true, align: 'left' });
  styleCell(ws.getCell(18, valCol), { fill: 'FFA6A6A6' });
  departments.forEach((dept, dIdx) => {
    const mColIdx = firstDeptCol + dIdx * 2;
    const fColIdx = mColIdx + 1;
    ws.mergeCells(18, mColIdx, 18, fColIdx);
    ws.getCell(18, mColIdx).value = {
      formula: `SUM(${colLetter(mColIdx)}8:${colLetter(fColIdx)}17)`,
      result: deptMonthlyByKey[dept.key]?.monthlyTotals?.[defMIdx] || 0
    };
    styleCell(ws.getCell(18, mColIdx), { fill: 'FFA6A6A6', bold: true, numFmt: '#,##0' });
  });
  ws.mergeCells(18, totMColIdx, 18, totFColIdx);
  ws.getCell(18, totMColIdx).value = {
    formula: `SUM(${totMCol}8:${totFCol}17)`,
    result: yearlyData.monthlySeries[defMIdx].total
  };
  styleCell(ws.getCell(18, totMColIdx), { fill: 'FFA6A6A6', bold: true, numFmt: '#,##0' });

  const mKpis = [
    ['TOTAL NO OF PATIENTS', `${totMCol}18`, yearlyData.monthlySeries[defMIdx].total],
    ['TOTAL NO OF MALES', `SUM(${totMCol}8:${totMCol}17)`, yearlyData.monthlySeries[defMIdx].male],
    ['TOTAL NO OF FEMALES', `SUM(${totFCol}8:${totFCol}17)`, yearlyData.monthlySeries[defMIdx].female],
    ['TOTAL NO OF CHILDREN BELOW 14YS M', `SUM(${totMCol}8:${totMCol}11)`, mChildM],
    ['TOTAL NO OF CHILDREN BELOW 14YS F', `SUM(${totFCol}8:${totFCol}11)`, mChildF],
    ['TOTAL NO OF ADULTS ABOVE 14YS M', `SUM(${totMCol}12:${totMCol}17)`, mAdultM],
    ['TOTAL NO OF ADULTS ABOVE 14YS F', `SUM(${totFCol}12:${totFCol}17)`, mAdultF]
  ];
  mKpis.forEach(([lbl, formula, res], idx) => {
    const r = 20 + idx;
    ws.getCell(r, labelCol).value = lbl;
    ws.getCell(r, valCol).value = { formula, result: res };
    const fill = idx === 0 ? 'FFC6D9F1' : idx <= 2 ? 'FFE2E8F0' : 'FFF8FAFC';
    styleCell(ws.getCell(r, labelCol), { fill, bold: idx <= 2, align: 'left', size: 9 });
    styleCell(ws.getCell(r, valCol), { fill, bold: true, numFmt: '#,##0', size: 9 });
  });

  // --- PANEL B: Yearly Report (Rows 29..53) ---
  const yBase = 29;
  ws.mergeCells(yBase, labelCol, yBase, totFColIdx);
  ws.getCell(yBase, labelCol).value = `Yearly Report of ${year}`;
  styleCell(ws.getCell(yBase, labelCol), { fill: 'FF1E3A5F', fontColor: 'FFFFFFFF', bold: true, size: 12 });

  departments.forEach((dept, idx) => {
    const mCol = firstDeptCol + idx * 2;
    const fCol = mCol + 1;
    ws.mergeCells(yBase + 2, mCol, yBase + 4, fCol);
    ws.getCell(yBase + 2, mCol).value = dept.shortName || dept.name;
    styleCell(ws.getCell(yBase + 2, mCol), { fill: dept.excelHeaderFill || 'FFD9E1F2', bold: true, wrap: true, size: 8 });
    ws.getCell(yBase + 5, mCol).value = 'M';
    ws.getCell(yBase + 5, fCol).value = 'F';
    styleCell(ws.getCell(yBase + 5, mCol), { fill: 'FFE2E8F0', bold: true });
    styleCell(ws.getCell(yBase + 5, fCol), { fill: 'FFE2E8F0', bold: true });
  });
  ws.mergeCells(yBase + 2, totMColIdx, yBase + 4, totFColIdx);
  ws.getCell(yBase + 2, totMColIdx).value = 'Total Patients';
  styleCell(ws.getCell(yBase + 2, totMColIdx), { fill: 'FFA6A6A6', bold: true, wrap: true });
  ws.getCell(yBase + 5, totMColIdx).value = 'M';
  ws.getCell(yBase + 5, totFColIdx).value = 'F';
  styleCell(ws.getCell(yBase + 5, totMColIdx), { fill: 'FFA6A6A6', bold: true });
  styleCell(ws.getCell(yBase + 5, totFColIdx), { fill: 'FFA6A6A6', bold: true });

  const yBandStart = yBase + 6; // Row 35
  const yBandEnd = yBandStart + 9; // Row 44
  const yTotRow = yBandEnd + 1; // Row 45

  AGE_BANDS.forEach((b, bIdx) => {
    const r = yBandStart + bIdx;
    ws.getCell(r, labelCol).value = b.excelLabel;
    styleCell(ws.getCell(r, labelCol), { fill: bIdx % 2 === 0 ? 'FFF8FAFC' : 'FFFFFFFF', align: 'left', size: 8 });
    styleCell(ws.getCell(r, valCol), { fill: 'FFF1F5F9' });

    const mTerms = [];
    const fTerms = [];
    departments.forEach((dept, dIdx) => {
      const mColIdx = firstDeptCol + dIdx * 2;
      const fColIdx = mColIdx + 1;
      const srcMRow = 5 + dIdx * 21 + bIdx * 2;
      const srcFRow = srcMRow + 1;

      const mv = dept.bands[b.key]?.M || 0;
      const fv = dept.bands[b.key]?.F || 0;

      ws.getCell(r, mColIdx).value = { formula: `$${totalCol}$${srcMRow}`, result: mv };
      ws.getCell(r, fColIdx).value = { formula: `$${totalCol}$${srcFRow}`, result: fv };
      styleCell(ws.getCell(r, mColIdx), { numFmt: '#,##0' });
      styleCell(ws.getCell(r, fColIdx), { numFmt: '#,##0' });

      mTerms.push(`${colLetter(mColIdx)}${r}`);
      fTerms.push(`${colLetter(fColIdx)}${r}`);
    });

    ws.getCell(r, totMColIdx).value = { formula: mTerms.join('+') || '0', result: yearlyData.totals.bands[b.key].M };
    ws.getCell(r, totFColIdx).value = { formula: fTerms.join('+') || '0', result: yearlyData.totals.bands[b.key].F };
    styleCell(ws.getCell(r, totMColIdx), { fill: 'FFD9D9D9', bold: true, numFmt: '#,##0' });
    styleCell(ws.getCell(r, totFColIdx), { fill: 'FFD9D9D9', bold: true, numFmt: '#,##0' });
  });

  ws.getCell(yTotRow, labelCol).value = 'TOTAL NO OF PATIENTS:';
  styleCell(ws.getCell(yTotRow, labelCol), { fill: 'FFA6A6A6', bold: true, align: 'left' });
  styleCell(ws.getCell(yTotRow, valCol), { fill: 'FFA6A6A6' });
  departments.forEach((dept, dIdx) => {
    const mColIdx = firstDeptCol + dIdx * 2;
    const fColIdx = mColIdx + 1;
    ws.mergeCells(yTotRow, mColIdx, yTotRow, fColIdx);
    ws.getCell(yTotRow, mColIdx).value = {
      formula: `SUM(${colLetter(mColIdx)}${yBandStart}:${colLetter(fColIdx)}${yBandEnd})`,
      result: dept.total
    };
    styleCell(ws.getCell(yTotRow, mColIdx), { fill: 'FFA6A6A6', bold: true, numFmt: '#,##0' });
  });
  ws.mergeCells(yTotRow, totMColIdx, yTotRow, totFColIdx);
  ws.getCell(yTotRow, totMColIdx).value = {
    formula: `SUM(${totMCol}${yBandStart}:${totFCol}${yBandEnd})`,
    result: yearlyData.totals.total
  };
  styleCell(ws.getCell(yTotRow, totMColIdx), { fill: 'FFA6A6A6', bold: true, numFmt: '#,##0' });

  const yKpis = [
    ['TOTAL NO OF PATIENTS', `${totalCol}2`, yearlyData.totals.total],
    ['TOTAL NO OF MALES', `${totalCol}3`, yearlyData.totals.male],
    ['TOTAL NO OF FEMALES', `${totalCol}4`, yearlyData.totals.female],
    ['TOTAL NO OF CHILDREN BELOW 14YS M', `SUM(${totMCol}${yBandStart}:${totMCol}${yBandStart + 3})`, yearlyData.totals.childrenM],
    ['TOTAL NO OF CHILDREN BELOW 14YS F', `SUM(${totFCol}${yBandStart}:${totFCol}${yBandStart + 3})`, yearlyData.totals.childrenF],
    ['TOTAL NO OF ADULTS ABOVE 14YS M', `SUM(${totMCol}${yBandStart + 4}:${totMCol}${yBandEnd})`, yearlyData.totals.adultsM],
    ['TOTAL NO OF ADULTS ABOVE 14YS F', `SUM(${totFCol}${yBandStart + 4}:${totFCol}${yBandEnd})`, yearlyData.totals.adultsF]
  ];
  yKpis.forEach(([lbl, formula, res], idx) => {
    const r = yTotRow + 2 + idx;
    ws.getCell(r, labelCol).value = lbl;
    ws.getCell(r, valCol).value = { formula, result: res };
    const fill = idx === 0 ? 'FFC6D9F1' : idx <= 2 ? 'FFE2E8F0' : 'FFF8FAFC';
    styleCell(ws.getCell(r, labelCol), { fill, bold: idx <= 2, align: 'left', size: 9 });
    styleCell(ws.getCell(r, valCol), { fill, bold: true, numFmt: '#,##0', size: 9 });
  });

  ws.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0
  };
}

export async function buildYearlyWorkbookBuffer(yearlyData) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'OPD Patient Statistics App (HIS_V3_9)';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const monthSheetRefs = [];
  for (let m = 1; m <= 12; m++) {
    const mMatrix = yearlyData._monthlyDayMatrices[m - 1];
    const ref = buildMonthlySheet(wb, {
      year: yearlyData.year,
      month: m,
      daysInMonth: mMatrix.daysInMonth,
      departments: yearlyData.departments,
      deptDayData: mMatrix.depts
    });
    monthSheetRefs.push(ref);
  }

  buildYearlySheet(wb, {
    year: yearlyData.year,
    departments: yearlyData.departments,
    yearlyData,
    monthSheetRefs
  });

  return wb.xlsx.writeBuffer();
}

export async function buildMonthlyWorkbookBuffer(monthlyData) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'OPD Patient Statistics App (HIS_V3_9)';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const deptDayData = {};
  for (const dd of monthlyData.departmentDaily) {
    deptDayData[dd.key] = dd.bandDays;
  }

  buildMonthlySheet(wb, {
    year: monthlyData.year,
    month: monthlyData.month,
    daysInMonth: monthlyData.daysInMonth,
    departments: monthlyData.departments,
    deptDayData
  });

  return wb.xlsx.writeBuffer();
}
