import ExcelJS from 'exceljs';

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
 * Builds the Tha Atoll Hospital Foreign Patients Report Excel workbook (no age grouping — Male / Female / Total & Specialties):
 *   Sheet 1: "Foreign Summary" — OPD by Specialty (M/F/Total) & IPD Admissions by Specialty (M/F/Total)
 *   Sheet 2: "By Nationality"  — OPD & IPD counts by Country/Nationality (M/F/Total)
 *   Sheet 3: "Trend" (optional)— Period-by-period Foreign OPD & IPD trend
 */
export async function buildForeignWorkbookBuffer(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Tha Atoll Hospital — OPD & IPD Statistics';
  wb.created = new Date();

  // =========================================================================
  // Sheet 1: Foreign Summary (OPD Specialties + IPD Specialties, M/F/Total)
  // =========================================================================
  const ws1 = wb.addWorksheet('Foreign Summary', {
    views: [{ state: 'frozen', ySplit: 3 }]
  });
  ws1.getColumn(1).width = 34;
  ws1.getColumn(2).width = 14;
  ws1.getColumn(3).width = 14;
  ws1.getColumn(4).width = 14;
  ws1.getColumn(5).width = 14;

  ws1.mergeCells('A1:E1');
  ws1.getCell('A1').value = `THA ATOLL HOSPITAL — FOREIGN PATIENTS REPORT (${report.periodLabel.toUpperCase()})`;
  styleCell(ws1.getCell('A1'), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 12, align: 'left' });
  ws1.getRow(1).height = 24;

  ws1.mergeCells('A2:E2');
  ws1.getCell('A2').value = `Date Range: ${report.startDate} to ${report.endDate}  |  Filter: Foreign Patients (HIS RegAtoll = FOREIGN)  |  Generated: ${report.generatedAt.slice(0, 16).replace('T', ' ')}`;
  styleCell(ws1.getCell('A2'), { fill: 'FFE2E8F0', fontColor: 'FF334155', size: 9, align: 'left' });

  const writeSpecialtyTable = (startRow, sectionTitle, sectionFill, colLabel, rows, totals) => {
    let r = startRow;
    ws1.mergeCells(`A${r}:E${r}`);
    ws1.getCell(`A${r}`).value = sectionTitle;
    styleCell(ws1.getCell(`A${r}`), { fill: sectionFill, fontColor: 'FFFFFFFF', bold: true, size: 10, align: 'left' });
    ws1.getRow(r).height = 21;
    r++;

    [colLabel, 'Male', 'Female', 'Total', '% of Total'].forEach((h, i) => {
      const cell = ws1.getCell(r, i + 1);
      cell.value = h;
      styleCell(cell, {
        fill: 'FFF1F5F9',
        bold: true,
        align: i === 0 ? 'left' : 'center',
        fontColor: i === 1 ? 'FF1D4ED8' : i === 2 ? 'FFBE123C' : 'FF0F172A'
      });
    });

    const activeRows = rows.filter((x) => x.total > 0);
    const list = activeRows.length > 0 ? activeRows : rows;
    const firstData = r + 1;
    const lastData = firstData + list.length - 1;
    const totalRow = lastData + 1;
    r++;

    list.forEach((item, idx) => {
      const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      ws1.getCell(r, 1).value = item.name;
      ws1.getCell(r, 2).value = item.male;
      ws1.getCell(r, 3).value = item.female;
      ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: item.total };
      ws1.getCell(r, 5).value = {
        formula: `IF($D$${totalRow}=0,0,D${r}/$D$${totalRow})`,
        result: totals.total ? item.total / totals.total : 0
      };
      styleCell(ws1.getCell(r, 1), { fill, align: 'left', bold: item.total > 0 });
      styleCell(ws1.getCell(r, 2), { fill, fontColor: 'FF1E40AF', numFmt: '#,##0' });
      styleCell(ws1.getCell(r, 3), { fill, fontColor: 'FF9F1239', numFmt: '#,##0' });
      styleCell(ws1.getCell(r, 4), { fill, bold: true, numFmt: '#,##0' });
      styleCell(ws1.getCell(r, 5), { fill, numFmt: '0.0%' });
      r++;
    });

    ws1.getCell(r, 1).value = 'TOTAL';
    ws1.getCell(r, 2).value = { formula: `SUM(B${firstData}:B${lastData})`, result: totals.male };
    ws1.getCell(r, 3).value = { formula: `SUM(C${firstData}:C${lastData})`, result: totals.female };
    ws1.getCell(r, 4).value = { formula: `B${r}+C${r}`, result: totals.total };
    ws1.getCell(r, 5).value = { formula: `IF(D${r}=0,0,1)`, result: totals.total ? 1 : 0 };
    for (let c = 1; c <= 5; c++) {
      styleCell(ws1.getCell(r, c), {
        fill: 'FF1E293B',
        fontColor: 'FFFFFFFF',
        bold: true,
        align: c === 1 ? 'left' : 'center',
        numFmt: c === 5 ? '0.0%' : c > 1 ? '#,##0' : undefined
      });
    }
    return r;
  };

  const opdEndRow = writeSpecialtyTable(
    4,
    '1. FOREIGN OPD CONSULTATIONS BY SPECIALTY (MALE / FEMALE / TOTAL)',
    'FF0F766E',
    'Specialty / Department',
    report.opdSpecialties,
    report.opdTotals
  );

  writeSpecialtyTable(
    opdEndRow + 2,
    '2. FOREIGN INPATIENT (IPD) ADMISSIONS BY SPECIALTY (MALE / FEMALE / TOTAL)',
    'FF0369A1',
    'Admitting Specialty',
    report.ipdSpecialties,
    report.ipdTotals
  );

  // =========================================================================
  // Sheet 2: By Nationality / Country (OPD & IPD, M / F / Total)
  // =========================================================================
  const ws2 = wb.addWorksheet('By Nationality', {
    views: [{ state: 'frozen', ySplit: 3 }]
  });
  ws2.getColumn(1).width = 28;
  for (let c = 2; c <= 7; c++) ws2.getColumn(c).width = 13;

  ws2.mergeCells('A1:G1');
  ws2.getCell('A1').value = `THA ATOLL HOSPITAL — FOREIGN PATIENTS BY NATIONALITY (${report.periodLabel.toUpperCase()})`;
  styleCell(ws2.getCell('A1'), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 11, align: 'left' });

  ['Country / Nationality', 'OPD Male', 'OPD Female', 'OPD Total', 'IPD Male', 'IPD Female', 'IPD Total'].forEach((h, i) => {
    ws2.getCell(3, i + 1).value = h;
    styleCell(ws2.getCell(3, i + 1), {
      fill: 'FFF1F5F9',
      bold: true,
      align: i === 0 ? 'left' : 'center'
    });
  });

  const nFirst = 4;
  report.nationalities.forEach((n, idx) => {
    const rn = nFirst + idx;
    const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    ws2.getCell(rn, 1).value = n.country;
    ws2.getCell(rn, 2).value = n.opdMale;
    ws2.getCell(rn, 3).value = n.opdFemale;
    ws2.getCell(rn, 4).value = { formula: `B${rn}+C${rn}`, result: n.opdTotal };
    ws2.getCell(rn, 5).value = n.ipdMale;
    ws2.getCell(rn, 6).value = n.ipdFemale;
    ws2.getCell(rn, 7).value = { formula: `E${rn}+F${rn}`, result: n.ipdTotal };
    styleCell(ws2.getCell(rn, 1), { fill, align: 'left', bold: true });
    styleCell(ws2.getCell(rn, 2), { fill, fontColor: 'FF1E40AF', numFmt: '#,##0' });
    styleCell(ws2.getCell(rn, 3), { fill, fontColor: 'FF9F1239', numFmt: '#,##0' });
    styleCell(ws2.getCell(rn, 4), { fill, bold: true, numFmt: '#,##0' });
    styleCell(ws2.getCell(rn, 5), { fill, fontColor: 'FF1E40AF', numFmt: '#,##0' });
    styleCell(ws2.getCell(rn, 6), { fill, fontColor: 'FF9F1239', numFmt: '#,##0' });
    styleCell(ws2.getCell(rn, 7), { fill, bold: true, numFmt: '#,##0' });
  });

  if (report.nationalities.length > 0) {
    const nLast = nFirst + report.nationalities.length - 1;
    const nTot = nLast + 1;
    ws2.getCell(nTot, 1).value = 'TOTAL';
    ws2.getCell(nTot, 2).value = { formula: `SUM(B${nFirst}:B${nLast})`, result: report.opdTotals.male };
    ws2.getCell(nTot, 3).value = { formula: `SUM(C${nFirst}:C${nLast})`, result: report.opdTotals.female };
    ws2.getCell(nTot, 4).value = { formula: `B${nTot}+C${nTot}`, result: report.opdTotals.total };
    ws2.getCell(nTot, 5).value = { formula: `SUM(E${nFirst}:E${nLast})`, result: report.ipdTotals.male };
    ws2.getCell(nTot, 6).value = { formula: `SUM(F${nFirst}:F${nLast})`, result: report.ipdTotals.female };
    ws2.getCell(nTot, 7).value = { formula: `E${nTot}+F${nTot}`, result: report.ipdTotals.total };
    for (let c = 1; c <= 7; c++) {
      styleCell(ws2.getCell(nTot, c), {
        fill: 'FF1E293B',
        fontColor: 'FFFFFFFF',
        bold: true,
        align: c === 1 ? 'left' : 'center',
        numFmt: c > 1 ? '#,##0' : undefined
      });
    }
  }

  // =========================================================================
  // Sheet 3: Trend (Monthly / Yearly / Custom Range)
  // =========================================================================
  if (report.trendSeries && report.trendSeries.length > 0) {
    const ws3 = wb.addWorksheet('Trend', {
      views: [{ state: 'frozen', ySplit: 3 }]
    });
    ws3.getColumn(1).width = 16;
    ws3.getColumn(2).width = 16;
    for (let c = 3; c <= 8; c++) ws3.getColumn(c).width = 12;

    ws3.mergeCells('A1:H1');
    ws3.getCell('A1').value = `THA ATOLL HOSPITAL — FOREIGN PATIENTS TREND (${report.periodLabel.toUpperCase()})`;
    styleCell(ws3.getCell('A1'), { fill: 'FF0F172A', fontColor: 'FFFFFFFF', bold: true, size: 11, align: 'left' });

    ['Period', 'Detail', 'OPD M', 'OPD F', 'OPD Total', 'IPD M', 'IPD F', 'IPD Total'].forEach((h, i) => {
      ws3.getCell(3, i + 1).value = h;
      styleCell(ws3.getCell(3, i + 1), { fill: 'FFF1F5F9', bold: true, align: i < 2 ? 'left' : 'center' });
    });

    const tFirst = 4;
    report.trendSeries.forEach((pt, idx) => {
      const rn = tFirst + idx;
      const fill = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
      ws3.getCell(rn, 1).value = pt.label;
      ws3.getCell(rn, 2).value = pt.subLabel;
      ws3.getCell(rn, 3).value = pt.opdMale;
      ws3.getCell(rn, 4).value = pt.opdFemale;
      ws3.getCell(rn, 5).value = { formula: `C${rn}+D${rn}`, result: pt.opdTotal };
      ws3.getCell(rn, 6).value = pt.ipdMale;
      ws3.getCell(rn, 7).value = pt.ipdFemale;
      ws3.getCell(rn, 8).value = { formula: `F${rn}+G${rn}`, result: pt.ipdTotal };
      for (let c = 1; c <= 8; c++) {
        styleCell(ws3.getCell(rn, c), {
          fill,
          align: c <= 2 ? 'left' : 'center',
          bold: c === 5 || c === 8,
          numFmt: c >= 3 ? '#,##0' : undefined
        });
      }
    });

    const tLast = tFirst + report.trendSeries.length - 1;
    const tTot = tLast + 1;
    ws3.getCell(tTot, 1).value = 'TOTAL';
    ws3.getCell(tTot, 2).value = '';
    ws3.getCell(tTot, 3).value = { formula: `SUM(C${tFirst}:C${tLast})`, result: report.opdTotals.male };
    ws3.getCell(tTot, 4).value = { formula: `SUM(D${tFirst}:D${tLast})`, result: report.opdTotals.female };
    ws3.getCell(tTot, 5).value = { formula: `C${tTot}+D${tTot}`, result: report.opdTotals.total };
    ws3.getCell(tTot, 6).value = { formula: `SUM(F${tFirst}:F${tLast})`, result: report.ipdTotals.male };
    ws3.getCell(tTot, 7).value = { formula: `SUM(G${tFirst}:G${tLast})`, result: report.ipdTotals.female };
    ws3.getCell(tTot, 8).value = { formula: `F${tTot}+G${tTot}`, result: report.ipdTotals.total };
    for (let c = 1; c <= 8; c++) {
      styleCell(ws3.getCell(tTot, c), {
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
