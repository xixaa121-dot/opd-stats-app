import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, Settings2 } from 'lucide-react';
import { getDoctorsForYear, getMappingConfig, saveMappingConfig } from '../api';
import type { DoctorMappingRow, MappingConfig } from '../types';

interface MappingSettingsPageProps {
  availableYears: number[];
  defaultYear: number;
}

export function MappingSettingsPage({ availableYears, defaultYear }: MappingSettingsPageProps) {
  const [year, setYear] = useState(defaultYear);
  const [config, setConfig] = useState<MappingConfig | null>(null);
  const [doctors, setDoctors] = useState<DoctorMappingRow[]>([]);
  const [ancInput, setAncInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const load = useCallback(async (y: number) => {
    setLoading(true);
    setMessage(null);
    try {
      const [cfg, docRes] = await Promise.all([getMappingConfig(), getDoctorsForYear(y)]);
      setConfig(cfg);
      setAncInput(cfg.ancIcdPrefixes.join(', '));
      setDoctors(docRes.doctors);
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load settings' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(year);
  }, [year, load]);

  const handleOverrideChange = (docId: string, value: string) => {
    if (!config) return;
    const nextOverrides = { ...config.doctorOverrides };
    if (!value) {
      delete nextOverrides[docId];
    } else {
      nextOverrides[docId] = value;
    }
    setConfig({ ...config, doctorOverrides: nextOverrides });
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    setMessage(null);
    try {
      const prefixes = ancInput
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const nextCfg: MappingConfig = {
        ...config,
        ancIcdPrefixes: prefixes
      };
      const res = await saveMappingConfig(nextCfg);
      setConfig(res.config);
      setAncInput(res.config.ancIcdPrefixes.join(', '));
      const docRes = await getDoctorsForYear(year);
      setDoctors(docRes.doctors);
      setMessage({ type: 'ok', text: 'Mapping configuration saved and report cache refreshed.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save configuration' });
    } finally {
      setSaving(false);
    }
  };

  const unmappedDocs = doctors.filter((d) => d.isUnmapped);

  const overrideOptions = config
    ? [
        { key: '', label: 'Auto-detect from MPDesig' },
        { key: 'obgyn_auto', label: 'OB/GYN (Auto ANC / Other Gynae)' },
        ...config.departments
          .filter((d) => !d.isAncSplit)
          .map((d) => ({ key: d.key, label: d.name }))
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Settings2 className="w-5 h-5 text-teal-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Department & ANC Mapping Settings</h2>
            <p className="text-xs text-slate-500">
              Configure how HIS_V3_9 doctors (`mpInfo.MPDesig`) and OB/GYN ANC diagnoses map to OPD report departments.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800"
          >
            {(availableYears.length > 0 ? availableYears : [defaultYear]).map((y) => (
              <option key={y} value={y}>Doctors in {y}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !config}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border p-3 text-xs flex items-center gap-2 ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {message.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {message.text}
        </div>
      )}

      {loading || !config ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
          Loading mapping rules and doctor list...
        </div>
      ) : (
        <>
          {/* ANC ICD-10 Rule */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">OB/GYN ANC Classification Rule</h3>
            <p className="text-xs text-slate-500">
              An OB/GYN consultation is counted under <strong>Obstetrics & gynaecology-ANC</strong> when <code>CaseDetail.IsANC = 1</code> OR any diagnosis ICD-10 code in <code>CaseDetailDiagnosis</code> starts with one of these comma-separated prefixes:
            </p>
            <input
              type="text"
              value={ancInput}
              onChange={(e) => setAncInput(e.target.value)}
              placeholder="Z34, Z35, Z36, O"
              className="w-full max-w-md px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono text-slate-800"
            />
          </div>

          {unmappedDocs.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-3 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>{unmappedDocs.length} doctor(s)</strong> in {year} did not match any pattern rule. Assign an override below and click <strong>Save Changes</strong>.
              </span>
            </div>
          )}

          {/* Doctors Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70">
              <h3 className="text-sm font-semibold text-slate-800">
                Active Clinicians in {year} ({doctors.length} doctors)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs tabular-nums">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-4 py-2 font-semibold">MPID</th>
                    <th className="text-left px-4 py-2 font-semibold">Doctor Name</th>
                    <th className="text-left px-4 py-2 font-semibold">HIS Designation (MPDesig)</th>
                    <th className="text-right px-4 py-2 font-semibold">Visits ({year})</th>
                    <th className="text-left px-4 py-2 font-semibold">Resolved Department</th>
                    <th className="text-left px-4 py-2 font-semibold">Manual Override</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doctors.map((d) => {
                    const currentOverride = config.doctorOverrides[d.docId] || '';
                    return (
                      <tr key={d.docId} className={d.isUnmapped ? 'bg-amber-50/60' : 'hover:bg-slate-50'}>
                        <td className="px-4 py-2 font-mono text-slate-500">{d.docId}</td>
                        <td className="px-4 py-2 font-medium text-slate-800">{d.name}</td>
                        <td className="px-4 py-2 text-slate-600">{d.designation || '—'}</td>
                        <td className="px-4 py-2 text-right font-semibold text-slate-800">
                          {d.visits.toLocaleString()}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              d.isUnmapped
                                ? 'bg-red-100 text-red-700'
                                : 'bg-teal-50 text-teal-800 border border-teal-200'
                            }`}
                          >
                            {d.resolvedDepartmentName}
                          </span>
                        </td>
                        <td className="px-4 py-2">
                          <select
                            value={currentOverride}
                            onChange={(e) => handleOverrideChange(d.docId, e.target.value)}
                            className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                          >
                            {overrideOptions.map((opt) => (
                              <option key={opt.key} value={opt.key}>{opt.label}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
