# Tha Atoll Hospital — OPD & Inpatient Statistics (`HIS_V3_9`)

Read-only web reporting application for Outpatient Department (OPD) consultation statistics and Inpatient (IPD) admission statistics backed by Microsoft SQL Server 2005 (`HIS_V3_9`).

## Features

- **Consulted & Case-Entry Reconciliation:** Counts each `(Patient, Doctor, Day)` visit once if either `qWaitingTokens.CalledStatus = 2` (`Consulted`) or a `CaseDetail` entry exists (while excluding `Missed`/`Waiting`/`Called` tokens with no case entry). Displays two Daily Report alerts (**Case Entry Pending** and **Queue Status Not Consulted**) and runs an automatic **11:30 PM** daily end-of-day check with in-app notification bell, history drawer, and browser desktop notifications.
- **OPD Daily / Monthly / Yearly Reports:** Consultation matrices across all active departments × 10 age bands (Male/Female), Children (0–14) vs. Adults (15+) KPIs, doctor breakdown, trend charts, A4 print/PDF views, and multi-sheet `.xlsx` exports with live Excel formulas.
- **Inpatient (IPD) Admission Report:** Separate admission census module supporting **Daily**, **Monthly**, **Yearly**, and **Custom Date Range** periods directly from `dbo.tblIPDAdmission` (`HIS_V3_9`):
  - **Admissions by Age Group (Male / Female / Total)** across the exact same 10 age groups (`<1`, `1–4`, `5–9`, `10–14`, `15–17`, `18–24`, `25–34`, `35–49`, `50–64`, `65+`) plus Children (`0–14`) and Adults (`15+`) subtotals.
  - **Admissions Under Specialty (Male / Female / Total)** grouped by HIS `AdmitedUnder` (`tblIPDTypeOfAdmission.TypeOfAdmission`, merging duplicate `TypeId` entries cleanly).
  - **Specialty × Age Group Matrix (M/F)**, visual stacked bar charts, period trend chart, Ward/Outcome/Admitting Doctor breakdowns, Print/PDF, and multi-sheet `.xlsx` export (`IPD_Admissions_<period>.xlsx`) with live formulas.
- **Foreign Patients Report:** Separate report for foreign patients (`ptInfo.RegAtoll = 23` / `FOREIGN`, no age grouping — strictly **Male / Female / Total & Specialties**) supporting **Daily**, **Monthly**, **Yearly**, and **Custom Date Range** periods across both **Foreign OPD Specialties** and **Foreign IPD Admissions**, plus a **Nationality / Country** breakdown, Print/PDF, and `.xlsx` export (`Foreign_Patients_<period>.xlsx`).
- **Mapping Settings (Admin):** Manage `mpInfo.MPDesig` department rules, per-doctor overrides, and OB/GYN ANC ICD-10 prefix classification (`Z34`, `Z35`, `Z36`, `O`) without editing code.
- **Role-Based Access Control (Super Admin, Admin & OPD Staff):** Salted `scrypt` password authentication with signed `HttpOnly` session cookies and self-service password updates:
  - **Super Admin:** Full access, and the **only** role allowed to manage accounts in **User Management**.
  - **Admin:** Full access to OPD, Inpatient (IPD), Foreign Patients reports, Excel exports, and **Mapping Settings** (no User Management).
  - **OPD Staff:** Access to **OPD Daily, Monthly & Yearly** reports and OPD Excel exports only (Inpatient, Foreign Patients, Mapping Settings, and User Management are hidden and blocked).

## Default Accounts (Seeded on First Start)

Accounts are stored locally in `server/data/users.json` (gitignored). Change all default passwords right after signing in:

- **Super Admin:** `superadmin` / `SuperAdmin@2026` (full access + User Management)
- **Admin:** `admin` / `Admin@2026` (all reports, exports & Mapping Settings)
- **OPD Staff:** `opdstaff` / `Opd@2026` (OPD Daily, Monthly & Yearly reports + OPD Excel exports only)

## Setup

1. Copy `.env.example` to `.env` and fill in your read-only SQL Server credentials:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Install dependencies and build the frontend:
   ```powershell
   npm run install:all
   npm run build
   ```
3. Start the server (default `http://localhost:8080`):
   ```powershell
   npm start
   ```
   Or double-click `start-opd-app.bat` on Windows.

## Verification Scripts

```powershell
npm run verify:db      # Check read-only MSSQL 2005 connectivity & query speed
npm run verify:truth   # Validate Jan 15 & full-year OPD invariants
npm run verify:ipd     # Validate Daily/Monthly/Yearly/Range IPD admissions & Excel export
npm run verify:foreign # Validate Daily/Monthly/Yearly Foreign OPD/IPD totals & Excel export
npm run verify:excel   # Generate and validate multi-sheet OPD .xlsx formulas
```
