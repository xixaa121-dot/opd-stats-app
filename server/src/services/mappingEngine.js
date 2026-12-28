import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CONFIG_PATH = path.resolve(__dirname, '../../config/departments.json');

export const UNMAPPED_DEPT = {
  key: 'unmapped',
  name: 'Other / Unmapped',
  shortName: 'Other',
  order: 999,
  alwaysShow: false,
  excelHeaderFill: 'FFE0E0E0',
  excelAltFill: 'FFF5F5F5',
  badgeColor: '#dc2626',
  patterns: []
};

let cachedConfig = null;
let compiledRules = null;

function compile(cfg) {
  const sorted = [...(cfg.departments || [])].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  return sorted.map((d) => ({
    ...d,
    _regexes: (d.patterns || []).map((p) => new RegExp(p, 'i')),
    _excludeRegexes: (d.excludePatterns || []).map((p) => new RegExp(p, 'i'))
  }));
}

export function loadMappingConfig(force = false) {
  if (!cachedConfig || force) {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
    cachedConfig = JSON.parse(raw);
    compiledRules = compile(cachedConfig);
  }
  return cachedConfig;
}

export function getSanitizedAncPrefixes() {
  const cfg = loadMappingConfig();
  const list = Array.isArray(cfg.ancIcdPrefixes) ? cfg.ancIcdPrefixes : ['Z34', 'Z35', 'Z36', 'O'];
  return list
    .map((p) => String(p || '').trim().toUpperCase())
    .filter((p) => /^[A-Z0-9.]{1,10}$/.test(p));
}

export function getOrderedDepartments(includeUnmapped = false) {
  const cfg = loadMappingConfig();
  const list = [...(cfg.departments || [])].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  return includeUnmapped ? [...list, UNMAPPED_DEPT] : list;
}

export function resolveDepartmentKey(docId, mpDesig, isAncCase) {
  const cfg = loadMappingConfig();
  if (!compiledRules) compiledRules = compile(cfg);

  const overrides = cfg.doctorOverrides || {};
  const overrideKey = overrides[String(docId ?? '').trim()];
  if (overrideKey) {
    if (overrideKey === 'obgyn_auto') {
      return isAncCase ? 'obgyn_anc' : 'obgyn_other';
    }
    return overrideKey;
  }

  const desig = String(mpDesig || '').trim();
  if (!desig) return UNMAPPED_DEPT.key;

  for (const rule of compiledRules) {
    if (rule._excludeRegexes.some((rx) => rx.test(desig))) continue;
    if (rule._regexes.some((rx) => rx.test(desig))) {
      if (rule.isAncSplit) {
        return isAncCase ? 'obgyn_anc' : 'obgyn_other';
      }
      return rule.key;
    }
  }

  return UNMAPPED_DEPT.key;
}

export function saveMappingConfig(nextConfig) {
  if (!nextConfig || typeof nextConfig !== 'object') {
    throw new Error('Invalid mapping configuration payload.');
  }
  if (!Array.isArray(nextConfig.departments) || nextConfig.departments.length === 0) {
    throw new Error('departments must be a non-empty array.');
  }
  const prefixes = (nextConfig.ancIcdPrefixes || [])
    .map((p) => String(p || '').trim().toUpperCase())
    .filter((p) => /^[A-Z0-9.]{1,10}$/.test(p));
  if (prefixes.length === 0) {
    throw new Error('ancIcdPrefixes must contain at least one valid ICD-10 prefix.');
  }

  // Validate regex patterns before writing
  for (const d of nextConfig.departments) {
    if (!d.key || !d.name) throw new Error('Each department must have key and name.');
    for (const p of d.patterns || []) new RegExp(p, 'i');
    for (const p of d.excludePatterns || []) new RegExp(p, 'i');
  }

  const clean = {
    ancIcdPrefixes: prefixes,
    departments: nextConfig.departments.map((d, idx) => ({
      key: String(d.key).trim(),
      name: String(d.name).trim(),
      shortName: String(d.shortName || d.name).trim(),
      order: Number.isFinite(Number(d.order)) ? Number(d.order) : idx + 1,
      alwaysShow: Boolean(d.alwaysShow),
      excelHeaderFill: d.excelHeaderFill || 'FF8EB4E3',
      excelAltFill: d.excelAltFill || 'FFC6D9F1',
      badgeColor: d.badgeColor || '#2563eb',
      ...(d.isAncSplit ? { isAncSplit: d.isAncSplit } : {}),
      patterns: (d.patterns || []).map((p) => String(p)),
      ...(Array.isArray(d.excludePatterns) && d.excludePatterns.length > 0
        ? { excludePatterns: d.excludePatterns.map((p) => String(p)) }
        : {})
    })),
    doctorOverrides: nextConfig.doctorOverrides && typeof nextConfig.doctorOverrides === 'object'
      ? Object.fromEntries(
          Object.entries(nextConfig.doctorOverrides)
            .filter(([k, v]) => String(k).trim() && String(v || '').trim())
            .map(([k, v]) => [String(k).trim(), String(v).trim()])
        )
      : {}
  };

  fs.writeFileSync(CONFIG_PATH, JSON.stringify(clean, null, 2) + '\n', 'utf8');
  cachedConfig = clean;
  compiledRules = compile(clean);
  return clean;
}
