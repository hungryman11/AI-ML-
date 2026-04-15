-- ============================================================
--  iTrack AML/KYC Platform — Complete Database Schema
--  CBN Approved | NFIU Compliant | FATF Aligned
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- for fuzzy name matching (sanctions)

-- ============================================================
--  ENUMS
-- ============================================================

CREATE TYPE user_role AS ENUM ('admin', 'compliance_officer', 'analyst', 'auditor');
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'pending');

CREATE TYPE kyc_tier AS ENUM ('tier1', 'tier2', 'tier3');
CREATE TYPE kyc_status AS ENUM ('pending', 'under_review', 'approved', 'rejected', 'expired', 'edd_required');
CREATE TYPE customer_type AS ENUM ('individual', 'corporate');
CREATE TYPE id_doc_type AS ENUM ('nin', 'bvn', 'passport', 'drivers_license', 'voters_card', 'cac');

CREATE TYPE transaction_type AS ENUM ('credit', 'debit', 'transfer', 'cash_deposit', 'cash_withdrawal', 'wire_transfer', 'fx');
CREATE TYPE transaction_status AS ENUM ('pending', 'completed', 'flagged', 'blocked', 'reversed');
CREATE TYPE risk_level AS ENUM ('low', 'medium', 'high', 'critical');

CREATE TYPE alert_type AS ENUM (
  'structuring', 'rapid_movement', 'large_cash', 'pep_match',
  'sanctions_match', 'unusual_pattern', 'threshold_breach',
  'velocity', 'layering', 'smurfing'
);
CREATE TYPE alert_status AS ENUM ('open', 'under_review', 'escalated', 'closed_false_positive', 'closed_sar_filed');

CREATE TYPE sar_status AS ENUM ('draft', 'under_review', 'approved', 'filed', 'rejected', 'closed');
CREATE TYPE report_type AS ENUM ('sar', 'ctr', 'str');

CREATE TYPE screening_result AS ENUM ('no_match', 'possible_match', 'confirmed_match', 'cleared');
CREATE TYPE watchlist_type AS ENUM ('pep', 'ofac', 'un', 'eu', 'cbn', 'interpol', 'giaba');

-- ============================================================
--  1. USERS & AUTH
-- ============================================================

CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email           VARCHAR(255) UNIQUE NOT NULL,
  full_name       VARCHAR(255) NOT NULL,
  role            user_role NOT NULL DEFAULT 'analyst',
  status          user_status NOT NULL DEFAULT 'active',
  department      VARCHAR(100),
  phone           VARCHAR(20),
  avatar_url      TEXT,
  last_login_at   TIMESTAMPTZ,
  password_hash   TEXT NOT NULL,
  mfa_enabled     BOOLEAN DEFAULT FALSE,
  mfa_secret      TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID REFERENCES users(id),
  action          VARCHAR(100) NOT NULL,
  entity_type     VARCHAR(50),
  entity_id       UUID,
  old_values      JSONB,
  new_values      JSONB,
  ip_address      INET,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE sessions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL,
  ip_address      INET,
  user_agent      TEXT,
  expires_at      TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
--  2. CUSTOMERS & KYC
-- ============================================================

CREATE TABLE customers (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_ref    VARCHAR(20) UNIQUE NOT NULL, -- e.g. CUS-2024-00001
  customer_type   customer_type NOT NULL DEFAULT 'individual',
  -- Individual fields
  first_name      VARCHAR(100),
  last_name       VARCHAR(100),
  middle_name     VARCHAR(100),
  date_of_birth   DATE,
  gender          VARCHAR(10),
  nationality     VARCHAR(3), -- ISO country code
  -- Corporate fields
  company_name    VARCHAR(255),
  rc_number       VARCHAR(50), -- CAC registration
  tin             VARCHAR(50), -- Tax ID
  date_incorporated DATE,
  -- Contact
  email           VARCHAR(255),
  phone           VARCHAR(20),
  address_line1   VARCHAR(255),
  address_line2   VARCHAR(255),
  city            VARCHAR(100),
  state           VARCHAR(100),
  country         VARCHAR(3) DEFAULT 'NGA',
  -- KYC
  kyc_tier        kyc_tier NOT NULL DEFAULT 'tier1',
  kyc_status      kyc_status NOT NULL DEFAULT 'pending',
  risk_rating     risk_level DEFAULT 'low',
  risk_score      NUMERIC(5,2) DEFAULT 0,
  is_pep          BOOLEAN DEFAULT FALSE,
  is_sanctioned   BOOLEAN DEFAULT FALSE,
  -- BVN/NIN
  bvn             VARCHAR(11),
  nin             VARCHAR(11),
  -- Metadata
  onboarded_by    UUID REFERENCES users(id),
  reviewed_by     UUID REFERENCES users(id),
  approved_at     TIMESTAMPTZ,
  kyc_expiry_date DATE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE kyc_documents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  doc_type        id_doc_type NOT NULL,
  doc_number      VARCHAR(100),
  file_url        TEXT NOT NULL,
  file_name       TEXT,
  file_size       INT,
  mime_type       VARCHAR(50),
  is_verified     BOOLEAN DEFAULT FALSE,
  verified_by     UUID REFERENCES users(id),
  verified_at     TIMESTAMPTZ,
  expiry_date     DATE,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE kyc_reviews (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  reviewer_id     UUID NOT NULL REFERENCES users(id),
  previous_status kyc_status,
  new_status      kyc_status NOT NULL,
  tier_upgraded   kyc_tier,
  notes           TEXT,
  edd_reason      TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
--  3. ACCOUNTS & TRANSACTIONS
-- ============================================================

CREATE TABLE accounts (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  account_ref     VARCHAR(20) UNIQUE NOT NULL,
  customer_id     UUID NOT NULL REFERENCES customers(id),
  account_number  VARCHAR(20) UNIQUE NOT NULL,
  account_name    VARCHAR(255) NOT NULL,
  bank_code       VARCHAR(10),
  bank_name       VARCHAR(100),
  account_type    VARCHAR(50),
  currency        VARCHAR(3) DEFAULT 'NGN',
  balance         NUMERIC(18,2) DEFAULT 0,
  is_active       BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE transactions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  txn_ref         VARCHAR(30) UNIQUE NOT NULL, -- TXN-2024-XXXXXX
  account_id      UUID REFERENCES accounts(id),
  customer_id     UUID REFERENCES customers(id),
  txn_type        transaction_type NOT NULL,
  amount          NUMERIC(18,2) NOT NULL,
  currency        VARCHAR(3) DEFAULT 'NGN',
  naira_equivalent NUMERIC(18,2),
  status          transaction_status NOT NULL DEFAULT 'pending',
  risk_level      risk_level DEFAULT 'low',
  risk_score      NUMERIC(5,2) DEFAULT 0,
  -- Counterparty
  counterparty_name     VARCHAR(255),
  counterparty_account  VARCHAR(30),
  counterparty_bank     VARCHAR(100),
  counterparty_country  VARCHAR(3),
  -- Details
  narration       TEXT,
  channel         VARCHAR(50), -- mobile, web, branch, atm, pos
  branch_code     VARCHAR(20),
  -- Flags
  is_flagged      BOOLEAN DEFAULT FALSE,
  is_ctr_eligible BOOLEAN DEFAULT FALSE, -- >= 5M NGN cash
  flagged_at      TIMESTAMPTZ,
  flagged_by      UUID REFERENCES users(id),
  -- Timestamps
  txn_date        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  value_date      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
--  4. TRANSACTION MONITORING & ALERTS
-- ============================================================

CREATE TABLE monitoring_rules (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            VARCHAR(255) NOT NULL,
  description     TEXT,
  alert_type      alert_type NOT NULL,
  is_active       BOOLEAN DEFAULT TRUE,
  risk_weight     NUMERIC(5,2) DEFAULT 1.0,
  -- Rule parameters (flexible JSONB)
  parameters      JSONB NOT NULL DEFAULT '{}',
  -- e.g. {"threshold": 5000000, "window_hours": 24, "count": 5}
  created_by      UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE alerts (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  alert_ref       VARCHAR(20) UNIQUE NOT NULL, -- ALT-2024-XXXXX
  customer_id     UUID REFERENCES customers(id),
  transaction_id  UUID REFERENCES transactions(id),
  rule_id         UUID REFERENCES monitoring_rules(id),
  alert_type      alert_type NOT NULL,
  status          alert_status NOT NULL DEFAULT 'open',
  risk_level      risk_level NOT NULL DEFAULT 'medium',
  risk_score      NUMERIC(5,2),
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  -- Assignment
  assigned_to     UUID REFERENCES users(id),
  assigned_at     TIMESTAMPTZ,
  -- Resolution
  resolved_by     UUID REFERENCES users(id),
  resolved_at     TIMESTAMPTZ,
  resolution_note TEXT,
  -- Related SARs
  sar_id          UUID, -- FK added after sar table
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE alert_transactions (
  alert_id        UUID NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  transaction_id  UUID NOT NULL REFERENCES transactions(id),
  PRIMARY KEY (alert_id, transaction_id)
);

-- ============================================================
--  5. SAR / CTR FILING
-- ============================================================

CREATE TABLE reports (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_ref      VARCHAR(25) UNIQUE NOT NULL, -- SAR-2024-XXXXX / CTR-2024-XXXXX
  report_type     report_type NOT NULL,
  status          sar_status NOT NULL DEFAULT 'draft',
  -- Subject
  customer_id     UUID REFERENCES customers(id),
  alert_id        UUID REFERENCES alerts(id),
  -- Report content
  subject_name    VARCHAR(255),
  subject_account VARCHAR(30),
  total_amount    NUMERIC(18,2),
  currency        VARCHAR(3) DEFAULT 'NGN',
  activity_start  DATE,
  activity_end    DATE,
  narrative       TEXT NOT NULL,
  suspicious_activity_type VARCHAR(100),
  -- NFIU submission
  nfiu_ref        VARCHAR(50), -- Reference from NFIU portal
  submitted_to_nfiu_at TIMESTAMPTZ,
  nfiu_acknowledgment TEXT,
  -- Workflow
  prepared_by     UUID REFERENCES users(id),
  reviewed_by     UUID REFERENCES users(id),
  approved_by     UUID REFERENCES users(id),
  prepared_at     TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at     TIMESTAMPTZ,
  approved_at     TIMESTAMPTZ,
  filed_at        TIMESTAMPTZ,
  -- Attachments
  attachments     JSONB DEFAULT '[]',
  -- Metadata
  is_voluntary    BOOLEAN DEFAULT FALSE,
  priority        VARCHAR(20) DEFAULT 'normal', -- normal, urgent, critical
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE report_transactions (
  report_id       UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  transaction_id  UUID NOT NULL REFERENCES transactions(id),
  PRIMARY KEY (report_id, transaction_id)
);

CREATE TABLE report_comments (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  report_id       UUID NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id),
  comment         TEXT NOT NULL,
  is_internal     BOOLEAN DEFAULT TRUE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Add FK back to alerts
ALTER TABLE alerts ADD CONSTRAINT fk_alerts_sar FOREIGN KEY (sar_id) REFERENCES reports(id);

-- ============================================================
--  6. PEP & SANCTIONS SCREENING
-- ============================================================

CREATE TABLE watchlist_entries (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  list_type       watchlist_type NOT NULL,
  list_source     VARCHAR(100), -- e.g. "OFAC SDN", "UN Security Council"
  entry_name      VARCHAR(255) NOT NULL,
  aliases         TEXT[], -- array of known aliases
  date_of_birth   DATE,
  nationality     VARCHAR(3),
  id_numbers      JSONB DEFAULT '{}',
  category        VARCHAR(100), -- politician, terrorist, drug trafficker
  designation_date DATE,
  delisted_date   DATE,
  is_active       BOOLEAN DEFAULT TRUE,
  source_url      TEXT,
  raw_data        JSONB,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE screening_results (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  screen_ref      VARCHAR(25) UNIQUE NOT NULL,
  customer_id     UUID REFERENCES customers(id),
  watchlist_id    UUID REFERENCES watchlist_entries(id),
  result          screening_result NOT NULL DEFAULT 'no_match',
  match_score     NUMERIC(5,2), -- 0-100 fuzzy match score
  matched_name    VARCHAR(255),
  matched_field   VARCHAR(50), -- name, dob, id_number
  list_type       watchlist_type,
  reviewed_by     UUID REFERENCES users(id),
  reviewed_at     TIMESTAMPTZ,
  review_notes    TEXT,
  is_false_positive BOOLEAN DEFAULT FALSE,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE pep_records (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  pep_type        VARCHAR(50), -- domestic, foreign, international
  position        VARCHAR(255),
  organisation    VARCHAR(255),
  country         VARCHAR(3),
  start_date      DATE,
  end_date        DATE,
  is_current      BOOLEAN DEFAULT TRUE,
  source          VARCHAR(100),
  verified_by     UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
--  7. REGULATORY REPORTING
-- ============================================================

CREATE TABLE regulatory_submissions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  submission_ref  VARCHAR(30) UNIQUE NOT NULL,
  regulator       VARCHAR(50) NOT NULL, -- CBN, NFIU, SCUML
  report_period   VARCHAR(20) NOT NULL, -- e.g. "2024-03"
  report_category VARCHAR(100),
  status          VARCHAR(30) DEFAULT 'pending',
  submitted_by    UUID REFERENCES users(id),
  submitted_at    TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  acknowledgment_ref VARCHAR(50),
  file_url        TEXT,
  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
--  INDEXES
-- ============================================================

-- Customers
CREATE INDEX idx_customers_ref ON customers(customer_ref);
CREATE INDEX idx_customers_bvn ON customers(bvn);
CREATE INDEX idx_customers_nin ON customers(nin);
CREATE INDEX idx_customers_kyc_status ON customers(kyc_status);
CREATE INDEX idx_customers_risk ON customers(risk_rating);
CREATE INDEX idx_customers_name_trgm ON customers USING gin(last_name gin_trgm_ops);

-- Transactions
CREATE INDEX idx_transactions_ref ON transactions(txn_ref);
CREATE INDEX idx_transactions_customer ON transactions(customer_id);
CREATE INDEX idx_transactions_date ON transactions(txn_date DESC);
CREATE INDEX idx_transactions_flagged ON transactions(is_flagged) WHERE is_flagged = TRUE;
CREATE INDEX idx_transactions_risk ON transactions(risk_level);
CREATE INDEX idx_transactions_amount ON transactions(amount DESC);

-- Alerts
CREATE INDEX idx_alerts_ref ON alerts(alert_ref);
CREATE INDEX idx_alerts_customer ON alerts(customer_id);
CREATE INDEX idx_alerts_status ON alerts(status);
CREATE INDEX idx_alerts_risk ON alerts(risk_level);
CREATE INDEX idx_alerts_assigned ON alerts(assigned_to);

-- Reports
CREATE INDEX idx_reports_ref ON reports(report_ref);
CREATE INDEX idx_reports_status ON reports(status);
CREATE INDEX idx_reports_type ON reports(report_type);
CREATE INDEX idx_reports_customer ON reports(customer_id);

-- Watchlist
CREATE INDEX idx_watchlist_name_trgm ON watchlist_entries USING gin(entry_name gin_trgm_ops);
CREATE INDEX idx_watchlist_active ON watchlist_entries(is_active) WHERE is_active = TRUE;
CREATE INDEX idx_watchlist_type ON watchlist_entries(list_type);

-- Audit
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_created ON audit_logs(created_at DESC);

-- ============================================================
--  SEED: Default Admin User & Monitoring Rules
-- ============================================================

-- Default admin (password: Admin@iTrack2024 — change on first login)
INSERT INTO users (id, email, full_name, role, status, password_hash) VALUES
  (uuid_generate_v4(), 'admin@itrack.ng', 'iTrack Administrator', 'admin', 'active',
   '$2b$12$placeholder_hash_change_on_first_login');

-- Default monitoring rules
INSERT INTO monitoring_rules (name, description, alert_type, parameters, risk_weight) VALUES
  ('Large Cash Transaction (CTR)', 'Single cash transaction >= ₦5,000,000', 'large_cash',
   '{"threshold": 5000000, "transaction_types": ["cash_deposit","cash_withdrawal"]}', 3.0),
  ('Structuring Detection', 'Multiple transactions just below ₦5M threshold', 'structuring',
   '{"threshold": 4900000, "window_hours": 48, "min_count": 3}', 4.0),
  ('Rapid Fund Movement', 'Funds in and out within 24 hours', 'rapid_movement',
   '{"window_hours": 24, "percentage": 80}', 3.5),
  ('High Velocity Transfers', 'More than 10 outbound transfers in 24hrs', 'velocity',
   '{"window_hours": 24, "max_count": 10, "transaction_types": ["transfer"]}', 2.5),
  ('Cross-Border Suspicious', 'Large international wire transfers to high-risk jurisdictions', 'unusual_pattern',
   '{"threshold": 10000000, "transaction_types": ["wire_transfer"], "high_risk_countries": ["IR","KP","SY","MM"]}', 4.5),
  ('Smurfing Pattern', 'Multiple small deposits aggregating to large sum', 'smurfing',
   '{"window_hours": 72, "aggregate_threshold": 10000000, "min_transactions": 5}', 4.0),
  ('PEP High Value Transaction', 'PEP customer transaction above ₦2,000,000', 'unusual_pattern',
   '{"threshold": 2000000, "applies_to_pep": true}', 3.0);

-- ============================================================
--  VIEWS
-- ============================================================

CREATE VIEW v_dashboard_stats AS
SELECT
  (SELECT COUNT(*) FROM customers WHERE kyc_status = 'approved') AS kyc_approved,
  (SELECT COUNT(*) FROM customers WHERE kyc_status = 'pending') AS kyc_pending,
  (SELECT COUNT(*) FROM customers WHERE kyc_status = 'edd_required') AS edd_required,
  (SELECT COUNT(*) FROM alerts WHERE status = 'open') AS open_alerts,
  (SELECT COUNT(*) FROM alerts WHERE status = 'under_review') AS alerts_in_review,
  (SELECT COUNT(*) FROM alerts WHERE risk_level = 'high' AND status = 'open') AS high_risk_alerts,
  (SELECT COUNT(*) FROM reports WHERE status = 'draft') AS sar_drafts,
  (SELECT COUNT(*) FROM reports WHERE status = 'filed') AS sar_filed,
  (SELECT COUNT(*) FROM transactions WHERE txn_date >= NOW() - INTERVAL '24 hours') AS txns_24h,
  (SELECT COUNT(*) FROM transactions WHERE is_flagged = TRUE AND txn_date >= NOW() - INTERVAL '24 hours') AS flagged_24h,
  (SELECT COALESCE(SUM(amount), 0) FROM transactions WHERE txn_date >= NOW() - INTERVAL '30 days') AS volume_30d,
  (SELECT COUNT(*) FROM screening_results WHERE result = 'possible_match' AND reviewed_at IS NULL) AS pending_screens;

CREATE VIEW v_customer_risk_summary AS
SELECT
  c.id, c.customer_ref, c.customer_type,
  COALESCE(c.company_name, CONCAT(c.first_name, ' ', c.last_name)) AS display_name,
  c.kyc_tier, c.kyc_status, c.risk_rating, c.risk_score,
  c.is_pep, c.is_sanctioned,
  COUNT(DISTINCT a.id) AS total_alerts,
  COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'open') AS open_alerts,
  COUNT(DISTINCT r.id) AS total_reports,
  MAX(t.txn_date) AS last_transaction_date,
  COALESCE(SUM(t.naira_equivalent) FILTER (WHERE t.txn_date >= NOW() - INTERVAL '30 days'), 0) AS volume_30d
FROM customers c
LEFT JOIN alerts a ON a.customer_id = c.id
LEFT JOIN reports r ON r.customer_id = c.id
LEFT JOIN transactions t ON t.customer_id = c.id
GROUP BY c.id;
