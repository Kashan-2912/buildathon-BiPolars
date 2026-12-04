-- Flood Claim Agent — SQLite / Cloudflare D1 Schema (SRD Section 14)

CREATE TABLE IF NOT EXISTS farmers (
  id TEXT PRIMARY KEY,
  farmer_hash TEXT NOT NULL UNIQUE,
  name_masked TEXT NOT NULL,
  phone_hash TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'ur',
  tenure_type TEXT NOT NULL CHECK (tenure_type IN ('owner', 'tenant', 'sharecropper')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plots (
  id TEXT PRIMARY KEY,
  plot_code TEXT NOT NULL UNIQUE,
  farmer_id TEXT NOT NULL REFERENCES farmers(id),
  geom_geojson TEXT NOT NULL,
  area_ha REAL NOT NULL,
  district TEXT NOT NULL,
  declared_crop TEXT NOT NULL,
  tenure_evidence_ref TEXT
);

CREATE TABLE IF NOT EXISTS policies (
  id TEXT PRIMARY KEY,
  policy_no TEXT NOT NULL UNIQUE,
  farmer_id TEXT NOT NULL REFERENCES farmers(id),
  plot_id TEXT NOT NULL REFERENCES plots(id),
  insurer TEXT NOT NULL,
  crop TEXT NOT NULL,
  sum_insured REAL NOT NULL,
  deductible_pct REAL NOT NULL,
  perils_json TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  id TEXT PRIMARY KEY,
  claim_code TEXT NOT NULL UNIQUE,
  farmer_id TEXT REFERENCES farmers(id),
  plot_id TEXT REFERENCES plots(id),
  policy_id TEXT REFERENCES policies(id),
  plot_code_raw TEXT,
  crop_declared TEXT,
  loss_date TEXT,
  description_raw TEXT,
  status TEXT NOT NULL,
  route TEXT,
  fraud_score INTEGER,
  requests_count INTEGER NOT NULL DEFAULT 0,
  tool_calls_count INTEGER NOT NULL DEFAULT 0,
  missing_slots_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id),
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  channel TEXT NOT NULL,
  template_id TEXT,
  content TEXT NOT NULL,
  content_en TEXT,
  audio_ref TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id),
  type TEXT NOT NULL CHECK (type IN ('photo', 'voice', 'tenancy_doc')),
  file_ref TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  phash TEXT,
  exif_gps_json TEXT,
  exif_time TEXT,
  distance_m REAL,
  duplicate_of TEXT,
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS evidence_blobs (
  file_ref TEXT PRIMARY KEY,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tool_runs (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  claim_id TEXT REFERENCES claims(id),
  tool TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  input_json TEXT NOT NULL,
  output_json TEXT NOT NULL,
  status TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  started_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS flood_cache (
  id TEXT PRIMARY KEY,
  plot_id TEXT NOT NULL REFERENCES plots(id),
  loss_date TEXT NOT NULL,
  pre_image_ids TEXT NOT NULL,
  post_image_ids TEXT NOT NULL,
  flooded_pct REAL NOT NULL,
  flooded_ha REAL NOT NULL,
  valid_pixel_share REAL NOT NULL,
  gap_days INTEGER,
  confidence TEXT NOT NULL,
  thumbs_json TEXT NOT NULL,
  vh_series_json TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('live', 'precomputed')),
  computed_at TEXT NOT NULL,
  UNIQUE(plot_id, loss_date)
);

CREATE TABLE IF NOT EXISTS dossiers (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id),
  version INTEGER NOT NULL,
  json TEXT NOT NULL,
  pdf_ref TEXT,
  route TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(claim_id, version)
);

CREATE TABLE IF NOT EXISTS decisions (
  id TEXT PRIMARY KEY,
  claim_id TEXT NOT NULL REFERENCES claims(id),
  adjuster_id TEXT NOT NULL REFERENCES adjusters(id),
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'reject', 'override', 'send_surveyor')),
  reason TEXT NOT NULL CHECK (length(trim(reason)) >= 10),
  previous_route TEXT,
  new_route TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS adjusters (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('adjuster', 'admin')),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS action_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('agent', 'tool', 'human', 'system')),
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  claim_id TEXT,
  input_json TEXT NOT NULL,
  output_json TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS system_flags (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farmer_accounts (
  id TEXT PRIMARY KEY,
  farmer_id TEXT NOT NULL REFERENCES farmers(id),
  display_name TEXT NOT NULL,
  phone_masked TEXT NOT NULL,
  phone_hash TEXT NOT NULL UNIQUE,
  pin_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS farmer_account_claims (
  account_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  claim_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (account_id, claim_id)
);

CREATE INDEX IF NOT EXISTS idx_claims_route ON claims(route);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);
CREATE INDEX IF NOT EXISTS idx_claims_plot ON claims(plot_id, loss_date);
CREATE INDEX IF NOT EXISTS idx_evidence_claim ON evidence(claim_id);
CREATE INDEX IF NOT EXISTS idx_evidence_sha ON evidence(sha256);
CREATE INDEX IF NOT EXISTS idx_tool_runs_cache ON tool_runs(tool, input_hash);
CREATE INDEX IF NOT EXISTS idx_action_log_claim ON action_log(claim_id);
CREATE INDEX IF NOT EXISTS idx_decisions_claim ON decisions(claim_id);

-- INV-6: Append-only action_log enforcement triggers
CREATE TRIGGER IF NOT EXISTS trg_action_log_no_update
BEFORE UPDATE ON action_log
BEGIN
  SELECT RAISE(ABORT, 'action_log is append-only: UPDATE forbidden');
END;

CREATE TRIGGER IF NOT EXISTS trg_action_log_no_delete
BEFORE DELETE ON action_log
BEGIN
  SELECT RAISE(ABORT, 'action_log is append-only: DELETE forbidden');
END;
