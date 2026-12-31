import ExcelJS from 'exceljs';
import { AGE_BANDS } from '../constants.js';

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
  top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  right: { style: 'thin', color: { argb: 'FFCBD5E1' } }
};

function styleCell(
  cell,
  { fill, bold = false, fontColor = 'FF0F172A', align = 'center', size = 10, wrap = false, numFmt } = {}
) {
  cell.font = { name: 'Calibri', size, bold, color: { argb: fontColor } };
  cell.alignment = { horizontal: align, vertical: 'middle', wrapText: wrap };
  cell.border = THIN_BORDER;
  if (fill) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
  }
  if (numFmt) cell.numFmt = numFmt;
}

/**
 * Builds an Inpatient (IPD) Admission Report Excel workbook with live formulas:
 *   Sheet 1: "Admission Summary" — Admissions by Age Group (M/F/Total) & Admissions Under Specialty (M/F/Total)
 *   Sheet 2: "Specialty x Age"   — Full cross-tabulation of Specialty x 10 Age Groups (M/F)
 *   Sheet 3: "Ward & Outcome"    — Breakdown by Initial Ward, Admission Status, and Admitting Doctor
 *   Sheet 4: "Trend" (optional)  — Daily or Monthly admission trend when available
 */
export async function buildIpdWorkbookBuffer(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tha Atoll Hospital — OPD & IPD Statistics';
  wb.created = new Date();

  // =========================================================================
  // Sheet 1: Admission Summary (Age Groups M/F/Total + Specialty M/F/Total)
  // =========================================================================
  const ws1 = wb.addWorksheet('Admission Summary', {
    views: [{ state: 'frozen', ySplit: 3 }]
  });
  ws1.getColumn(1).width = 30;
  ws1.getColumn(2).width = 14;
  ws1.getColumn(3).width = 14;
  ws1.getColumn(4).width = 14;
  ws1.getColumn(5).width = 14;

  // Title banner
  ws1.mergeCells('A1:E1');
  ws1.getCell('A1').value = `THA ATOLL HOSPITAL — INPATIENT (IPD) ADMISSION REPORT (${report.periodLabel.toUpperCase()})`;
  styleCell(ws1.getCell('A1'), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 12, align: 'left' });
  ws1.getRow(1).height = 24;

  ws1.mergeCells('A2:E2');
  ws1.getCell('A2').value = `Date Range: ${report.startDate} to ${report.endDate}  |  Source: HIS_V3_9 (tblIPDAdmission)  |  Generated: ${report.generatedAt.slice(0, 16).replace('T', ' ')}`;
  styleCell(ws1.getCell('A2'), { fill: 'FFE2E8F0', fontColor: 'FF334155', size: 9, align: 'left' });

  // --- Table 1: Admissions by Age Group (Male / Female / Total) ---
  let r = 4;
  ws1.mergeCells(`A${r}:E${r}`);
  ws1.getCell(`A${r}`).value = '1. ADMISSIONS BY AGE GROUP (MALE / FEMALE / TOTAL)';
  styleCell(ws1.getCell(`A${r}`), { fill: 'FF0F766E', fontColor: 'FFFFFFFF', bold: true, size: 10, align: 'left' });
  ws1.getRow(r).height = 21;
  r++;

  const ageHeaders = ['Age Group', 'Male', 'Female', 'Total', '% of Total'];
  ageHeaders.forEach((h, i) => {
    const cell = ws1.getCell(r, i + 1);
    cell.value = h;
    styleCell(cell, {
      fill: 'FFF1F5F9',
      bold: true,
      align: i === 0 ? 'left' : 'center',
      fontColor: i === 1 ? 'FF1D4ED8' : i === 2 ? 'FFBE123C' : 'FF0F172A'
    });
  });
  const ageFirstRow = r + 1;
  const ageLastRow = ageFirstRow + report.ageGroupSummary.length - 1;
  const ageTotalRow = ageLastRow + 3; // after Children + Adults subtotals
  r++;

  report.ageGroupSummary.forEach((band, idx) => {
    const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    ws1.getCell(r, 1).value = band.label;
    ws1.getCell(r, 2).value = band.male;
    ws1.getCell(r, 3).value = band.female;
    ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: band.total };
    ws1.getCell(r, 5).value = {
      formula: `IF($D$${ageTotalRow}=0,0,D${r}/$D$${ageTotalRow})`,
      result: report.totals.total ? band.total / report.totals.total : 0
    };

    styleCell(ws1.getCell(r, 1), { fill, align: 'left', bold: false });
    styleCell(ws1.getCell(r, 2), { fill, fontColor: 'FF1E40AF', numFmt: '#,##0' });
    styleCell(ws1.getCell(r, 3), { fill, fontColor: 'FF9F1239', numFmt: '#,##0' });
    styleCell(ws1.getCell(r, 4), { fill, bold: true, numFmt: '#,##0' });
    styleCell(ws1.getCell(r, 5), { fill, numFmt: '0.0%' });
    r++;
  });

  // Children (0-14) subtotal (first 4 bands)
  const childEndRow = ageFirstRow + 3;
  const childTotal = report.totals.childrenM + report.totals.childrenF;
  ws1.getCell(r, 1).value = 'Subtotal — Children (0–14 yrs)';
  ws1.getCell(r, 2).value = { formula: `SUM(B${ageFirstRow}:B${childEndRow})`, result: report.totals.childrenM };
  ws1.getCell(r, 3).value = { formula: `SUM(C${ageFirstRow}:C${childEndRow})`, result: report.totals.childrenF };
  ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: childTotal };
  ws1.getCell(r, 5).value = {
    formula: `IF($D$${ageTotalRow}=0,0,D${r}/$D$${ageTotalRow})`,
    result: report.totals.total ? childTotal / report.totals.total : 0
  };
  for (let c = 1; c <= 5; c++) {
    styleCell(ws1.getCell(r, c), {
      fill: 'FFFEF3C7',
      bold: true,
      align: c === 1 ? 'left' : 'center',
      numFmt: c === 5 ? '0.0%' : c > 1 ? '#,##0' : undefined
    });
  }
  r++;

  // Adults (15+) subtotal (remaining 6 bands)
  const adultStartRow = childEndRow + 1;
  const adultTotal = report.totals.adultsM + report.totals.adultsF;
  ws1.getCell(r, 1).value = 'Subtotal — Adults (15+ yrs)';
  ws1.getCell(r, 2).value = { formula: `SUM(B${adultStartRow}:B${ageLastRow})`, result: report.totals.adultsM };
  ws1.getCell(r, 3).value = { formula: `SUM(C${adultStartRow}:C${ageLastRow})`, result: report.totals.adultsF };
  ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: adultTotal };
  ws1.getCell(r, 5).value = {
    formula: `IF($D$${ageTotalRow}=0,0,D${r}/$D$${ageTotalRow})`,
    result: report.totals.total ? adultTotal / report.totals.total : 0
  };
  for (let c = 1; c <= 5; c++) {
    styleCell(ws1.getCell(r, c), {
      fill: 'FFE0E7FF',
      bold: true,
      align: c === 1 ? 'left' : 'center',
      numFmt: c === 5 ? '0.0%' : c > 1 ? '#,##0' : undefined
    });
  }
  r++;

  // Age Group Grand Total
  ws1.getCell(r, 1).value = 'TOTAL ADMISSIONS';
  ws1.getCell(r, 2).value = { formula: `SUM(B${ageFirstRow}:B${ageLastRow})`, result: report.totals.male };
  ws1.getCell(r, 3).value = { formula: `SUM(C${ageFirstRow}:C${ageLastRow})`, result: report.totals.female };
  ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: report.totals.total };
  ws1.getCell(r, 5).value = { formula: `IF(D${r}=0,0,1)`, result: report.totals.total ? 1 : 0 };
  for (let c = 1; c <= 5; c++) {
    styleCell(ws1.getCell(r, c), {
      fill: 'FF1E293B',
      fontColor: 'FFFFFFFF',
      bold: true,
      align: c === 1 ? 'left' : 'center',
      numFmt: c === 5 ? '0.0%' : c > 1 ? '#,##0' : undefined
    });
  }

  // --- Table 2: Admissions Under Specialty (Male / Female / Total) ---
  r += 2;
  ws1.mergeCells(`A${r}:E${r}`);
  ws1.getCell(`A${r}`).value = '2. ADMISSIONS UNDER SPECIALTY (MALE / FEMALE / TOTAL)';
  styleCell(ws1.getCell(`A${r}`), { fill: 'FF0369A1', fontColor: 'FFFFFFFF', bold: true, size: 10, align: 'left' });
  ws1.getRow(r).height = 21;
  r++;

  const specHeaders = ['Specialty (Admitted Under)', 'Male', 'Female', 'Total', '% of Total'];
  specHeaders.forEach((h, i) => {
    const cell = ws1.getCell(r, i + 1);
    cell.value = h;
    styleCell(cell, {
      fill: 'FFF1F5F9',
      bold: true,
      align: i === 0 ? 'left' : 'center',
      fontColor: i === 1 ? 'FF1D4ED8' : i === 2 ? 'FFBE123C' : 'FF0F172A'
    });
  });
  const specFirstRow = r + 1;
  const specLastRow = specFirstRow + report.specialties.length - 1;
  const specTotalRow = specLastRow + 1;
  r++;

  report.specialties.forEach((spec, idx) => {
    const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    ws1.getCell(r, 1).value = spec.name;
    ws1.getCell(r, 2).value = spec.male;
    ws1.getCell(r, 3).value = spec.female;
    ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: spec.total };
    ws1.getCell(r, 5).value = {
      formula: `IF($D$${specTotalRow}=0,0,D${r}/$D$${specTotalRow})`,
      result: report.totals.total ? spec.total / report.totals.total : 0
    };
    styleCell(ws1.getCell(r, 1), { fill, align: 'left', bold: spec.total > 0 });
    styleCell(ws1.getCell(r, 2), { fill, fontColor: 'FF1E40AF', numFmt: '#,##0' });
    styleCell(ws1.getCell(r, 3), { fill, fontColor: 'FF9F1239', numFmt: '#,##0' });
    styleCell(ws1.getCell(r, 4), { fill, bold: true, numFmt: '#,##0' });
    styleCell(ws1.getCell(r, 5), { fill, numFmt: '0.0%' });
    r++;
  });

  ws1.getCell(r, 1).value = 'TOTAL ADMISSIONS';
  ws1.getCell(r, 2).value = { formula: `SUM(B${specFirstRow}:B${specLastRow})`, result: report.totals.male };
  ws1.getCell(r, 3).value = { formula: `SUM(C${specFirstRow}:C${specLastRow})`, result: report.totals.female };
  ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: report.totals.total };
  ws1.getCell(r, 5).value = { formula: `IF(D${r}=0,0,1)`, result: report.totals.total ? 1 : 0 };
  for (let c = 1; c <= 5; c++) {
    styleCell(ws1.getCell(r, c), {
      fill: 'FF1E293B',
      fontColor: 'FFFFFFFF',
      bold: true,
      align: c === 1 ? 'left' : 'center',
      numFmt: c === 5 ? '0.0%' : c > 1 ? '#,##0' : undefined
    });
  }

  // =========================================================================
  // Sheet 2: Specialty x Age Group Matrix (M / F)
  // =========================================================================
  const activeSpecs = report.specialties.filter((s) => s.total > 0);
  const matrixSpecs = activeSpecs.length > 0 ? activeSpecs : report.specialties;
  const ws2 = wb.addWorksheet('Specialty x Age', {
    views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }]
  });

  const totalCols = 1 + matrixSpecs.length * 2 + 3;
  ws2.getColumn(1).width = 18;
  for (let c = 2; c <= totalCols; c++) {
    ws2.getColumn(c).width = c > totalCols - 3 ? 10 : 7;
  }

  ws2.mergeCells(1, 1, 1, totalCols);
  ws2.getCell(1, 1).value = `THA ATOLL HOSPITAL — IPD SPECIALTY × AGE GROUP MATRIX (${report.periodLabel.toUpperCase()})`;
  styleCell(ws2.getCell(1, 1), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 11, align: 'left' });

  ws2.mergeCells('A3:A4');
  ws2.getCell('A3').value = 'Age Group';
  styleCell(ws2.getCell('A3'), { fill: 'FFE2E8F0', bold: true, align: 'left' });

  matrixSpecs.forEach((spec, idx) => {
    const startCol = 2 + idx * 2;
    ws2.mergeCells(3, startCol, 3, startCol + 1);
    ws2.getCell(3, startCol).value = spec.name;
    styleCell(ws2.getCell(3, startCol), { fill: 'FFE2E8F0', bold: true, size: 9, wrap: true });
    ws2.getCell(4, startCol).value = 'M';
    ws2.getCell(4, startCol + 1).value = 'F';
    styleCell(ws2.getCell(4, startCol), { fill: 'FFF1F5F9', bold: true, fontColor: 'FF1D4ED8', size: 9 });
    styleCell(ws2.getCell(4, startCol + 1), { fill: 'FFF1F5F9', bold: true, fontColor: 'FFBE123C', size: 9 });
  });

  const totMCol = 2 + matrixSpecs.length * 2;
  const totFCol = totMCol + 1;
  const totAllCol = totMCol + 2;
  ws2.mergeCells(3, totMCol, 3, totAllCol);
  ws2.getCell(3, totMCol).value = 'Total Admissions';
  styleCell(ws2.getCell(3, totMCol), { fill: 'FFCBD5E1', bold: true });
  ws2.getCell(4, totMCol).value = 'M';
  ws2.getCell(4, totFCol).value = 'F';
  ws2.getCell(4, totAllCol).value = 'Total';
  styleCell(ws2.getCell(4, totMCol), { fill: 'FFE2E8F0', bold: true, fontColor: 'FF1D4ED8' });
  styleCell(ws2.getCell(4, totFCol), { fill: 'FFE2E8F0', bold: true, fontColor: 'FFBE123C' });
  styleCell(ws2.getCell(4, totAllCol), { fill: 'FFCBD5E1', bold: true });

  const mFirstRow = 5;
  AGE_BANDS.forEach((band, bIdx) => {
    const rowNum = mFirstRow + bIdx;
    const fill = bIdx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    ws2.getCell(rowNum, 1).value = band.label;
    styleCell(ws2.getCell(rowNum, 1), { fill, align: 'left', bold: true, size: 9 });

    const mRefs = [];
    const fRefs = [];
    matrixSpecs.forEach((spec, sIdx) => {
      const cM = 2 + sIdx * 2;
      const cF = cM + 1;
      const bc = spec.bands[band.key] || { M: 0, F: 0 };
      ws2.getCell(rowNum, cM).value = bc.M;
      ws2.getCell(rowNum, cF).value = bc.F;
      styleCell(ws2.getCell(rowNum, cM), { fill, size: 9, numFmt: '#,##0' });
      styleCell(ws2.getCell(rowNum, cF), { fill, size: 9, numFmt: '#,##0' });
      mRefs.push(`${colLetter(cM)}${rowNum}`);
      fRefs.push(`${colLetter(cF)}${rowNum}`);
    });

    const rowTot = report.totals.bands[band.key] || { M: 0, F: 0, total: 0 };
    ws2.getCell(rowNum, totMCol).value = { formula: mRefs.join('+') || '0', result: rowTot.M };
    ws2.getCell(rowNum, totFCol).value = { formula: fRefs.join('+') || '0', result: rowTot.F };
    ws2.getCell(rowNum, totAllCol).value = {
      formula: `${colLetter(totMCol)}${rowNum}+${colLetter(totFCol)}${rowNum}`,
      result: rowTot.total
    };
    styleCell(ws2.getCell(rowNum, totMCol), { fill: 'FFF1F5F9', bold: true, fontColor: 'FF1E40AF', numFmt: '#,##0' });
    styleCell(ws2.getCell(rowNum, totFCol), { fill: 'FFF1F5F9', bold: true, fontColor: 'FF9F1239', numFmt: '#,##0' });
    styleCell(ws2.getCell(rowNum, totAllCol), { fill: 'FFE2E8F0', bold: true, numFmt: '#,##0' });
  });

  const mLastRow = mFirstRow + AGE_BANDS.length - 1;
  const subRow = mLastRow + 1;
  const grandRow = mLastRow + 2;

  ws2.getCell(subRow, 1).value = 'Sex Subtotals (M / F)';
  styleCell(ws2.getCell(subRow, 1), { fill: 'FFE2E8F0', bold: true, align: 'left' });
  ws2.getCell(grandRow, 1).value = 'TOTAL ADMISSIONS';
  styleCell(ws2.getCell(grandRow, 1), { fill: 'FF1E293B', fontColor: 'FFFFFFFF', bold: true, align: 'left' });

  matrixSpecs.forEach((spec, sIdx) => {
    const cM = 2 + sIdx * 2;
    const cF = cM + 1;
    const lM = colLetter(cM);
    const lF = colLetter(cF);
    ws2.getCell(subRow, cM).value = { formula: `SUM(${lM}${mFirstRow}:${lM}${mLastRow})`, result: spec.male };
    ws2.getCell(subRow, cF).value = { formula: `SUM(${lF}${mFirstRow}:${lF}${mLastRow})`, result: spec.female };
    styleCell(ws2.getCell(subRow, cM), { fill: 'FFE2E8F0', bold: true, fontColor: 'FF1E40AF', numFmt: '#,##0' });
    styleCell(ws2.getCell(subRow, cF), { fill: 'FFE2E8F0', bold: true, fontColor: 'FF9F1239', numFmt: '#,##0' });

    ws2.mergeCells(grandRow, cM, grandRow, cF);
    ws2.getCell(grandRow, cM).value = { formula: `${lM}${subRow}+${lF}${subRow}`, result: spec.total };
    styleCell(ws2.getCell(grandRow, cM), { fill: 'FF1E293B', fontColor: 'FFFFFFFF', bold: true, numFmt: '#,##0' });
  });

  ws2.getCell(subRow, totMCol).value = {
    formula: `SUM(${colLetter(totMCol)}${mFirstRow}:${colLetter(totMCol)}${mLastRow})`,
    result: report.totals.male
  };
  ws2.getCell(subRow, totFCol).value = {
    formula: `SUM(${colLetter(totFCol)}${mFirstRow}:${colLetter(totFCol)}${mLastRow})`,
    result: report.totals.female
  };
  ws2.getCell(subRow, totAllCol).value = {
    formula: `${colLetter(totMCol)}${subRow}+${colLetter(totFCol)}${subRow}`,
    result: report.totals.total
  };
  styleCell(ws2.getCell(subRow, totMCol), { fill: 'FFCBD5E1', bold: true, fontColor: 'FF1E40AF', numFmt: '#,##0' });
  styleCell(ws2.getCell(subRow, totFCol), { fill: 'FFCBD5E1', bold: true, fontColor: 'FF9F1239', numFmt: '#,##0' });
  styleCell(ws2.getCell(subRow, totAllCol), { fill: 'FFCBD5E1', bold: true, numFmt: '#,##0' });

  ws2.mergeCells(grandRow, totMCol, grandRow, totAllCol);
  ws2.getCell(grandRow, totMCol).value = {
    formula: `${colLetter(totAllCol)}${subRow}`,
    result: report.totals.total
  };
  styleCell(ws2.getCell(grandRow, totMCol), { fill: 'FF0F766E', fontColor: 'FFFFFFFF', bold: true, numFmt: '#,##0' });

  // =========================================================================
  // Sheet 3: Ward, Outcome & Admitting Doctor Breakdown
  // =========================================================================
  const ws3 = wb.addWorksheet('Ward & Outcomes');
  ws3.getColumn(1).width = 34;
  ws3.getColumn(2).width = 24;
  ws3.getColumn(3).width = 12;
  ws3.getColumn(4).width = 12;
  ws3.getColumn(5).width = 12;

  let r3 = 1;
  ws3.mergeCells('A1:E1');
  ws3.getCell('A1').value = `THA ATOLL HOSPITAL — IPD WARD, OUTCOME & DOCTOR BREAKDOWN (${report.periodLabel.toUpperCase()})`;
  styleCell(ws3.getCell('A1'), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 11, align: 'left' });

  const writeSimpleTable = (title, headers, items, rowMapper) => {
    r3 += 2;
    ws3.mergeCells(r3, 1, r3, headers.length);
    ws3.getCell(r3, 1).value = title;
    styleCell(ws3.getCell(r3, 1), { fill: 'FF334155', fontColor: 'FFFFFFFF', bold: true, align: 'left' });
    r3++;
    headers.forEach((h, i) => {
      ws3.getCell(r3, i + 1).value = h;
      styleCell(ws3.getCell(r3, i + 1), { fill: 'FFF1F5F9', bold: true, align: i < headers.length - 3 ? 'left' : 'center' });
    });
    const firstData = r3 + 1;
    r3++;
    items.forEach((item, idx) => {
      const vals = rowMapper(item);
      const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      vals.forEach((v, i) => {
        const isNum = i >= headers.length - 3;
        ws3.getCell(r3, i + 1).value = v;
        styleCell(ws3.getCell(r3, i + 1), {
          fill,
          align: isNum ? 'center' : 'left',
          bold: i === headers.length - 1,
          numFmt: isNum ? '#,##0' : undefined
        });
      });
      r3++;
    });
    if (items.length > 0) {
      const lastData = r3 - 1;
      const mCol = headers.length - 2;
      const fCol = headers.length - 1;
      const tCol = headers.length;
      ws3.getCell(r3, 1).value = 'TOTAL';
      styleCell(ws3.getCell(r3, 1), { fill: 'FF1E293B', fontColor: 'FFFFFFFF', bold: true, align: 'left' });
      for (let c = 2; c < mCol; c++) {
        styleCell(ws3.getCell(r3, c), { fill: 'FF1E293B', fontColor: 'FFFFFFFF', bold: true });
      }
      ws3.getCell(r3, mCol).value = {
        formula: `SUM(${colLetter(mCol)}${firstData}:${colLetter(mCol)}${lastData})`,
        result: report.totals.male
      };
      ws3.getCell(r3, fCol).value = {
        formula: `SUM(${colLetter(fCol)}${firstData}:${colLetter(fCol)}${lastData})`,
        result: report.totals.female
      };
      ws3.getCell(r3, tCol).value = {
        formula: `SUM(${colLetter(tCol)}${firstData}:${colLetter(tCol)}${lastData})`,
        result: report.totals.total
      };
      [mCol, fCol, tCol].forEach((c) => {
        styleCell(ws3.getCell(r3, c), { fill: 'FF1E293B', fontColor: 'FFFFFFFF', bold: true, numFmt: '#,##0' });
      });
    }
  };

  writeSimpleTable(
    'INITIAL ADMITTING WARD',
    ['Ward Name', 'Male', 'Female', 'Total'],
    report.wards,
    (w) => [w.name, w.male, w.female, w.total]
  );

  writeSimpleTable(
    'ADMISSION STATUS / OUTCOME',
    ['Status', 'Male', 'Female', 'Total'],
    report.outcomes,
    (o) => [o.name, o.male, o.female, o.total]
  );

  writeSimpleTable(
    'ADMITTING DOCTOR & SPECIALTY',
    ['Doctor Name', 'Admitted Under', 'Male', 'Female', 'Total'],
    report.doctors,
    (d) => [d.name, d.specialtyName, d.male, d.female, d.total]
  );

  // =========================================================================
  // Sheet 4: Trend (for Monthly, Yearly, Custom Range)
  // =========================================================================
  if (report.trendSeries && report.trendSeries.length > 0) {
    const ws4 = wb.addWorksheet('Trend', {
      views: [{ state: 'frozen', ySplit: 3 }]
    });
    ws4.getColumn(1).width = 18;
    ws4.getColumn(2).width = 16;
    ws4.getColumn(3).width = 12;
    ws4.getColumn(4).width = 12;
    ws4.getColumn(5).width = 12;

    ws4.mergeCells('A1:E1');
    ws4.getCell('A1').value = `ADMISSION TREND — ${report.periodLabel.toUpperCase()}`;
    styleCell(ws4.getCell('A1'), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 11, align: 'left' });

    ['Period', 'Detail', 'Male', 'Female', 'Total'].forEach((h, i) => {
      ws4.getCell(3, i + 1).value = h;
      styleCell(ws4.getCell(3, i + 1), { fill: 'FFF1F5F9', bold: true, align: i < 2 ? 'left' : 'center' });
    });

    const tFirst = 4;
    report.trendSeries.forEach((pt, idx) => {
      const rn = tFirst + idx;
      const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      ws4.getCell(rn, 1).value = pt.label;
      ws4.getCell(rn, 2).value = pt.subLabel;
      ws4.getCell(rn, 3).value = pt.male;
      ws4.getCell(rn, 4).value = pt.female;
      ws4.getCell(rn, 5).value = { formula: `C${rn}+D${rn}`, result: pt.total };
      styleCell(ws4.getCell(rn, 1), { fill, align: 'left' });
      styleCell(ws4.getCell(rn, 2), { fill, align: 'left' });
      styleCell(ws4.getCell(rn, 3), { fill, fontColor: 'FF1E40AF', numFmt: '#,##0' });
      styleCell(ws4.getCell(rn, 4), { fill, fontColor: 'FF9F1239', numFmt: '#,##0' });
      styleCell(ws4.getCell(rn, 5), { fill, bold: true, numFmt: '#,##0' });
    });

    const tLast = tFirst + report.trendSeries.length - 1;
    const tTot = tLast + 1;
    ws4.getCell(tTot, 1).value = 'TOTAL';
    ws4.getCell(tTot, 2).value = '';
    ws4.getCell(tTot, 3).value = { formula: `SUM(C${tFirst}:C${tLast})`, result: report.totals.male };
    ws4.getCell(tTot, 4).value = { formula: `SUM(D${tFirst}:D${tLast})`, result: report.totals.female };
    ws4.getCell(tTot, 5).value = { formula: `C${tTot}+D${tTot}`, result: report.totals.total };
    for (let c = 1; c <= 5; c++) {
      styleCell(ws4.getCell(tTot, c), {
        fill: 'FF1E293B',
        fontColor: 'FFFFFFFF',
        bold: true,
        align: c <= 2 ? 'left' : 'center',
        numFmt: c >= 3 ? '#,##0' : undefined
      });
    }
  }

  return wb.xlsx.writeBuffer();
}
