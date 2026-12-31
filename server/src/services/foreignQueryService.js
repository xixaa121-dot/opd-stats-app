import { getPool, sql } from '../db.js';
import { MONTH_FULL, MONTH_SHORT, daysInMonth, pad2 } from '../constants.js';
import {
  UNMAPPED_DEPT,
  getOrderedDepartments,
  getSanitizedAncPrefixes,
  resolveDepartmentKey
} from './mappingEngine.js';
import { IPD_SPECIALTY_CATALOG } from './ipdQueryService.js';

// In HIS_V3_9 dbo.Atolls, atollcode = 23 is 'FOREIGN' ('Foriegners').
export const FOREIGN_ATOLL_CODE = 23;

const CACHE_TTL_CURRENT_MS = Number(process.env.CACHE_TTL_CURRENT_SEC || 60) * 1000;
const CACHE_TTL_HISTORICAL_MS = Number(process.env.CACHE_TTL_HISTORICAL_SEC || 600) * 1000;

const foreignCache = new Map();

export function clearForeignCache() {
  foreignCache.clear();
}

function getCached(key) {
  const entry = foreignCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    foreignCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, isHistorical) {
  const ttl = isHistorical ? CACHE_TTL_HISTORICAL_MS : CACHE_TTL_CURRENT_MS;
  foreignCache.set(key, { value, expiresAt: Date.now() + ttl });
}

function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function nextDayStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + 1);
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function isValidIsoDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function resolveIpdSpecialtyMeta(rawName) {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) {
    return { key: 'unspecified', name: 'Unspecified', shortName: 'Unspec.', order: 99, badgeColor: '#64748b' };
  }
  const lower = cleaned.toLowerCase().replace(/\s+/g, ' ');
  for (const spec of IPD_SPECIALTY_CATALOG) {
    if (spec.matchers.includes(lower)) {
      return {
        key: spec.key,
        name: spec.name,
        shortName: spec.shortName,
        order: spec.order,
        badgeColor: spec.badgeColor
      };
    }
  }
  const slug = lower.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'other';
  return {
    key: `custom_${slug}`,
    name: cleaned,
    shortName: cleaned.length > 10 ? `${cleaned.slice(0, 9)}.` : cleaned,
    order: 50,
    badgeColor: '#475569'
  };
}

function normalizeCountryName(rawName) {
  const s = String(rawName || '').trim();
  if (!s) return 'Unspecified / Foreign';
  const lower = s.toLowerCase();
  if (lower === 'foriegners' || lower === 'foreigners' || lower === 'nothers') return 'Unspecified / Foreign';
  if (lower === 'abroad') return 'Abroad (Unspecified)';
  return s;
}

function resolvePeriodParams({ mode, date, year, month, startDate, endDate }) {
  const m = String(mode || 'monthly').toLowerCase();
  const now = new Date();
  const todayStr = localDateStr(now);

  if (m === 'daily') {
    const target = String(date || todayStr);
    if (!isValidIsoDate(target)) throw new Error('Invalid date format. Expected YYYY-MM-DD.');
    const [y, mo, d] = target.split('-').map(Number);
    const nextStr = nextDayStr(target);
    return {
      mode: 'daily',
      periodKey: `foreign:daily:${target}`,
      periodLabel: target,
      fileSlug: target,
      startDate: target,
      endDate: target,
      startSql: `${target} 00:00:00`,
      endSql: `${nextStr} 00:00:00`,
      year: y,
      month: mo,
      day: d,
      isHistorical: target < todayStr
    };
  }

  if (m === 'monthly') {
    const y = Number(year || now.getFullYear());
    const mo = Number(month || now.getMonth() + 1);
    if (!Number.isInteger(y) || y < 2005 || y > 2100) throw new Error('Invalid year.');
    if (!Number.isInteger(mo) || mo < 1 || mo > 12) throw new Error('Invalid month (1-12).');
    const dim = daysInMonth(y, mo);
    const startIso = `${y}-${pad2(mo)}-01`;
    const endIso = `${y}-${pad2(mo)}-${pad2(dim)}`;
    const nextY = mo === 12 ? y + 1 : y;
    const nextMo = mo === 12 ? 1 : mo + 1;
    const endExclusive = `${nextY}-${pad2(nextMo)}-01`;
    return {
      mode: 'monthly',
      periodKey: `foreign:monthly:${y}-${pad2(mo)}`,
      periodLabel: `${MONTH_FULL[mo - 1]} ${y}`,
      fileSlug: `${y}_${pad2(mo)}`,
      startDate: startIso,
      endDate: endIso,
      startSql: `${startIso} 00:00:00`,
      endSql: `${endExclusive} 00:00:00`,
      year: y,
      month: mo,
      daysInMonth: dim,
      isHistorical: y < now.getFullYear() || (y === now.getFullYear() && mo < now.getMonth() + 1)
    };
  }

  if (m === 'yearly') {
    const y = Number(year || now.getFullYear());
    if (!Number.isInteger(y) || y < 2005 || y > 2100) throw new Error('Invalid year.');
    return {
      mode: 'yearly',
      periodKey: `foreign:yearly:${y}`,
      periodLabel: `Year ${y}`,
      fileSlug: `${y}`,
      startDate: `${y}-01-01`,
      endDate: `${y}-12-31`,
      startSql: `${y}-01-01 00:00:00`,
      endSql: `${y + 1}-01-01 00:00:00`,
      year: y,
      isHistorical: y < now.getFullYear()
    };
  }

  if (m === 'range') {
    const s = String(startDate || '');
    const e = String(endDate || '');
    if (!isValidIsoDate(s) || !isValidIsoDate(e)) {
      throw new Error('Invalid custom date range. Expected YYYY-MM-DD startDate and endDate.');
    }
    if (s > e) throw new Error('Start date must be on or before end date.');
    const nextStr = nextDayStr(e);
    return {
      mode: 'range',
      periodKey: `foreign:range:${s}_${e}`,
      periodLabel: `${s} to ${e}`,
      fileSlug: `${s}_to_${e}`,
      startDate: s,
      endDate: e,
      startSql: `${s} 00:00:00`,
      endSql: `${nextStr} 00:00:00`,
      isHistorical: e < todayStr
    };
  }

  throw new Error('Invalid mode. Expected daily, monthly, yearly, or range.');
}

/**
 * Fetches Foreign Patient OPD visits (ptInfo.RegAtoll = 23) using the exact same
 * unified Consulted/CaseDetail deduplication rule as the main OPD reports.
 */
async function fetchForeignOpdRows(startStr, endStr) {
  const pool = await getPool();
  const prefixes = getSanitizedAncPrefixes();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startStr);
  req.input('EndDate', sql.VarChar(25), endStr);
  req.input('ForeignAtoll', sql.Int, FOREIGN_ATOLL_CODE);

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

    WITH UnifiedVisits AS (
      SELECT
        CONVERT(VARCHAR(10), q.generatedTime, 120) AS VisitDay,
        YEAR(q.generatedTime)  AS YearNum,
        MONTH(q.generatedTime) AS MonthNum,
        DAY(q.generatedTime)   AS DayNum,
        q.HospNo,
        LTRIM(RTRIM(ISNULL(q.Doctor, ''))) AS DocId
      FROM dbo.qWaitingTokens q WITH (NOLOCK)
      WHERE q.generatedTime >= @StartDT
        AND q.generatedTime < @EndDT
        AND q.CalledStatus = 2
        AND q.HospNo > 0
        AND q.Canceled_Date IS NULL
      GROUP BY
        CONVERT(VARCHAR(10), q.generatedTime, 120),
        YEAR(q.generatedTime),
        MONTH(q.generatedTime),
        DAY(q.generatedTime),
        q.HospNo,
        LTRIM(RTRIM(ISNULL(q.Doctor, '')))

      UNION ALL

      SELECT
        CONVERT(VARCHAR(10), c.ConsultDate, 120) AS VisitDay,
        YEAR(c.ConsultDate)  AS YearNum,
        MONTH(c.ConsultDate) AS MonthNum,
        DAY(c.ConsultDate)   AS DayNum,
        c.HospNo,
        LTRIM(RTRIM(ISNULL(c.DocId, ''))) AS DocId
      FROM dbo.CaseDetail c WITH (NOLOCK)
      WHERE c.ConsultDate >= @StartDT
        AND c.ConsultDate < @EndDT
        AND c.HospNo > 0
      GROUP BY
        CONVERT(VARCHAR(10), c.ConsultDate, 120),
        YEAR(c.ConsultDate),
        MONTH(c.ConsultDate),
        DAY(c.ConsultDate),
        c.HospNo,
        LTRIM(RTRIM(ISNULL(c.DocId, '')))
    ),
    DedupVisits AS (
      SELECT DISTINCT VisitDay, YearNum, MonthNum, DayNum, HospNo, DocId
      FROM UnifiedVisits
    ),
    AncByPtDocDay AS (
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
      v.VisitDay,
      v.YearNum,
      v.MonthNum,
      v.DayNum,
      v.DocId,
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))) AS MPDesig,
      LTRIM(RTRIM(ISNULL(i.islandname, ''))) AS CountryName,
      CASE
        WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 'M'
        ELSE 'F'
      END AS Sex,
      CASE WHEN a.HospNo IS NOT NULL THEN 1 ELSE 0 END AS IsAncCase,
      COUNT(*) AS VisitCount
    FROM DedupVisits v
    INNER JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = v.HospNo AND p.RegAtoll = @ForeignAtoll
    LEFT JOIN dbo.island i WITH (NOLOCK) ON i.islandcode = p.RegIsland
    LEFT JOIN dbo.mpInfo m WITH (NOLOCK) ON m.MPID = v.DocId
    LEFT JOIN AncByPtDocDay a
      ON a.HospNo = v.HospNo
      AND a.DocId = v.DocId
      AND a.ConsultDay = v.VisitDay
    GROUP BY
      v.VisitDay,
      v.YearNum,
      v.MonthNum,
      v.DayNum,
      v.DocId,
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))),
      LTRIM(RTRIM(ISNULL(i.islandname, ''))),
      CASE
        WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 'M'
        ELSE 'F'
      END,
      CASE WHEN a.HospNo IS NOT NULL THEN 1 ELSE 0 END
  `;

  const result = await req.query(query);
  return result.recordset || [];
}

/**
 * Fetches Foreign Patient IPD Admissions (ptInfo.RegAtoll = 23) from dbo.tblIPDAdmission.
 */
async function fetchForeignIpdRows(startStr, endStr) {
  const pool = await getPool();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startStr);
  req.input('EndDate', sql.VarChar(25), endStr);
  req.input('ForeignAtoll', sql.Int, FOREIGN_ATOLL_CODE);

  const query = `
    DECLARE @StartDT DATETIME, @EndDT DATETIME;
    SET @StartDT = CONVERT(DATETIME, @StartDate, 120);
    SET @EndDT   = CONVERT(DATETIME, @EndDate, 120);

    SELECT
      CONVERT(VARCHAR(10), a.AdmitDate, 120) AS AdmitDay,
      YEAR(a.AdmitDate)  AS YearNum,
      MONTH(a.AdmitDate) AS MonthNum,
      DAY(a.AdmitDate)   AS DayNum,
      LTRIM(RTRIM(ISNULL(t.TypeOfAdmission, ''))) AS RawSpecialty,
      LTRIM(RTRIM(ISNULL(i.islandname, ''))) AS CountryName,
      CASE
        WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 'M'
        ELSE 'F'
      END AS Sex,
      COUNT(*) AS AdmitCount
    FROM dbo.tblIPDAdmission a WITH (NOLOCK)
    INNER JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = a.ptIdxNo AND p.RegAtoll = @ForeignAtoll
    LEFT JOIN dbo.island i WITH (NOLOCK) ON i.islandcode = p.RegIsland
    LEFT JOIN dbo.tblIPDTypeOfAdmission t WITH (NOLOCK) ON t.TypeId = a.AdmitedUnder
    WHERE a.AdmitDate >= @StartDT
      AND a.AdmitDate < @EndDT
    GROUP BY
      CONVERT(VARCHAR(10), a.AdmitDate, 120),
      YEAR(a.AdmitDate),
      MONTH(a.AdmitDate),
      DAY(a.AdmitDate),
      LTRIM(RTRIM(ISNULL(t.TypeOfAdmission, ''))),
      LTRIM(RTRIM(ISNULL(i.islandname, ''))),
      CASE
        WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 'M'
        ELSE 'F'
      END
  `;

  const result = await req.query(query);
  return result.recordset || [];
}

function buildTrendSeries(period, opdRows, ipdRows) {
  let series = [];
  let indexLookup = null;

  if (period.mode === 'monthly') {
    const dim = period.daysInMonth;
    series = Array.from({ length: dim }, (_, idx) => {
      const day = idx + 1;
      const dt = new Date(period.year, period.month - 1, day);
      const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
      return {
        key: `${period.year}-${pad2(period.month)}-${pad2(day)}`,
        label: String(day),
        subLabel: weekday,
        opdMale: 0,
        opdFemale: 0,
        opdTotal: 0,
        ipdMale: 0,
        ipdFemale: 0,
        ipdTotal: 0
      };
    });
    indexLookup = (r) => Number(r.DayNum) - 1;
  } else if (period.mode === 'yearly') {
    series = MONTH_SHORT.map((label, idx) => ({
      key: `${period.year}-${pad2(idx + 1)}`,
      label,
      subLabel: MONTH_FULL[idx],
      opdMale: 0,
      opdFemale: 0,
      opdTotal: 0,
      ipdMale: 0,
      ipdFemale: 0,
      ipdTotal: 0
    }));
    indexLookup = (r) => Number(r.MonthNum) - 1;
  } else if (period.mode === 'range') {
    const [sy, sm, sd] = period.startDate.split('-').map(Number);
    const [ey, em, ed] = period.endDate.split('-').map(Number);
    const startDt = new Date(sy, sm - 1, sd);
    const endDt = new Date(ey, em - 1, ed);
    const spanDays = Math.round((endDt - startDt) / 86400000) + 1;
    const map = new Map();

    if (spanDays <= 62) {
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(sy, sm - 1, sd + i);
        const iso = localDateStr(dt);
        map.set(iso, series.length);
        series.push({
          key: iso,
          label: `${pad2(dt.getDate())} ${MONTH_SHORT[dt.getMonth()]}`,
          subLabel: iso,
          opdMale: 0,
          opdFemale: 0,
          opdTotal: 0,
          ipdMale: 0,
          ipdFemale: 0,
          ipdTotal: 0
        });
      }
      indexLookup = (r, isIpd) => {
        const k = isIpd ? r.AdmitDay : r.VisitDay;
        return map.has(k) ? map.get(k) : -1;
      };
    } else {
      const cursor = new Date(sy, sm - 1, 1);
      const endMonth = new Date(ey, em - 1, 1);
      while (cursor <= endMonth) {
        const ym = `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}`;
        map.set(ym, series.length);
        series.push({
          key: ym,
          label: `${MONTH_SHORT[cursor.getMonth()]} ${cursor.getFullYear()}`,
          subLabel: `${MONTH_FULL[cursor.getMonth()]} ${cursor.getFullYear()}`,
          opdMale: 0,
          opdFemale: 0,
          opdTotal: 0,
          ipdMale: 0,
          ipdFemale: 0,
          ipdTotal: 0
        });
        cursor.setMonth(cursor.getMonth() + 1);
      }
      indexLookup = (r) => {
        const ym = `${r.YearNum}-${pad2(r.MonthNum)}`;
        return map.has(ym) ? map.get(ym) : -1;
      };
    }
  } else {
    return [];
  }

  for (const r of opdRows) {
    const idx = indexLookup(r, false);
    if (idx < 0 || idx >= series.length) continue;
    const cnt = Number(r.VisitCount || 0);
    if (r.Sex === 'M') series[idx].opdMale += cnt;
    else series[idx].opdFemale += cnt;
    series[idx].opdTotal += cnt;
  }

  for (const r of ipdRows) {
    const idx = indexLookup(r, true);
    if (idx < 0 || idx >= series.length) continue;
    const cnt = Number(r.AdmitCount || 0);
    if (r.Sex === 'M') series[idx].ipdMale += cnt;
    else series[idx].ipdFemale += cnt;
    series[idx].ipdTotal += cnt;
  }

  return series;
}

/**
 * Generates the Foreign Patients Report (NO age grouping — only Male, Female, Total & Specialties)
 * covering both Foreign OPD consultations and Foreign IPD admissions + nationality breakdown.
 */
export async function getForeignPatientReport(params = {}, refresh = false) {
  const period = resolvePeriodParams(params);
  if (!refresh) {
    const cached = getCached(period.periodKey);
    if (cached) return { ...cached, fromCache: true };
  }

  const [opdRows, ipdRows] = await Promise.all([
    fetchForeignOpdRows(period.startSql, period.endSql),
    fetchForeignIpdRows(period.startSql, period.endSql)
  ]);

  // --- 1. Foreign OPD Specialties (Male / Female / Total) ---
  const orderedDepts = getOrderedDepartments();
  const opdSpecMap = new Map();
  for (const d of orderedDepts) {
    opdSpecMap.set(d.key, {
      key: d.key,
      name: d.name,
      shortName: d.shortName,
      order: d.order,
      badgeColor: d.badgeColor,
      male: 0,
      female: 0,
      total: 0
    });
  }
  opdSpecMap.set(UNMAPPED_DEPT.key, {
    key: UNMAPPED_DEPT.key,
    name: UNMAPPED_DEPT.name,
    shortName: UNMAPPED_DEPT.shortName,
    order: UNMAPPED_DEPT.order,
    badgeColor: UNMAPPED_DEPT.badgeColor,
    male: 0,
    female: 0,
    total: 0
  });

  const opdTotals = { male: 0, female: 0, total: 0 };
  const countryMap = new Map();

  const ensureCountry = (rawName) => {
    const name = normalizeCountryName(rawName);
    let entry = countryMap.get(name);
    if (!entry) {
      entry = {
        country: name,
        opdMale: 0,
        opdFemale: 0,
        opdTotal: 0,
        ipdMale: 0,
        ipdFemale: 0,
        ipdTotal: 0
      };
      countryMap.set(name, entry);
    }
    return entry;
  };

  for (const r of opdRows) {
    const cnt = Number(r.VisitCount || 0);
    if (cnt <= 0) continue;
    const sex = r.Sex === 'M' ? 'M' : 'F';
    const deptKey = resolveDepartmentKey(r.DocId, r.MPDesig, Number(r.IsAncCase) === 1);

    const spec = opdSpecMap.get(deptKey) || opdSpecMap.get(UNMAPPED_DEPT.key);
    if (sex === 'M') {
      spec.male += cnt;
      opdTotals.male += cnt;
    } else {
      spec.female += cnt;
      opdTotals.female += cnt;
    }
    spec.total += cnt;
    opdTotals.total += cnt;

    const cEntry = ensureCountry(r.CountryName);
    if (sex === 'M') cEntry.opdMale += cnt;
    else cEntry.opdFemale += cnt;
    cEntry.opdTotal += cnt;
  }

  const opdSpecialties = Array.from(opdSpecMap.values())
    .filter((d) => d.key !== UNMAPPED_DEPT.key || d.total > 0)
    .sort((a, b) => b.total - a.total || a.order - b.order || a.name.localeCompare(b.name));

  // --- 2. Foreign IPD Admissions Under Specialty (Male / Female / Total) ---
  const ipdSpecMap = new Map();
  for (const s of IPD_SPECIALTY_CATALOG) {
    ipdSpecMap.set(s.key, {
      key: s.key,
      name: s.name,
      shortName: s.shortName,
      order: s.order,
      badgeColor: s.badgeColor,
      male: 0,
      female: 0,
      total: 0
    });
  }

  const ipdTotals = { male: 0, female: 0, total: 0 };

  for (const r of ipdRows) {
    const cnt = Number(r.AdmitCount || 0);
    if (cnt <= 0) continue;
    const sex = r.Sex === 'M' ? 'M' : 'F';
    const meta = resolveIpdSpecialtyMeta(r.RawSpecialty);
    let spec = ipdSpecMap.get(meta.key);
    if (!spec) {
      spec = { ...meta, male: 0, female: 0, total: 0 };
      ipdSpecMap.set(meta.key, spec);
    }
    if (sex === 'M') {
      spec.male += cnt;
      ipdTotals.male += cnt;
    } else {
      spec.female += cnt;
      ipdTotals.female += cnt;
    }
    spec.total += cnt;
    ipdTotals.total += cnt;

    const cEntry = ensureCountry(r.CountryName);
    if (sex === 'M') cEntry.ipdMale += cnt;
    else cEntry.ipdFemale += cnt;
    cEntry.ipdTotal += cnt;
  }

  const ipdSpecialties = Array.from(ipdSpecMap.values()).sort(
    (a, b) => b.total - a.total || a.order - b.order || a.name.localeCompare(b.name)
  );

  const nationalities = Array.from(countryMap.values()).sort(
    (a, b) => (b.opdTotal + b.ipdTotal) - (a.opdTotal + a.ipdTotal) || a.country.localeCompare(b.country)
  );

  const trendSeries = buildTrendSeries(period, opdRows, ipdRows);

  const payload = {
    mode: period.mode,
    periodLabel: period.periodLabel,
    fileSlug: period.fileSlug,
    startDate: period.startDate,
    endDate: period.endDate,
    year: period.year ?? null,
    month: period.month ?? null,
    day: period.day ?? null,
    generatedAt: new Date().toISOString(),
    opdTotals,
    ipdTotals,
    opdSpecialties,
    ipdSpecialties,
    nationalities,
    trendSeries
  };

  setCached(period.periodKey, payload, period.isHistorical);
  return { ...payload, fromCache: false };
}
