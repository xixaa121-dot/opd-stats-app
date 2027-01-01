import { getPool, sql } from '../db.js';
import { AGE_BANDS, MONTH_FULL, MONTH_SHORT, daysInMonth, getAgeBandKey, pad2 } from '../constants.js';
import { resolveDepartmentKey } from './mappingEngine.js';

const CACHE_TTL_CURRENT_MS = Number(process.env.CACHE_TTL_CURRENT_SEC || 60) * 1000;
const CACHE_TTL_HISTORICAL_MS = Number(process.env.CACHE_TTL_HISTORICAL_SEC || 600) * 1000;

const ipdCache = new Map();

export function clearIpdCache() {
  ipdCache.clear();
}

function getCached(key) {
  const entry = ipdCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ipdCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, isHistorical) {
  const ttl = isHistorical ? CACHE_TTL_HISTORICAL_MS : CACHE_TTL_CURRENT_MS;
  ipdCache.set(key, { value, expiresAt: Date.now() + ttl });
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

/**
 * Canonical IPD specialty definitions matching dbo.tblIPDTypeOfAdmission.
 * Note: HIS_V3_9 contains duplicate TypeId entries (1..8 and 9..16) with identical
 * TypeOfAdmission labels, plus a spelling quirk ("Obsteric and Gynocology").
 * Normalizing by label merges duplicate TypeIds cleanly and preserves full parity with HIS.
 */
export const IPD_SPECIALTY_CATALOG = [
  {
    key: 'general',
    name: 'General',
    shortName: 'General',
    order: 1,
    badgeColor: '#0284c7',
    matchers: ['general', 'general medicine', 'medicine']
  },
  {
    key: 'internal_medicine',
    name: 'Internal Medicine (Physician)',
    shortName: 'Internal Med',
    order: 2,
    badgeColor: '#4d7c0f',
    matchers: ['internal medicine', 'internal medicine (physician)', 'physician']
  },
  {
    key: 'paediatrics',
    name: 'Paediatrics',
    shortName: 'Paeds',
    order: 3,
    badgeColor: '#16a34a',
    matchers: ['paediatrics', 'pediatrics']
  },
  {
    key: 'obgyn',
    name: 'Obstetrics & Gynaecology',
    shortName: 'OB/GYN',
    order: 4,
    badgeColor: '#db2777',
    matchers: [
      'obsteric and gynocology',
      'obstetric and gynaecology',
      'obstetrics and gynaecology',
      'obstetrics & gynaecology',
      'obstetric and gynecology',
      'obstetrics and gynecology',
      'gynaecology',
      'gynecology'
    ]
  },
  {
    key: 'surgical',
    name: 'Surgical',
    shortName: 'Surgical',
    order: 5,
    badgeColor: '#ea580c',
    matchers: ['surgical', 'surgery', 'general surgery']
  },
  {
    key: 'orthopedic',
    name: 'Orthopaedic',
    shortName: 'Ortho',
    order: 6,
    badgeColor: '#7c3aed',
    matchers: ['orthopedic', 'orthopaedic', 'orthopedics', 'orthopaedics']
  },
  {
    key: 'psychiatric',
    name: 'Psychiatric',
    shortName: 'Psych',
    order: 7,
    badgeColor: '#9333ea',
    matchers: ['psychiatric', 'psychiatry']
  },
  {
    key: 'ent',
    name: 'E.N.T',
    shortName: 'ENT',
    order: 8,
    badgeColor: '#0d9488',
    matchers: ['e.n.t', 'ent']
  },
  {
    key: 'ophthalmology',
    name: 'Ophthalmology',
    shortName: 'Ophth',
    order: 9,
    badgeColor: '#ca8a04',
    matchers: ['ophthalmology', 'eye']
  },
  {
    key: 'dental',
    name: 'Dental',
    shortName: 'Dental',
    order: 10,
    badgeColor: '#4f46e5',
    matchers: ['dental']
  }
];

export function resolveSpecialtyMeta(rawName, doctorDesig = '', docId = '') {
  const cleaned = String(rawName || '').trim();
  const isPhysician =
    resolveDepartmentKey(docId, doctorDesig, false) === 'internal_medicine' ||
    /physician|internal\s*med/i.test(String(doctorDesig || ''));

  const internalMedSpec = IPD_SPECIALTY_CATALOG.find((s) => s.key === 'internal_medicine');

  if (!cleaned) {
    if (isPhysician && internalMedSpec) {
      return {
        key: internalMedSpec.key,
        name: internalMedSpec.name,
        shortName: internalMedSpec.shortName,
        order: internalMedSpec.order,
        badgeColor: internalMedSpec.badgeColor
      };
    }
    return {
      key: 'unspecified',
      name: 'Unspecified',
      shortName: 'Unspec.',
      order: 99,
      badgeColor: '#64748b'
    };
  }
  const lower = cleaned.toLowerCase().replace(/\s+/g, ' ');
  for (const spec of IPD_SPECIALTY_CATALOG) {
    if (spec.matchers.includes(lower)) {
      // HIS tblIPDTypeOfAdmission has no separate Internal Medicine option — Specialist Physicians
      // are admitted under "General". Split those out into Internal Medicine (Physician).
      if (spec.key === 'general' && isPhysician && internalMedSpec) {
        return {
          key: internalMedSpec.key,
          name: internalMedSpec.name,
          shortName: internalMedSpec.shortName,
          order: internalMedSpec.order,
          badgeColor: internalMedSpec.badgeColor
        };
      }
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

/**
 * Fetches IPD admission rows in [startStr, endStr) directly from dbo.tblIPDAdmission (read-only).
 * Uses dbo.fnCalAge(ptInfo.DOB, tblIPDAdmission.AdmitDate) for exact age on admission date.
 */
async function fetchAdmissionRows(startStr, endStr) {
  const pool = await getPool();
  const req = pool.request();
  req.input('StartDate', sql.VarChar(25), startStr);
  req.input('EndDate', sql.VarChar(25), endStr);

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
      LTRIM(RTRIM(ISNULL(w.WardName, 'Unspecified'))) AS WardName,
      ISNULL(a.AdmissionStatus, 0) AS StatusId,
      LTRIM(RTRIM(ISNULL(s.AdmitStatus, 'Unspecified'))) AS StatusName,
      LTRIM(RTRIM(ISNULL(a.AdmittMPID, ''))) AS DocId,
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unspecified Doctor)'))) AS DoctorName,
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))) AS DoctorDesig,
      CASE
        WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 'M'
        ELSE 'F'
      END AS Sex,
      ISNULL(dbo.fnCalAge(p.DOB, a.AdmitDate), 0) AS AgeYears,
      COUNT(*) AS AdmitCount
    FROM dbo.tblIPDAdmission a WITH (NOLOCK)
    LEFT JOIN dbo.ptInfo p WITH (NOLOCK) ON p.ptIdxNo = a.ptIdxNo
    LEFT JOIN dbo.tblIPDTypeOfAdmission t WITH (NOLOCK) ON t.TypeId = a.AdmitedUnder
    LEFT JOIN dbo.tblWards w WITH (NOLOCK) ON w.WardID = a.InitialAdmitWard
    LEFT JOIN dbo.tblAdmitStatus s WITH (NOLOCK) ON s.AdmitStatusID = a.AdmissionStatus
    LEFT JOIN dbo.mpInfo m WITH (NOLOCK) ON m.MPID = a.AdmittMPID
    WHERE a.AdmitDate >= @StartDT
      AND a.AdmitDate < @EndDT
    GROUP BY
      CONVERT(VARCHAR(10), a.AdmitDate, 120),
      YEAR(a.AdmitDate),
      MONTH(a.AdmitDate),
      DAY(a.AdmitDate),
      LTRIM(RTRIM(ISNULL(t.TypeOfAdmission, ''))),
      LTRIM(RTRIM(ISNULL(w.WardName, 'Unspecified'))),
      ISNULL(a.AdmissionStatus, 0),
      LTRIM(RTRIM(ISNULL(s.AdmitStatus, 'Unspecified'))),
      LTRIM(RTRIM(ISNULL(a.AdmittMPID, ''))),
      LTRIM(RTRIM(ISNULL(m.MPName, '(Unspecified Doctor)'))),
      LTRIM(RTRIM(ISNULL(m.MPDesig, ''))),
      CASE
        WHEN UPPER(LTRIM(RTRIM(ISNULL(p.Sex, 'F')))) IN ('M', 'MALE') THEN 'M'
        ELSE 'F'
      END,
      ISNULL(dbo.fnCalAge(p.DOB, a.AdmitDate), 0)
  `;

  const result = await req.query(query);
  return result.recordset || [];
}

function resolvePeriodParams({ mode, date, year, month, startDate, endDate }) {
  const m = String(mode || 'monthly').toLowerCase();
  const now = new Date();
  const todayStr = localDateStr(now);

  if (m === 'daily') {
    const target = String(date || todayStr);
    if (!isValidIsoDate(target)) {
      throw new Error('Invalid date format. Expected YYYY-MM-DD.');
    }
    const [y, mo, d] = target.split('-').map(Number);
    const nextStr = nextDayStr(target);
    return {
      mode: 'daily',
      periodKey: `daily:${target}`,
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
      periodKey: `monthly:${y}-${pad2(mo)}`,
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
      periodKey: `yearly:${y}`,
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
    if (s > e) {
      throw new Error('Start date must be on or before end date.');
    }
    const nextStr = nextDayStr(e);
    return {
      mode: 'range',
      periodKey: `range:${s}_${e}`,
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

function buildTrendSeries(period, rows) {
  if (period.mode === 'monthly') {
    const dim = period.daysInMonth;
    const series = Array.from({ length: dim }, (_, idx) => {
      const day = idx + 1;
      const dt = new Date(period.year, period.month - 1, day);
      const weekday = dt.toLocaleDateString('en-US', { weekday: 'short' });
      return {
        key: `${period.year}-${pad2(period.month)}-${pad2(day)}`,
        label: String(day),
        subLabel: weekday,
        male: 0,
        female: 0,
        total: 0
      };
    });
    for (const r of rows) {
      const idx = Number(r.DayNum) - 1;
      if (idx < 0 || idx >= dim) continue;
      const cnt = Number(r.AdmitCount || 0);
      if (r.Sex === 'M') series[idx].male += cnt;
      else series[idx].female += cnt;
      series[idx].total += cnt;
    }
    return series;
  }

  if (period.mode === 'yearly') {
    const series = MONTH_SHORT.map((label, idx) => ({
      key: `${period.year}-${pad2(idx + 1)}`,
      label,
      subLabel: MONTH_FULL[idx],
      male: 0,
      female: 0,
      total: 0
    }));
    for (const r of rows) {
      const idx = Number(r.MonthNum) - 1;
      if (idx < 0 || idx >= 12) continue;
      const cnt = Number(r.AdmitCount || 0);
      if (r.Sex === 'M') series[idx].male += cnt;
      else series[idx].female += cnt;
      series[idx].total += cnt;
    }
    return series;
  }

  if (period.mode === 'range') {
    const [sy, sm, sd] = period.startDate.split('-').map(Number);
    const [ey, em, ed] = period.endDate.split('-').map(Number);
    const startDt = new Date(sy, sm - 1, sd);
    const endDt = new Date(ey, em - 1, ed);
    const spanDays = Math.round((endDt - startDt) / 86400000) + 1;

    if (spanDays <= 62) {
      const map = new Map();
      const series = [];
      for (let i = 0; i < spanDays; i++) {
        const dt = new Date(sy, sm - 1, sd + i);
        const iso = localDateStr(dt);
        const item = {
          key: iso,
          label: `${pad2(dt.getDate())} ${MONTH_SHORT[dt.getMonth()]}`,
          subLabel: iso,
          male: 0,
          female: 0,
          total: 0
        };
        map.set(iso, item);
        series.push(item);
      }
      for (const r of rows) {
        const item = map.get(r.AdmitDay);
        if (!item) continue;
        const cnt = Number(r.AdmitCount || 0);
        if (r.Sex === 'M') item.male += cnt;
        else item.female += cnt;
        item.total += cnt;
      }
      return series;
    }

    // Aggregate by YYYY-MM for ranges longer than 62 days
    const map = new Map();
    const cursor = new Date(sy, sm - 1, 1);
    const endMonth = new Date(ey, em - 1, 1);
    const series = [];
    while (cursor <= endMonth) {
      const ym = `${cursor.getFullYear()}-${pad2(cursor.getMonth() + 1)}`;
      const item = {
        key: ym,
        label: `${MONTH_SHORT[cursor.getMonth()]} ${cursor.getFullYear()}`,
        subLabel: `${MONTH_FULL[cursor.getMonth()]} ${cursor.getFullYear()}`,
        male: 0,
        female: 0,
        total: 0
      };
      map.set(ym, item);
      series.push(item);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    for (const r of rows) {
      const ym = `${r.YearNum}-${pad2(r.MonthNum)}`;
      const item = map.get(ym);
      if (!item) continue;
      const cnt = Number(r.AdmitCount || 0);
      if (r.Sex === 'M') item.male += cnt;
      else item.female += cnt;
      item.total += cnt;
    }
    return series;
  }

  return [];
}

/**
 * Generates the complete Inpatient (IPD) Admission Report for Daily, Monthly, Yearly, or Custom Range.
 */
export async function getIpdAdmissionReport(params = {}, refresh = false) {
  const period = resolvePeriodParams(params);
  if (!refresh) {
    const cached = getCached(period.periodKey);
    if (cached) return { ...cached, fromCache: true };
  }

  const rows = await fetchAdmissionRows(period.startSql, period.endSql);

  const totals = createEmptyAgeMatrix();

  // Seed all 9 canonical specialties so they are always available (even when 0)
  const specMap = new Map();
  for (const spec of IPD_SPECIALTY_CATALOG) {
    specMap.set(spec.key, {
      key: spec.key,
      name: spec.name,
      shortName: spec.shortName,
      order: spec.order,
      badgeColor: spec.badgeColor,
      alwaysShow: false,
      excelHeaderFill: 'FFC6D9F1',
      excelAltFill: 'FFDCE6F2',
      ...createEmptyAgeMatrix()
    });
  }

  const wardMap = new Map();
  const statusMap = new Map();
  const doctorMap = new Map();

  for (const r of rows) {
    const cnt = Number(r.AdmitCount || 0);
    if (cnt <= 0) continue;
    const sex = r.Sex === 'M' ? 'M' : 'F';
    const bandKey = getAgeBandKey(r.AgeYears);

    // 1. Overall age group totals
    addCountToMatrix(totals, bandKey, sex, cnt);

    // 2. Specialty (AdmitedUnder -> TypeOfAdmission, splitting Physicians out of General)
    const specMeta = resolveSpecialtyMeta(r.RawSpecialty, r.DoctorDesig, r.DocId);
    let specEntry = specMap.get(specMeta.key);
    if (!specEntry) {
      specEntry = {
        ...specMeta,
        alwaysShow: false,
        excelHeaderFill: 'FFC6D9F1',
        excelAltFill: 'FFDCE6F2',
        ...createEmptyAgeMatrix()
      };
      specMap.set(specMeta.key, specEntry);
    }
    addCountToMatrix(specEntry, bandKey, sex, cnt);

    // 3. Initial Ward breakdown
    const wardName = r.WardName || 'Unspecified';
    let wardEntry = wardMap.get(wardName);
    if (!wardEntry) {
      wardEntry = { name: wardName, male: 0, female: 0, total: 0 };
      wardMap.set(wardName, wardEntry);
    }
    if (sex === 'M') wardEntry.male += cnt;
    else wardEntry.female += cnt;
    wardEntry.total += cnt;

    // 4. Admission Status / Outcome breakdown
    const statusKey = `${r.StatusId}_${r.StatusName}`;
    let statusEntry = statusMap.get(statusKey);
    if (!statusEntry) {
      statusEntry = {
        statusId: Number(r.StatusId || 0),
        name: r.StatusName || 'Unspecified',
        male: 0,
        female: 0,
        total: 0
      };
      statusMap.set(statusKey, statusEntry);
    }
    if (sex === 'M') statusEntry.male += cnt;
    else statusEntry.female += cnt;
    statusEntry.total += cnt;

    // 5. Admitting Doctor breakdown
    const docKey = `${r.DocId || 'NONE'}__${specEntry.key}`;
    let docEntry = doctorMap.get(docKey);
    if (!docEntry) {
      docEntry = {
        docId: r.DocId || '',
        name: r.DoctorName || '(Unspecified Doctor)',
        designation: r.DoctorDesig || '',
        specialtyKey: specEntry.key,
        specialtyName: specEntry.name,
        male: 0,
        female: 0,
        total: 0
      };
      doctorMap.set(docKey, docEntry);
    }
    if (sex === 'M') docEntry.male += cnt;
    else docEntry.female += cnt;
    docEntry.total += cnt;
  }

  const specialties = Array.from(specMap.values()).sort(
    (a, b) => b.total - a.total || a.order - b.order || a.name.localeCompare(b.name)
  );

  const wards = Array.from(wardMap.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const outcomes = Array.from(statusMap.values()).sort(
    (a, b) => b.total - a.total || a.statusId - b.statusId
  );
  const doctors = Array.from(doctorMap.values()).sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name)
  );

  const ageGroupSummary = AGE_BANDS.map((b) => {
    const counts = totals.bands[b.key] || { M: 0, F: 0, total: 0 };
    return {
      key: b.key,
      label: b.label,
      isChild: b.isChild,
      male: counts.M,
      female: counts.F,
      total: counts.total
    };
  });

  const trendSeries = buildTrendSeries(period, rows);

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
    ageBands: AGE_BANDS,
    totals,
    ageGroupSummary,
    specialties,
    wards,
    outcomes,
    doctors,
    trendSeries
  };

  setCached(period.periodKey, payload, period.isHistorical);
  return { ...payload, fromCache: false };
}
