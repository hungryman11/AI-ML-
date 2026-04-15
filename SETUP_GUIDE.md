# iTrack AML/KYC Platform
## Complete Setup Guide — Phases 1–4
### GAITECH Technology Services | Built for Infinity Microfinance Bank

---

## What You Are Setting Up

iTrack is a full-stack SaaS anti-financial crime platform built to CBN Baseline Standards
for Automated AML Solutions (2025), NFIU reporting requirements, and FATF 40 Recommendations.

**Phases included in this package:**
- ✅ Phase 1 — Foundation (Auth, Database, Dashboard, User Management)
- ✅ Phase 2 — KYC / Customer Onboarding (3-Tier, BVN/NIN, UBO, EDD)
- ✅ Phase 3 — Transaction Monitoring (TMS, Rule Engine, Alerts, Auto-CTR)
- ✅ Phase 4 — PEP & Sanctions Screening (OFAC, UN, EU, CBN, Fuzzy Matching)

**Coming in Phase 5:** SAR / CTR / FTR Filing + NFIU goAML Integration
**Coming in Phase 6:** Regulatory Reporting Dashboard + Admin Panel

---

## Prerequisites

Install these before starting:

| Tool | Version | Download |
|------|---------|----------|
| Node.js | 18+ | https://nodejs.org |
| npm | 9+ | Comes with Node.js |
| Git | Any | https://git-scm.com |

You also need free accounts at:
- **Supabase** (database + file storage) → https://supabase.com
- **Railway** (backend hosting) → https://railway.app *(optional for local dev)*
- **Vercel** (frontend hosting) → https://vercel.com *(optional for local dev)*

---

## Step 1 — Set Up the Database (Supabase)

### 1.1 Create a Supabase Project

1. Go to https://supabase.com and sign up
2. Click **New Project**
3. Choose a name (e.g. `itrack-production`)
4. Set a strong database password — **save it, you'll need it**
5. Select region: **West Africa (Lagos)** or nearest available
6. Click **Create Project** and wait ~2 minutes

### 1.2 Run the Database Schema

1. In your Supabase project, click **SQL Editor** in the left sidebar
2. Click **New Query**
3. Open `database/schema.sql` from this package
4. Paste the entire contents and click **Run**
5. You should see: *"Success. No rows returned"*
6. Open a new query, paste `database/schema_patch_compliance.sql`, and run it too

### 1.3 Get Your Database Credentials

Go to **Settings → Database** in Supabase and copy:
- **Connection string** (URI format) — you'll need this for `DATABASE_URL`

Go to **Settings → API** and copy:
- **Project URL** → `SUPABASE_URL`
- **anon public key** → `SUPABASE_ANON_KEY`
- **service_role key** → `SUPABASE_SERVICE_KEY` *(keep this secret)*

### 1.4 Enable pg_trgm Extension

In SQL Editor, run:
```sql
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
```

---

## Step 2 — Set Up the Backend

### 2.1 Install Dependencies

Open a terminal, navigate to the `backend/` folder:

```bash
cd backend
npm install
```

### 2.2 Configure Environment Variables

```bash
cp .env.example .env
```

Open `.env` in any text editor and fill in:

```env
NODE_ENV=development
PORT=4000

# Paste your Supabase connection string here
DATABASE_URL=postgresql://postgres:[YOUR-PASSWORD]@db.[YOUR-PROJECT-REF].supabase.co:5432/postgres

# Generate a random 32+ character string for JWT_SECRET
# You can use: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET=your_random_32_char_secret_here
JWT_REFRESH_SECRET=another_random_32_char_secret

# Supabase
SUPABASE_URL=https://[YOUR-PROJECT-REF].supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_KEY=your_service_role_key

# CORS — your frontend URL
ALLOWED_ORIGINS=http://localhost:5173
```

**Leave the rest as defaults for now.** BVN/NIBSS and NFIU API keys are only needed
for production integration.

### 2.3 Create the First Admin User

Run this in the Supabase SQL Editor to create your admin account.
Replace the email and generate a proper password hash:

```sql
-- First, generate a bcrypt hash for your password
-- Use: https://bcrypt-generator.com (12 rounds)
-- Or in Node: require('bcryptjs').hashSync('YourPassword123!', 12)

INSERT INTO users (id, email, full_name, role, status, password_hash)
VALUES (
  uuid_generate_v4(),
  'admin@infinitymfb.ng',
  'System Administrator',
  'admin',
  'active',
  '$2b$12$YOUR_BCRYPT_HASH_HERE'
);
```

### 2.4 Start the Backend

```bash
npm run dev
```

You should see:
```
🛡️  iTrack API running on port 4000
📡  Endpoint: http://localhost:4000/api/v1
🌍  Environment: development
```

Test it: open http://localhost:4000/api/v1/health in your browser.
You should see `{"status":"healthy"}`.

---

## Step 3 — Set Up the Frontend

### 3.1 Install Dependencies

Open a **new terminal** and navigate to the `frontend/` folder:

```bash
cd frontend
npm install
```

### 3.2 Configure Environment

Create a `.env` file in the `frontend/` folder:

```bash
# frontend/.env
VITE_API_URL=http://localhost:4000/api/v1
```

### 3.3 Start the Frontend

```bash
npm run dev
```

You should see:
```
  VITE v5.x.x  ready in XXXms
  ➜  Local:   http://localhost:5173/
```

Open http://localhost:5173 in your browser.
Log in with the admin credentials you created in Step 2.3.

---

## Step 4 — Add Seed Data (Watchlist Entries)

To test PEP & sanctions screening, add some watchlist entries in the Supabase SQL Editor:

```sql
-- Sample OFAC entries (use real data from https://sanctionssearch.ofac.treas.gov)
INSERT INTO watchlist_entries (id, list_type, list_source, entry_name, category, nationality, designation_date, is_active)
VALUES
  (uuid_generate_v4(), 'ofac', 'OFAC SDN List', 'Al-Shabaab Network', 'terrorist', 'SOM', '2001-09-23', true),
  (uuid_generate_v4(), 'un', 'UN Security Council', 'Islamic State Iraq', 'terrorist', 'IRQ', '2004-05-26', true),
  (uuid_generate_v4(), 'cbn', 'CBN AML Watchlist', 'Test Sanctioned Entity', 'money_launderer', 'NGA', '2020-01-01', true),
  (uuid_generate_v4(), 'pep', 'PEP Database', 'Test Political Person', 'government_official', 'NGA', NULL, true);
```

---

## Project Structure

```
itrack/
├── database/
│   ├── schema.sql                 # Core database (run first)
│   └── schema_patch_compliance.sql # CBN compliance additions (run second)
│
├── backend/                       # Node.js + Express + TypeScript API
│   ├── .env.example               # Copy to .env and fill in
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts               # Server entry point
│       ├── config/db.ts           # PostgreSQL connection
│       ├── middleware/auth.ts     # JWT + RBAC + Audit logging
│       ├── routes/index.ts        # All API routes
│       └── controllers/
│           ├── authController.ts       # Login, refresh, logout
│           ├── dashboardController.ts  # Stats and metrics
│           ├── usersController.ts      # User management
│           ├── kycController.ts        # Customer KYC (Phase 2)
│           ├── tmsController.ts        # Transactions + Alerts (Phase 3)
│           └── screeningController.ts  # PEP & Sanctions (Phase 4)
│
└── frontend/                      # React + TypeScript + Vite
    ├── index.html
    ├── package.json
    ├── vite.config.ts
    ├── tailwind.config.js
    └── src/
        ├── main.tsx
        ├── App.tsx                # Router + QueryClient
        ├── index.css
        ├── lib/
        │   ├── api.ts             # Axios + auto token refresh
        │   └── authStore.ts       # Zustand auth state
        ├── hooks/
        │   └── useCustomers.ts    # React Query hooks (KYC)
        ├── components/
        │   ├── layout/AppShell.tsx # Sidebar + topbar
        │   ├── ui/index.tsx        # Shared UI components
        │   └── kyc/
        │       ├── CustomerOnboardingWizard.tsx
        │       ├── KYCReviewModal.tsx
        │       └── UBOModal.tsx
        └── pages/
            ├── LoginPage.tsx
            ├── DashboardPage.tsx
            ├── customers/index.tsx  # KYC list + detail (Phase 2)
            ├── transactions/index.tsx # TMS (Phase 3)
            ├── alerts/index.tsx     # Alert management (Phase 3)
            └── screening/index.tsx  # PEP & Sanctions (Phase 4)
```

---

## API Endpoints Reference

### Auth
| Method | Endpoint | Access |
|--------|----------|--------|
| POST | /api/v1/auth/login | Public |
| POST | /api/v1/auth/refresh | Public |
| POST | /api/v1/auth/logout | Authenticated |
| GET | /api/v1/auth/profile | Authenticated |

### Dashboard
| Method | Endpoint | Access |
|--------|----------|--------|
| GET | /api/v1/dashboard/stats | All roles |

### Customers / KYC
| Method | Endpoint | Access |
|--------|----------|--------|
| GET | /api/v1/customers | All roles |
| GET | /api/v1/customers/:id | All roles |
| POST | /api/v1/customers | Analyst+ |
| PUT | /api/v1/customers/:id | Analyst+ |
| POST | /api/v1/customers/:id/review | Compliance Officer+ |
| POST | /api/v1/customers/:id/documents | Analyst+ |
| PUT | /api/v1/customers/:id/documents/:docId/verify | Compliance Officer+ |
| POST | /api/v1/customers/:id/ubo | Analyst+ |
| POST | /api/v1/customers/:id/screen | Analyst+ |
| POST | /api/v1/verification/bvn | Analyst+ |

### Transactions & Alerts
| Method | Endpoint | Access |
|--------|----------|--------|
| GET | /api/v1/transactions | All roles |
| GET | /api/v1/transactions/:id | All roles |
| POST | /api/v1/transactions | Analyst+ |
| GET | /api/v1/alerts | All roles |
| GET | /api/v1/alerts/:id | All roles |
| PUT | /api/v1/alerts/:id | Analyst+ |

### Screening
| Method | Endpoint | Access |
|--------|----------|--------|
| GET | /api/v1/screening/results | All roles |
| PUT | /api/v1/screening/results/:id/review | Compliance Officer+ |
| POST | /api/v1/screening/batch | Compliance Officer+ |
| GET | /api/v1/screening/watchlist | All roles |
| POST | /api/v1/screening/watchlist | Admin |
| POST | /api/v1/screening/pep | Compliance Officer+ |

---

## User Roles

| Role | What They Can Do |
|------|-----------------|
| **Admin** | Everything — user management, system config, all modules |
| **Compliance Officer** | KYC review, SAR filing, screening review, watchlist management |
| **Analyst** | Create customers, record transactions, manage alerts |
| **Auditor** | Read-only access to all modules and audit logs |

---

## Deploying to Production

### Backend → Railway

1. Push your `backend/` folder to a GitHub repository
2. Go to https://railway.app → **New Project → Deploy from GitHub**
3. Select your repo
4. Add all environment variables from `.env` under **Variables**
5. Set `NODE_ENV=production`
6. Railway will auto-deploy on every push

### Frontend → Vercel

1. Push your `frontend/` folder to GitHub
2. Go to https://vercel.com → **New Project → Import from GitHub**
3. Set **Root Directory** to `frontend/`
4. Add environment variable: `VITE_API_URL=https://your-railway-url.up.railway.app/api/v1`
5. Deploy

### After Deployment

Update your backend `.env` (or Railway variables):
```
ALLOWED_ORIGINS=https://your-vercel-url.vercel.app
NODE_ENV=production
```

---

## CBN Compliance Coverage

| CBN Requirement | Status |
|----------------|--------|
| Customer KYC — 3-Tier (BVN/NIN) | ✅ Phase 2 |
| PEP Identification | ✅ Phase 4 |
| Sanctions Screening (OFAC, UN, CBN) | ✅ Phase 4 |
| Fuzzy Name Matching | ✅ Phase 4 |
| Transaction Monitoring (TMS) | ✅ Phase 3 |
| STR/CTR Auto-trigger | ✅ Phase 3 |
| Ultimate Beneficial Ownership (UBO) | ✅ Phase 2 |
| AI/ML Risk Scoring | ✅ Schema ready — Phase 3 engine |
| Foreign Currency TFR | ✅ Schema ready — Phase 5 |
| NDPR / NDA 2023 Consent | ✅ Phase 2 |
| Audit Logging | ✅ All phases |
| Role-Based Access Control | ✅ All phases |
| SAR / CTR / FTR Filing (NFIU) | 🔨 Phase 5 (next) |
| Regulatory Reporting Dashboard | 🔨 Phase 6 (next) |

---

## Support & Next Steps

**Developed by:** GAITECH Technology Services
**Lead Developer:** Emokpaire Isaac (CEO)
**Co-founder:** Adegoke Adegui
**Contact:** contact@gaitech.ng

**Phase 5 (SAR/CTR/FTR + NFIU goAML)** and **Phase 6 (Regulatory Reporting)** are
available under continued engagement. Contact GAITECH to proceed.

---

*iTrack v3.4 — CBN Approved Standards — NFIU Compliant — FATF Aligned*
