import { getPool, sql } from '../db.js';
import { AGE_BANDS, MONTH_SHORT, daysInMonth, getAgeBandKey, pad2 } from '../constants.js';
import {
  UNMAPPED_DEPT,
  getOrderedDepartments,
  getSanitizedAncPrefixes,
  resolveDepartmentKey
} from './mappingEngine.js';

const CACHE_TTL_CURRENT_MS = Number(process.env.CACHE_TTL_CURRENT_SEC || 60) * 1000;
const CACHE_TTL_HISTORICAL_MS = Number(process.env.CACHE_TTL_HISTORICAL_SEC || 600) * 1000;

const cache = new Map();

export function clearReportCache() {
  cache.clear();
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, isHistorical) {
  const ttl = isHistorical ? CACHE_TTL_HISTORICAL_MS : CACHE_TTL_CURRENT_MS;
  cache.set(key, { value, expiresAt: Date.now() + ttl });
}

function createEmptyAgeMatrix() {
  const bands = {};
  for (const b of AGE_BANDS) {
    bands[b.key] = { M: 0, F: 0, total: 0 };
  }
  return {
    bands,
    male: 0,
    female: 0,
    childrenM: 0,
    childrenF: 0,
    adultsM: 0,
    adultsF: 0,
    total: 0
  };
}

function addCountToMatrix(mat, ageBandKey, sex, count) {
  const b = mat.bands[ageBandKey];
  if (!b) return;
  const bandMeta = AGE_BANDS.find((x) => x.key === ageBandKey);
  if (sex === 'M') {
    b.M += count;
    mat.male += count;
    if (bandMeta?.isChild) mat.childrenM += count;
    else mat.adultsM += count;
  } else {
    b.F += count;
    mat.female += count;
    if (bandMeta?.isChild) mat.childrenF += count;
    else mat.adultsF += count;
  }
  b.total += count;
  mat.total += count;
}

function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * Fetches pre-aggregated CONSULTED visits (CalledStatus = 2 ONLY; excludes Missed=3, Called=1, Waiting=0)
 * from dbo.qWaitingTokens for [startStr, endStr), deduplicated to 1 visit per (Patient, Doctor, Day)
 * while still counting each different doctor a patient visits on the same day.
 */
async function fetchAggregatedRows(startStr, endStr) {
  const pool = await getPool();
  const prefixes = getSanitizedAncPrefixes();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startStr);
  req.input('EndDate', sql.VarChar(25), endStr);

  const likeClauses = prefixes.map((p, idx) => {
    const param = `anc${idx}`;
    req.input(param, sql.VarChar(15), `${p}%`);
    return `d.IcdCode LIKE @${param}`;
  });
  const ancCondition = likeClauses.length > 0 ? likeClauses.join(' OR ') : '1 = 0';

  const query = `
    DECLARE @StartDT DATETIME, @EndDT DATETIME;
    SET @StartDT = CONVERT(DATETIME, @StartDate, 120);
    SET @EndDT   = CONVERT(DATETIME, @EndDate, 120);

    DECLARE @MinCaseID INT, @MaxCaseID INT;
    SELECT @MinCaseID = MIN(CaseID), @MaxCaseID = MAX(CaseID)
    FROM dbo.CaseDetail WITH (NOLOCK)
    WHERE ConsultDate >= DATEADD(DAY, -1, @StartDT) AND ConsultDate < DATEADD(DAY, 2, @EndDT);

    WITH AncByPtDocDay AS (
      SELECT DISTINCT
        c.HospNo,
        LTRIM(RTRIM(ISNULL(c.DocId, ''))) AS DocId,
        CONVERT(VARCHAR(10), c.ConsultDate, 120) AS ConsultDay
      FROM dbo.CaseDetail c WITH (NOLOCK)
      LEFT JOIN dbo.CaseDetailDiagnosis d WITH (NOLOCK)
        ON d.CaseId = c.CaseID AND d.CaseId BETWEEN @MinCaseID AND @MaxCaseID
      WHERE @MinCaseID IS NOT NULL
        AND c.CaseID BETWEEN @MinCaseID AND @MaxCaseID
        AND (ISNULL(c.IsANC, 0) = 1 OR (${ancCondition}))
    )
    SELECT
      MONTH(q.generatedTime) AS MonthNum,
      DAY(q.generatedTime)   AS DayNum,
      LTRIM(RTRIM(ISNULL(q.Doctor, ''))) AS DocId,
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unknown Doctor)'))) AS MPName,
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))) AS MPDesig,
      UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) AS Sex,
      dbo.fnCalAge(p.DOB, q.generatedTime) AS AgeYears,
      CASE WHEN a.HospNo IS NOT NULL THEN 1 ELSE 0 END AS IsAncCase,
      COUNT(DISTINCT q.HospNo) AS VisitCount
    FROM dbo.qWaitingTokens q WITH (NOLOCK)
    INNER JOIN dbo.ptInfo p WITH (NOLOCK) ON q.HospNo = p.ptIdxNo
    LEFT JOIN dbo.mpInfo m WITH (NOLOCK) ON q.Doctor = m.MPID
    LEFT JOIN AncByPtDocDay a
      ON a.HospNo = q.HospNo
      AND a.DocId = LTRIM(RTRIM(ISNULL(q.Doctor, '')))
      AND a.ConsultDay = CONVERT(VARCHAR(10), q.generatedTime, 120)
    WHERE q.generatedTime >= @StartDT
      AND q.generatedTime < @EndDT
      AND q.CalledStatus = 2
      AND q.HospNo > 0
      AND q.Canceled_Date IS NULL
    GROUP BY
      MONTH(q.generatedTime),
      DAY(q.generatedTime),
      LTRIM(RTRIM(ISNULL(q.Doctor, ''))),
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unknown Doctor)'))),
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))),
      UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))),
      dbo.fnCalAge(p.DOB, q.generatedTime),
      CASE WHEN a.HospNo IS NOT NULL THEN 1 ELSE 0 END;
  `;

  const result = await req.query(query);
  return result.recordset || [];
}

/**
 * Finds Consulted (CalledStatus = 2) visits for a single day [startStr, endStr)
 * that do NOT have a matching CaseDetail entry saved for that patient + doctor on that day.
 */
async function fetchMissingCaseEntriesForDay(startStr, endStr) {
  const pool = await getPool();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startStr);
  req.input('EndDate', sql.VarChar(25), endStr);

  const query = `
    DECLARE @StartDT DATETIME, @EndDT DATETIME;
    SET @StartDT = CONVERT(DATETIME, @StartDate, 120);
    SET @EndDT   = CONVERT(DATETIME, @EndDate, 120);

    DECLARE @MinCaseID INT, @MaxCaseID INT;
    SELECT @MinCaseID = MIN(CaseID), @MaxCaseID = MAX(CaseID)
    FROM dbo.CaseDetail WITH (NOLOCK)
    WHERE ConsultDate >= @StartDT AND ConsultDate < @EndDT;

    WITH DayCases AS (
      SELECT DISTINCT
        c.HospNo,
        LTRIM(RTRIM(ISNULL(c.DocId, ''))) AS DocId
      FROM dbo.CaseDetail c WITH (NOLOCK)
      WHERE @MinCaseID IS NOT NULL
        AND c.CaseID BETWEEN @MinCaseID AND @MaxCaseID
        AND c.ConsultDate >= @StartDT AND c.ConsultDate < @EndDT
    ),
    ConsultedPerPtDoc AS (
      SELECT
        q.HospNo,
        LTRIM(RTRIM(ISNULL(q.Doctor, ''))) AS DocId,
        MIN(q.Id) AS TokenId,
        MIN(q.Token) AS TokenNo,
        MIN(q.generatedTime) AS GeneratedTime,
        MAX(q.BillId) AS BillId,
        MAX(q.Updated_User) AS ConsultedBy,
        MAX(q.Updated_Date) AS ConsultedAt
      FROM dbo.qWaitingTokens q WITH (NOLOCK)
      WHERE q.generatedTime >= @StartDT
        AND q.generatedTime < @EndDT
        AND q.CalledStatus = 2
        AND q.HospNo > 0
        AND q.Canceled_Date IS NULL
      GROUP BY q.HospNo, LTRIM(RTRIM(ISNULL(q.Doctor, '')))
    )
    SELECT
      q.TokenId,
      q.TokenNo,
      q.HospNo,
      LTRIM(RTRIM(ISNULL(p.ptName, ''))) AS PatientName,
      UPPER(LTRIM(RTRIM(ISNULL(p.Sex, '')))) AS Sex,
      dbo.fnCalAge(p.DOB, q.GeneratedTime) AS AgeYears,
      q.DocId,
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unknown Doctor)'))) AS DoctorName,
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))) AS Designation,
      q.BillId,
      q.GeneratedTime,
      q.ConsultedBy,
      q.ConsultedAt
    FROM ConsultedPerPtDoc q
    LEFT JOIN DayCases dc ON dc.HospNo = q.HospNo AND dc.DocId = q.DocId
    LEFT JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = q.HospNo
    LEFT JOIN dbo.mpInfo m WITH (NOLOCK) ON m.MPID = q.DocId
    WHERE dc.HospNo IS NULL
    ORDER BY DoctorName, q.GeneratedTime;
  `;

  const result = await req.query(query);
  const allDepts = getOrderedDepartments(true);
  const deptNameByKey = Object.fromEntries(allDepts.map((d) => [d.key, d.name]));

  return (result.recordset || []).map((r) => {
    const deptKey = resolveDepartmentKey(r.DocId, r.Designation, false);
    const deptName =
      deptKey === 'obgyn_other' || deptKey === 'obgyn_anc'
        ? 'Obstetrics & gynaecology'
        : (deptNameByKey[deptKey] || 'Other / Unmapped');
    return {
      tokenId: Number(r.TokenId),
      tokenNo: Number(r.TokenNo),
      hospNo: Number(r.HospNo),
      patientName: r.PatientName,
      sex: r.Sex,
      ageYears: Number(r.AgeYears ?? 0),
      docId: r.DocId,
      doctorName: r.DoctorName,
      designation: r.Designation,
      departmentKey: deptKey,
      departmentName: deptName,
      billId: r.BillId ? Number(r.BillId) : 0,
      generatedTime: r.GeneratedTime,
      consultedBy: r.ConsultedBy || '',
      consultedAt: r.ConsultedAt
    };
  });
}

function buildSummaryFromRows(rows, includeAllConfigured = false) {
  const allDepts = getOrderedDepartments(true);
  const deptMap = new Map();
  for (const d of allDepts) {
    deptMap.set(d.key, {
      meta: d,
      matrix: createEmptyAgeMatrix()
    });
  }

  const grandTotals = createEmptyAgeMatrix();
  const doctorMap = new Map();

  for (const r of rows) {
    const cnt = Number(r.VisitCount || 0);
    if (cnt <= 0) continue;
    const sex = r.Sex === 'M' ? 'M' : 'F';
    const bandKey = getAgeBandKey(r.AgeYears);
    const deptKey = resolveDepartmentKey(r.DocId, r.MPDesig, Boolean(r.IsAncCase));
    const entry = deptMap.get(deptKey) || deptMap.get(UNMAPPED_DEPT.key);

    addCountToMatrix(entry.matrix, bandKey, sex, cnt);
    addCountToMatrix(grandTotals, bandKey, sex, cnt);

    const docKey = `${r.DocId}__${deptKey}`;
    if (!doctorMap.has(docKey)) {
      doctorMap.set(docKey, {
        docId: r.DocId,
        name: r.MPName,
        designation: r.MPDesig,
        departmentKey: deptKey,
        departmentName: entry.meta.name,
        male: 0,
        female: 0,
        total: 0
      });
    }
    const docEntry = doctorMap.get(docKey);
    if (sex === 'M') docEntry.male += cnt;
    else docEntry.female += cnt;
    docEntry.total += cnt;
  }

  const activeDepartments = [];
  for (const d of allDepts) {
    const entry = deptMap.get(d.key);
    const shouldInclude = includeAllConfigured
      ? d.alwaysShow || entry.matrix.total > 0
      : d.alwaysShow || entry.matrix.total > 0;
    if (shouldInclude) {
      activeDepartments.push({
        key: d.key,
        name: d.name,
        shortName: d.shortName,
        order: d.order,
        alwaysShow: d.alwaysShow,
        badgeColor: d.badgeColor,
        excelHeaderFill: d.excelHeaderFill,
        excelAltFill: d.excelAltFill,
        ...entry.matrix
      });
    }
  }

  const doctors = Array.from(doctorMap.values()).sort((a, b) => b.total - a.total);
  const unmappedCount = deptMap.get(UNMAPPED_DEPT.key)?.matrix.total || 0;

  return {
    ageBands: AGE_BANDS,
    totals: grandTotals,
    departments: activeDepartments,
    doctors,
    unmappedCount
  };
}

export async function getDailyReport(dateStr, forceRefresh = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }
  const cacheKey = `daily:${dateStr}`;
  if (!forceRefresh) {
    const hit = getCached(cacheKey);
    if (hit) return { ...hit, fromCache: true };
  }

  const [y, m, d] = dateStr.split('-').map(Number);
  const nextDate = new Date(y, m - 1, d + 1);
  const startStr = `${dateStr} 00:00:00`;
  const endStr = `${nextDate.getFullYear()}-${pad2(nextDate.getMonth() + 1)}-${pad2(nextDate.getDate())} 00:00:00`;

  const [rows, missingCaseEntries] = await Promise.all([
    fetchAggregatedRows(startStr, endStr),
    fetchMissingCaseEntriesForDay(startStr, endStr)
  ]);
  const summary = buildSummaryFromRows(rows, true);

  const todayStr = localDateStr();
  const payload = {
    date: dateStr,
    year: y,
    month: m,
    day: d,
    generatedAt: new Date().toISOString(),
    ...summary,
    missingCaseEntries
  };

  setCached(cacheKey, payload, dateStr < todayStr);
  return { ...payload, fromCache: false };
}

export async function getMonthlyReport(year, month, forceRefresh = false) {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || y < 2000 || y > 2100 || !Number.isInteger(m) || m < 1 || m > 12) {
    throw new Error('Invalid year or month.');
  }
  const cacheKey = `monthly:${y}-${pad2(m)}`;
  if (!forceRefresh) {
    const hit = getCached(cacheKey);
    if (hit) return { ...hit, fromCache: true };
  }

  const totalDays = daysInMonth(y, m);
  const nextY = m === 12 ? y + 1 : y;
  const nextM = m === 12 ? 1 : m + 1;
  const startStr = `${y}-${pad2(m)}-01 00:00:00`;
  const endStr = `${nextY}-${pad2(nextM)}-01 00:00:00`;

  const rows = await fetchAggregatedRows(startStr, endStr);
  const summary = buildSummaryFromRows(rows, true);

  // Build day-by-day series & department-by-day-by-ageBand grid
  const dailySeries = [];
  for (let day = 1; day <= totalDays; day++) {
    const dt = new Date(y, m - 1, day);
    dailySeries.push({
      day,
      date: `${y}-${pad2(m)}-${pad2(day)}`,
      weekday: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      isFriday: dt.getDay() === 5,
      male: 0,
      female: 0,
      total: 0
    });
  }

  // Per-department daily matrix: deptKey -> { days: number[totalDays], bandDays: { [bandKey]: { M: number[], F: number[] } } }
  const deptDailyMap = new Map();
  for (const dept of summary.departments) {
    const bandDays = {};
    for (const b of AGE_BANDS) {
      bandDays[b.key] = {
        M: Array(totalDays).fill(0),
        F: Array(totalDays).fill(0)
      };
    }
    deptDailyMap.set(dept.key, {
      key: dept.key,
      name: dept.name,
      shortName: dept.shortName,
      badgeColor: dept.badgeColor,
      dailyTotals: Array(totalDays).fill(0),
      bandDays,
      total: dept.total,
      male: dept.male,
      female: dept.female
    });
  }

  for (const r of rows) {
    const cnt = Number(r.VisitCount || 0);
    const dayIdx = Number(r.DayNum) - 1;
    if (cnt <= 0 || dayIdx < 0 || dayIdx >= totalDays) continue;
    const sex = r.Sex === 'M' ? 'M' : 'F';
    const bandKey = getAgeBandKey(r.AgeYears);
    const deptKey = resolveDepartmentKey(r.DocId, r.MPDesig, Boolean(r.IsAncCase));

    if (sex === 'M') dailySeries[dayIdx].male += cnt;
    else dailySeries[dayIdx].female += cnt;
    dailySeries[dayIdx].total += cnt;

    const dd = deptDailyMap.get(deptKey) || deptDailyMap.get(UNMAPPED_DEPT.key);
    if (dd) {
      dd.dailyTotals[dayIdx] += cnt;
      dd.bandDays[bandKey][sex][dayIdx] += cnt;
    }
  }

  const now = new Date();
  const isHistorical = y < now.getFullYear() || (y === now.getFullYear() && m < now.getMonth() + 1);

  const payload = {
    year: y,
    month: m,
    daysInMonth: totalDays,
    populatedDays: dailySeries.filter((d) => d.total > 0).length,
    generatedAt: new Date().toISOString(),
    ...summary,
    dailySeries,
    departmentDaily: Array.from(deptDailyMap.values())
  };

  setCached(cacheKey, payload, isHistorical);
  return { ...payload, fromCache: false };
}

export async function getYearlyReport(year, forceRefresh = false) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    throw new Error('Invalid year.');
  }
  const cacheKey = `yearly:${y}`;
  if (!forceRefresh) {
    const hit = getCached(cacheKey);
    if (hit) return { ...hit, fromCache: true };
  }

  const startStr = `${y}-01-01 00:00:00`;
  const endStr = `${y + 1}-01-01 00:00:00`;

  const rows = await fetchAggregatedRows(startStr, endStr);
  const summary = buildSummaryFromRows(rows, true);

  // Build 12-month series + per-month department totals & per-month full grids for Excel export
  const monthlySeries = MONTH_SHORT.map((label, idx) => ({
    month: idx + 1,
    label,
    male: 0,
    female: 0,
    total: 0
  }));

  const deptMonthlyMap = new Map();
  for (const dept of summary.departments) {
    const bandMonths = {};
    for (const b of AGE_BANDS) {
      bandMonths[b.key] = {
        M: Array(12).fill(0),
        F: Array(12).fill(0)
      };
    }
    deptMonthlyMap.set(dept.key, {
      key: dept.key,
      name: dept.name,
      shortName: dept.shortName,
      badgeColor: dept.badgeColor,
      excelHeaderFill: dept.excelHeaderFill,
      excelAltFill: dept.excelAltFill,
      monthlyTotals: Array(12).fill(0),
      bandMonths,
      total: dept.total,
      male: dept.male,
      female: dept.female
    });
  }

  // Also keep per-month day-level breakdown for instant full-year Excel generation without re-querying DB
  const monthlyDayMatrices = Array.from({ length: 12 }, (_, idx) => {
    const numDays = daysInMonth(y, idx + 1);
    const deptsObj = {};
    for (const dept of summary.departments) {
      const bandDays = {};
      for (const b of AGE_BANDS) {
        bandDays[b.key] = { M: Array(numDays).fill(0), F: Array(numDays).fill(0) };
      }
      deptsObj[dept.key] = bandDays;
    }
    return { month: idx + 1, daysInMonth: numDays, depts: deptsObj };
  });

  for (const r of rows) {
    const cnt = Number(r.VisitCount || 0);
    const mIdx = Number(r.MonthNum) - 1;
    const dIdx = Number(r.DayNum) - 1;
    if (cnt <= 0 || mIdx < 0 || mIdx >= 12) continue;
    const sex = r.Sex === 'M' ? 'M' : 'F';
    const bandKey = getAgeBandKey(r.AgeYears);
    const deptKey = resolveDepartmentKey(r.DocId, r.MPDesig, Boolean(r.IsAncCase));

    if (sex === 'M') monthlySeries[mIdx].male += cnt;
    else monthlySeries[mIdx].female += cnt;
    monthlySeries[mIdx].total += cnt;

    const dm = deptMonthlyMap.get(deptKey) || deptMonthlyMap.get(UNMAPPED_DEPT.key);
    if (dm) {
      dm.monthlyTotals[mIdx] += cnt;
      dm.bandMonths[bandKey][sex][mIdx] += cnt;
    }

    const mdm = monthlyDayMatrices[mIdx];
    if (dIdx >= 0 && dIdx < mdm.daysInMonth && mdm.depts[deptKey]) {
      mdm.depts[deptKey][bandKey][sex][dIdx] += cnt;
    }
  }

  const isHistorical = y < new Date().getFullYear();

  const payload = {
    year: y,
    generatedAt: new Date().toISOString(),
    ...summary,
    monthlySeries,
    departmentMonthly: Array.from(deptMonthlyMap.values()),
    _monthlyDayMatrices: monthlyDayMatrices
  };

  setCached(cacheKey, payload, isHistorical);
  return { ...payload, fromCache: false };
}

export async function getDoctorsForYear(year) {
  const y = Number(year);
  const startStr = `${y}-01-01 00:00:00`;
  const endStr = `${y + 1}-01-01 00:00:00`;
  const pool = await getPool();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startStr);
  req.input('EndDate', sql.VarChar(25), endStr);

  const res = await req.query(`
    DECLARE @StartDT DATETIME, @EndDT DATETIME;
    SET @StartDT = CONVERT(DATETIME, @StartDate, 120);
    SET @EndDT   = CONVERT(DATETIME, @EndDate, 120);

    SELECT
      LTRIM(RTRIM(ISNULL(q.Doctor, ''))) AS docId,
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unknown)'))) AS name,
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))) AS designation,
      ISNULL(m.MPIsActive, 0) AS isActive,
      COUNT(DISTINCT CONVERT(VARCHAR(10), q.generatedTime, 120) + '_' + CAST(q.HospNo AS VARCHAR(20))) AS visits
    FROM dbo.qWaitingTokens q WITH (NOLOCK)
    LEFT JOIN dbo.mpInfo m WITH (NOLOCK) ON q.Doctor = m.MPID
    WHERE q.generatedTime >= @StartDT
      AND q.generatedTime < @EndDT
      AND q.CalledStatus = 2
      AND q.HospNo > 0
      AND q.Canceled_Date IS NULL
    GROUP BY
      LTRIM(RTRIM(ISNULL(q.Doctor, ''))),
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unknown)'))),
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))),
      ISNULL(m.MPIsActive, 0)
    ORDER BY visits DESC
  `);

  const allDepts = getOrderedDepartments(true);
  const deptNameByKey = Object.fromEntries(allDepts.map((d) => [d.key, d.name]));

  return (res.recordset || []).map((row) => {
    const resolvedKey = resolveDepartmentKey(row.docId, row.designation, false);
    const isObgyn = resolvedKey === 'obgyn_other' || resolvedKey === 'obgyn_anc';
    return {
      docId: row.docId,
      name: row.name,
      designation: row.designation,
      isActive: Boolean(row.isActive),
      visits: Number(row.visits || 0),
      resolvedDepartmentKey: isObgyn ? 'obgyn_auto' : resolvedKey,
      resolvedDepartmentName: isObgyn
        ? 'OB/GYN (Auto ANC / Other Gynae)'
        : (deptNameByKey[resolvedKey] || 'Other / Unmapped'),
      isUnmapped: resolvedKey === UNMAPPED_DEPT.key
    };
  });
}
