import { Router } from 'express';
import { getHealthInfo } from '../db.js';
import {
  clearReportCache,
  getDailyReport,
  getDoctorsForYear,
  getMonthlyReport,
  getYearlyReport
} from '../services/opdQueryService.js';
import { loadMappingConfig, saveMappingConfig } from '../services/mappingEngine.js';
import {
  buildMonthlyWorkbookBuffer,
  buildYearlyWorkbookBuffer
} from '../services/excelExportService.js';
import { clearIpdCache, getIpdAdmissionReport } from '../services/ipdQueryService.js';
import { buildIpdWorkbookBuffer } from '../services/ipdExcelExportService.js';
import { clearForeignCache, getForeignPatientReport } from '../services/foreignQueryService.js';
import { buildForeignWorkbookBuffer } from '../services/foreignExcelExportService.js';
import {
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
  runDailyNotificationCheck
} from '../services/notificationService.js';
import { pad2 } from '../constants.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/health', requireAuth, async (_req, res) => {
  try {
    const info = await getHealthInfo();
    res.json({ ok: true, ...info });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/opd/daily', requireAuth, async (req, res) => {
  try {
    const date = String(req.query.date || new Date().toISOString().slice(0, 10));
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getDailyReport(date, refresh);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/opd/monthly', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const year = Number(req.query.year || now.getFullYear());
    const month = Number(req.query.month || now.getMonth() + 1);
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getMonthlyReport(year, month, refresh);
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/opd/yearly', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const year = Number(req.query.year || now.getFullYear());
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getYearlyReport(year, refresh);
    // Strip internal day-level matrices from JSON API payload to keep responses fast & lean
    const { _monthlyDayMatrices, ...publicData } = data;
    res.json(publicData);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/export/yearly', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const year = Number(req.query.year || now.getFullYear());
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getYearlyReport(year, refresh);
    const buffer = await buildYearlyWorkbookBuffer(data);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="OPD_Total_${year}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/export/monthly', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const year = Number(req.query.year || now.getFullYear());
    const month = Number(req.query.month || now.getMonth() + 1);
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getMonthlyReport(year, month, refresh);
    const buffer = await buildMonthlyWorkbookBuffer(data);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="OPD_${year}_${pad2(month)}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/doctors', requireAdmin, async (req, res) => {
  try {
    const now = new Date();
    const year = Number(req.query.year || now.getFullYear());
    const doctors = await getDoctorsForYear(year);
    res.json({ year, doctors });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/config/mappings', requireAdmin, (_req, res) => {
  try {
    res.json(loadMappingConfig(true));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/config/mappings', requireAdmin, (req, res) => {
  try {
    const saved = saveMappingConfig(req.body);
    clearReportCache();
    clearIpdCache();
    clearForeignCache();
    res.json({ ok: true, config: saved });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// --- Inpatient (IPD) Admission Reports (Admin & Super Admin only) ---

router.get('/ipd/report', requireAdmin, async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getIpdAdmissionReport(
      {
        mode: req.query.mode,
        date: req.query.date,
        year: req.query.year,
        month: req.query.month,
        startDate: req.query.startDate,
        endDate: req.query.endDate
      },
      refresh
    );
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/ipd/export', requireAdmin, async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getIpdAdmissionReport(
      {
        mode: req.query.mode,
        date: req.query.date,
        year: req.query.year,
        month: req.query.month,
        startDate: req.query.startDate,
        endDate: req.query.endDate
      },
      refresh
    );
    const buffer = await buildIpdWorkbookBuffer(data);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="IPD_Admissions_${data.fileSlug}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Foreign Patients Reports (Admin & Super Admin only — Male / Female / Total & Specialties) ---

router.get('/foreign/report', requireAdmin, async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getForeignPatientReport(
      {
        mode: req.query.mode,
        date: req.query.date,
        year: req.query.year,
        month: req.query.month,
        startDate: req.query.startDate,
        endDate: req.query.endDate
      },
      refresh
    );
    res.json(data);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/foreign/export', requireAdmin, async (req, res) => {
  try {
    const refresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getForeignPatientReport(
      {
        mode: req.query.mode,
        date: req.query.date,
        year: req.query.year,
        month: req.query.month,
        startDate: req.query.startDate,
        endDate: req.query.endDate
      },
      refresh
    );
    const buffer = await buildForeignWorkbookBuffer(data);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Foreign_Patients_${data.fileSlug}.xlsx"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Daily 11:30 PM Notifications ---

router.get('/notifications', requireAuth, (req, res) => {
  try {
    res.json(listNotificationsForUser(req.user.id));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/notifications/:id/read', requireAuth, (req, res) => {
  try {
    const item = markNotificationRead(req.params.id, req.user.id);
    res.json({ ok: true, notification: item });
  } catch (err) {
    res.status(404).json({ ok: false, error: err.message });
  }
});

router.post('/notifications/read-all', requireAuth, (req, res) => {
  try {
    res.json(markAllNotificationsRead(req.user.id));
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/notifications/run', requireAdmin, async (req, res) => {
  try {
    const date = req.body?.date ? String(req.body.date) : undefined;
    const snapshot = await runDailyNotificationCheck(date, 'manual');
    res.status(201).json({ ok: true, notification: snapshot });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

export default router;
