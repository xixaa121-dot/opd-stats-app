# OPD Patient Statistics (`HIS_V3_9`)

Read-only web reporting application for Outpatient Department (OPD) consultation statistics backed by Microsoft SQL Server 2005 (`HIS_V3_9`).

## Features

- **Consulted & Case-Entry Reconciliation:** Counts each `(Patient, Doctor, Day)` visit once if either `qWaitingTokens.CalledStatus = 2` (`Consulted`) or a `CaseDetail` entry exists (while excluding `Missed`/`Waiting`/`Called` tokens with no case entry). Displays two Daily Report alerts (**Case Entry Pending** and **Queue Status Not Consulted**) and runs an automatic **11:30 PM** daily end-of-day check with in-app notification bell, history drawer, and browser desktop notifications.
- **Daily Report:** Single-day consultation matrix across all active departments × 10 age bands (Male/Female), Children (0–14) vs. Adults (15+) KPIs, doctor breakdown, and A4 landscape print/PDF view.
- **Monthly Report:** Daily volume chart, Monthly Summary Matrix, expandable Day-by-Day Grid (Days 1–31), and `.xlsx` export.
- **Yearly Report:** 12-month trend & top-department charts, month-by-month department totals, full yearly age/sex matrix across all active departments, and full multi-sheet `OPD_Total_YYYY.xlsx` export with live recalculating Excel formulas.
- **Mapping Settings (Admin):** Manage `mpInfo.MPDesig` department rules, per-doctor overrides, and OB/GYN ANC ICD-10 prefix classification (`Z34`, `Z35`, `Z36`, `O`) without editing code.
- **Role-Based Access Control (Admin & OPD Staff):** Salted `scrypt` password authentication with signed `HttpOnly` session cookies, an Admin **User Management** panel to create/manage staff accounts, and self-service password updates.

## Default Accounts (Seeded on First Start)

Accounts are stored locally in `server/data/users.json` (gitignored). Change both default passwords right after signing in:

- **Admin:** `admin` / `Admin@2026` (full access: reports, Excel exports, Mapping Settings, User Management)
- **OPD Staff:** `opdstaff` / `Opd@2026` (view/print Daily, Monthly & Yearly reports + Excel exports)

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
npm run verify:truth   # Validate Jan 15 & full-year invariants
npm run verify:excel   # Generate and validate multi-sheet .xlsx formulas
```
