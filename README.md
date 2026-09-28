# iTrack — Anti-Financial Crime Management Platform
### CBN Approved · NFIU Compliant · FATF Aligned
**Powered by GAITECH** | Built for Infinity Microfinance Bank and Accion Microfinance Bank

---

## Overview

iTrack is a full-stack SaaS AML/KYC compliance platform built to meet the **CBN Baseline Standards for Automated AML Solutions (2025)**, NFIU reporting requirements, and FATF 40 Recommendations.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript + Vite |
| Styling | Tailwind CSS |
| State | Zustand + React Query |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL (via Supabase) |
| Auth | JWT (Access + Refresh tokens) |
| Storage | Supabase Storage (KYC documents) |
| Deployment | Vercel (frontend) + Railway (backend) |

---

## Project Structure

```
itrack/
├── database/
│   ├── schema.sql                    # Full DB schema (7 modules)
│   └── schema_patch_compliance.sql   # CBN compliance additions (UBO, FTR, ML, NDPR)
├── backend/
│   ├── src/
│   │   ├── index.ts                  # Express app entry
│   │   ├── config/db.ts              # PostgreSQL pool
│   │   ├── middleware/auth.ts        # JWT + RBAC + Audit logging
│   │   ├── controllers/
│   │   │   ├── authController.ts     # Login, refresh, logout, profile
│   │   │   ├── dashboardController.ts
│   │   │   └── usersController.ts
│   │   └── routes/index.ts
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx                   # Router + QueryClient
    │   ├── index.css
    │   ├── lib/
    │   │   ├── api.ts                # Axios + token refresh interceptor
    │   │   └── authStore.ts          # Zustand auth state
    │   ├── components/layout/
    │   │   └── AppShell.tsx          # Sidebar + topbar + routing
    │   └── pages/
    │       ├── LoginPage.tsx
    │       ├── DashboardPage.tsx     # Full stats, charts, SAR pipeline
    │       ├── CustomersPage.tsx     # KYC table (Phase 2)
    │       ├── TransactionsPage.tsx  # TMS table (Phase 3)
    │       ├── AlertsPage.tsx        # Alert queue (Phase 3)
    │       ├── ScreeningPage.tsx     # PEP/Sanctions (Phase 4)
    │       ├── ReportsPage.tsx       # SAR/CTR/FTR (Phase 5)
    │       ├── UsersPage.tsx         # User management
    │       ├── AuditPage.tsx         # Audit trail
    │       └── SettingsPage.tsx      # System config
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    └── tailwind.config.js
```

---

## Setup Instructions

### 1. Supabase (Database)

1. Go to [supabase.com](https://supabase.com) → New Project
2. In SQL Editor, run:
   - `database/schema.sql`
   - `database/schema_patch_compliance.sql`
3. Copy your project URL and keys

### 2. Backend

```bash
cd backend
cp .env.example .env
# Fill in DATABASE_URL, JWT_SECRET, etc.
npm install
npm run dev
# Runs on http://localhost:4000
```
### 3. Frontend

```bash
cd frontend
npm install
npm run dev
# Runs on http://localhost:5173
```

---

## Build Phases

| Phase | Module | Status |
|---|---|---|
| ✅ Phase 1 | Foundation — Auth, DB, Layout, Dashboard | **COMPLETE** |
| 🔨 Phase 2 | KYC / Customer Onboarding + UBO | Next |
| 🔨 Phase 3 | Transaction Monitoring + ML Alerts | Planned |
| 🔨 Phase 4 | PEP & Sanctions Screening | Planned |
| 🔨 Phase 5 | SAR / CTR / FTR Filing + NFIU | Planned |
| 🔨 Phase 6 | Regulatory Reporting + Admin Panel | Planned |

---

## CBN Compliance Coverage

| Requirement | Status |
|---|---|
| Customer KYC (3-tier BVN/NIN) | ✅ Schema + Phase 2 |
| PEP Identification | ✅ Schema + Phase 4 |
| Sanctions Screening (OFAC, UN, CBN) | ✅ Schema + Phase 4 |
| Transaction Monitoring (TMS) | ✅ Schema + Phase 3 |
| STR/CTR/FTR Auto-filing (NFIU) | ✅ Schema + Phase 5 |
| **UBO (Ultimate Beneficial Ownership)** | ✅ Schema (patch) + Phase 2 |
| **AI/ML Behavioural Risk Scoring** | ✅ Schema (patch) + Phase 3 |
| **Foreign Currency TFR** | ✅ Schema (patch) + Phase 5 |
| **NDPR / NDA 2023 Consent** | ✅ Schema (patch) + Phase 2 |
| Audit Logging | ✅ Live |
| RBAC (Role-Based Access) | ✅ Live |
| Encryption in transit | ✅ HTTPS on deployment |

---

## User Roles

| Role | Permissions |
|---|---|
| **Admin** | Full access — users, settings, all modules |
| **Compliance Officer** | All compliance modules + audit logs |
| **Analyst** | Alerts, transactions, KYC reviews |
| **Auditor** | Read-only access to all modules |

---

## Built By
**GAITECH** — Technology Services
· Emokpaire Isaac (Co-founder)
contact@gaitech.ng

*Client: Infinity Microfinance Bank and Accion Microfinance Bank*
