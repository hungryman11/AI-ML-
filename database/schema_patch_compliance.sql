-- ============================================================
--  iTrack Schema Patch — CBN Compliance Gaps
--  Adds: UBO, FTR Report Type, AI/ML Risk Fields,
--        Social Media, NDPR Consent, NDA 2023
-- ============================================================

-- ── 1. ULTIMATE BENEFICIAL OWNERSHIP (UBO) ──────────────────
-- CBN CDD 2023: Required for all corporate customers
-- Threshold: 5%+ ownership stake

CREATE TABLE ubo_records (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id       UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  -- UBO Personal Info
  first_name        VARCHAR(100) NOT NULL,
  last_name         VARCHAR(100) NOT NULL,
  middle_name       VARCHAR(100),
  date_of_birth     DATE,
  nationality       VARCHAR(3),
  country_of_residence VARCHAR(3),
  -- Identification
  bvn               VARCHAR(11),
  nin               VARCHAR(11),
  passport_number   VARCHAR(50),
  -- Ownership
  ownership_percentage NUMERIC(5,2) NOT NULL, -- CBN threshold: >= 5%
  ownership_type    VARCHAR(50), -- direct, indirect, nominee
  is_controlling    BOOLEAN DEFAULT FALSE, -- >25% or effective control
  -- PEP/Sanctions
  is_pep            BOOLEAN DEFAULT FALSE,
  is_sanctioned     BOOLEAN DEFAULT FALSE,
  -- Address
  address_line1     VARCHAR(255),
  city              VARCHAR(100),
  country           VARCHAR(3),
  -- Verification
  verified_by       UUID REFERENCES users(id),
  verified_at       TIMESTAMPTZ,
  verification_notes TEXT,
  -- Documents
  id_doc_url        TEXT,
  -- Status
  is_active         BOOLEAN DEFAULT TRUE,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ubo_customer ON ubo_records(customer_id);
CREATE INDEX idx_ubo_bvn ON ubo_records(bvn);

-- ── 2. EXTEND REPORT TYPE FOR FTR ───────────────────────────
-- CBN/NFIU: Foreign Currency Transaction Report (>= $10,000 or equivalent)

ALTER TYPE report_type ADD VALUE IF NOT EXISTS 'ftr';

-- FTR-specific fields added to reports table
ALTER TABLE reports
  ADD COLUMN IF NOT EXISTS fx_amount           NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS fx_currency         VARCHAR(3),
  ADD COLUMN IF NOT EXISTS fx_rate             NUMERIC(18,6),
  ADD COLUMN IF NOT EXISTS naira_equivalent    NUMERIC(18,2),
  ADD COLUMN IF NOT EXISTS transaction_purpose VARCHAR(255),
  ADD COLUMN IF NOT EXISTS source_of_funds     TEXT,
  ADD COLUMN IF NOT EXISTS destination_country VARCHAR(3),
  ADD COLUMN IF NOT EXISTS correspondent_bank  VARCHAR(255);

-- ── 3. AI/ML RISK SCORING ENGINE ────────────────────────────
-- CBN Baseline Standards 2025: Behavioural ML required

-- Stores ML model outputs per customer, refreshed by background job
CREATE TABLE ml_risk_profiles (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id         UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  -- Composite risk scores (0-100)
  overall_risk_score  NUMERIC(5,2) NOT NULL DEFAULT 0,
  transaction_risk    NUMERIC(5,2) DEFAULT 0,  -- velocity, amounts, patterns
  behavioural_risk    NUMERIC(5,2) DEFAULT 0,  -- deviation from baseline
  network_risk        NUMERIC(5,2) DEFAULT 0,  -- counterparty risk
  geographic_risk     NUMERIC(5,2) DEFAULT 0,  -- high-risk countries
  pep_sanctions_risk  NUMERIC(5,2) DEFAULT 0,
  -- Behavioural baselines
  avg_monthly_txn_count   NUMERIC(10,2),
  avg_monthly_txn_volume  NUMERIC(18,2),
  avg_txn_amount          NUMERIC(18,2),
  typical_channels        TEXT[],             -- mobile, branch, atm
  typical_counterparties  JSONB DEFAULT '[]',
  -- Anomaly flags
  anomaly_flags       TEXT[] DEFAULT '{}',   -- e.g. ['velocity_spike','new_geography']
  anomaly_score       NUMERIC(5,2) DEFAULT 0,
  -- Model metadata
  model_version       VARCHAR(20) DEFAULT 'v1.0',
  training_data_from  DATE,
  training_data_to    DATE,
  computed_at         TIMESTAMPTZ DEFAULT NOW(),
  next_review_at      TIMESTAMPTZ DEFAULT NOW() + INTERVAL '24 hours',
  created_at          TIMESTAMPTZ DEFAULT NOW(),
  updated_at          TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(customer_id)
);

CREATE INDEX idx_ml_risk_score ON ml_risk_profiles(overall_risk_score DESC);
CREATE INDEX idx_ml_next_review ON ml_risk_profiles(next_review_at);

-- ML anomaly events log (each detected anomaly)
CREATE TABLE ml_anomaly_events (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID NOT NULL REFERENCES customers(id),
  transaction_id  UUID REFERENCES transactions(id),
  anomaly_type    VARCHAR(100) NOT NULL,
  -- e.g. velocity_spike, geographic_outlier, amount_outlier, time_pattern_break
  severity        risk_level NOT NULL,
  anomaly_score   NUMERIC(5,2),
  baseline_value  NUMERIC(18,4),
  observed_value  NUMERIC(18,4),
  deviation_pct   NUMERIC(8,2),
  description     TEXT,
  is_reviewed     BOOLEAN DEFAULT FALSE,
  reviewed_by     UUID REFERENCES users(id),
  reviewed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_anomaly_customer ON ml_anomaly_events(customer_id);
CREATE INDEX idx_anomaly_unreviewed ON ml_anomaly_events(is_reviewed) WHERE is_reviewed = FALSE;

-- ── 4. SOCIAL MEDIA & ENHANCED CDD FIELDS ───────────────────
-- CBN CDD Guidelines 2023

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS social_media       JSONB DEFAULT '{}',
  -- e.g. {"twitter": "@handle", "linkedin": "url", "facebook": "url"}
  ADD COLUMN IF NOT EXISTS occupation         VARCHAR(255),
  ADD COLUMN IF NOT EXISTS employer_name      VARCHAR(255),
  ADD COLUMN IF NOT EXISTS income_band        VARCHAR(50),
  -- e.g. '0-300k', '300k-1M', '1M-5M', '5M+'
  ADD COLUMN IF NOT EXISTS source_of_funds    TEXT,
  ADD COLUMN IF NOT EXISTS source_of_wealth   TEXT,
  ADD COLUMN IF NOT EXISTS purpose_of_account TEXT,
  ADD COLUMN IF NOT EXISTS politically_exposed_details JSONB DEFAULT '{}';

-- ── 5. NDPR / NDA 2023 CONSENT TRACKING ─────────────────────
-- Nigeria Data Protection Act 2023 — explicit consent required

CREATE TABLE data_consents (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  consent_type    VARCHAR(100) NOT NULL,
  -- e.g. 'data_processing', 'marketing', 'third_party_sharing', 'profiling'
  is_granted      BOOLEAN NOT NULL,
  granted_at      TIMESTAMPTZ,
  withdrawn_at    TIMESTAMPTZ,
  ip_address      INET,
  consent_text    TEXT,         -- exact text shown to customer
  version         VARCHAR(20),  -- policy version
  channel         VARCHAR(50),  -- web, mobile, branch
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE data_subject_requests (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id     UUID REFERENCES customers(id),
  request_ref     VARCHAR(25) UNIQUE NOT NULL,
  request_type    VARCHAR(50) NOT NULL,
  -- 'access', 'rectification', 'erasure', 'portability', 'restriction'
  status          VARCHAR(30) DEFAULT 'pending',
  -- 'pending', 'in_progress', 'completed', 'denied'
  description     TEXT,
  response_notes  TEXT,
  due_date        DATE, -- NDA: must respond within 30 days
  assigned_to     UUID REFERENCES users(id),
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_consents_customer ON data_consents(customer_id);
CREATE INDEX idx_dsr_status ON data_subject_requests(status);
CREATE INDEX idx_dsr_due ON data_subject_requests(due_date);

-- ── 6. EXTEND MONITORING RULES FOR ML ───────────────────────

ALTER TABLE monitoring_rules
  ADD COLUMN IF NOT EXISTS rule_engine VARCHAR(20) DEFAULT 'rule_based',
  -- 'rule_based' | 'ml_based' | 'hybrid'
  ADD COLUMN IF NOT EXISTS ml_model_ref VARCHAR(100),
  ADD COLUMN IF NOT EXISTS sensitivity   NUMERIC(3,2) DEFAULT 0.75;
  -- 0.0 (lenient) to 1.0 (strict) for ML threshold

-- Add ML-based rules
INSERT INTO monitoring_rules (name, description, alert_type, rule_engine, parameters, risk_weight) VALUES
  ('ML: Behavioural Anomaly', 'AI-detected deviation from customer transaction baseline', 'unusual_pattern',
   'ml_based', '{"anomaly_score_threshold": 75, "model": "isolation_forest"}', 4.0),
  ('ML: Network Risk Spike', 'AI-detected high-risk counterparty cluster', 'layering',
   'ml_based', '{"network_risk_threshold": 80, "model": "graph_analysis"}', 4.5),
  ('ML: Temporal Pattern Break', 'Transaction at unusual time significantly outside normal hours', 'unusual_pattern',
   'ml_based', '{"deviation_sigma": 3, "model": "time_series"}', 2.5);

-- ── 7. UPDATE DASHBOARD VIEW ─────────────────────────────────

DROP VIEW IF EXISTS v_dashboard_stats;

CREATE VIEW v_dashboard_stats AS
SELECT
  (SELECT COUNT(*) FROM customers WHERE kyc_status = 'approved') AS kyc_approved,
  (SELECT COUNT(*) FROM customers WHERE kyc_status = 'pending') AS kyc_pending,
  (SELECT COUNT(*) FROM customers WHERE kyc_status = 'edd_required') AS edd_required,
  (SELECT COUNT(*) FROM alerts WHERE status = 'open') AS open_alerts,
  (SELECT COUNT(*) FROM alerts WHERE status = 'under_review') AS alerts_in_review,
  (SELECT COUNT(*) FROM alerts WHERE risk_level IN ('high','critical') AND status = 'open') AS high_risk_alerts,
  (SELECT COUNT(*) FROM reports WHERE status = 'draft') AS sar_drafts,
  (SELECT COUNT(*) FROM reports WHERE status = 'filed') AS sar_filed,
  (SELECT COUNT(*) FROM reports WHERE report_type = 'ftr' AND status = 'filed') AS ftr_filed,
  (SELECT COUNT(*) FROM transactions WHERE txn_date >= NOW() - INTERVAL '24 hours') AS txns_24h,
  (SELECT COUNT(*) FROM transactions WHERE is_flagged = TRUE AND txn_date >= NOW() - INTERVAL '24 hours') AS flagged_24h,
  (SELECT COALESCE(SUM(amount),0) FROM transactions WHERE txn_date >= NOW() - INTERVAL '30 days') AS volume_30d,
  (SELECT COUNT(*) FROM screening_results WHERE result = 'possible_match' AND reviewed_at IS NULL) AS pending_screens,
  (SELECT COUNT(*) FROM ubo_records WHERE is_active = TRUE) AS ubo_records_total,
  (SELECT COUNT(*) FROM ml_anomaly_events WHERE is_reviewed = FALSE) AS ml_anomalies_pending,
  (SELECT COUNT(*) FROM data_subject_requests WHERE status = 'pending') AS dsr_pending,
  (SELECT AVG(overall_risk_score) FROM ml_risk_profiles) AS avg_portfolio_risk_score;
