CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('user', 'supervisor')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS items (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('lost', 'found')),
  reporter_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  extracted_tags TEXT NOT NULL DEFAULT '[]',
  image_path TEXT,
  image_alt TEXT NOT NULL DEFAULT '',
  image_fingerprint TEXT,
  location_name TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  occurred_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'MATCHED', 'VERIFICATION_PENDING', 'VERIFIED', 'RECOVERY_SCHEDULED', 'CLOSED')),
  private_attributes_question TEXT,
  private_attributes_answer_hash TEXT,
  private_attributes_tokens TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  is_flagged INTEGER NOT NULL DEFAULT 0,
  flag_reason TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (reporter_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  lost_item_id TEXT NOT NULL,
  found_item_id TEXT NOT NULL,
  total_score REAL NOT NULL,
  vision_score REAL NOT NULL,
  vision_method TEXT NOT NULL,
  description_score REAL NOT NULL,
  time_score REAL NOT NULL,
  location_score REAL NOT NULL,
  explanation TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL CHECK (status IN ('SUGGESTED', 'CLAIMING', 'PENDING_ADMIN', 'VERIFIED', 'REJECTED', 'RECOVERY_SCHEDULED', 'CLOSED')),
  created_at TEXT NOT NULL,
  UNIQUE (lost_item_id, found_item_id),
  FOREIGN KEY (lost_item_id) REFERENCES items(id),
  FOREIGN KEY (found_item_id) REFERENCES items(id)
);

CREATE TABLE IF NOT EXISTS verifications (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  claimant_id TEXT NOT NULL,
  submitted_answer TEXT NOT NULL,
  confidence REAL NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('AUTO_VERIFIED', 'NEEDS_HUMAN_REVIEW', 'REJECTED')),
  attempt_number INTEGER NOT NULL,
  reviewed_by TEXT,
  review_notes TEXT,
  is_suspicious INTEGER NOT NULL DEFAULT 0,
  suspicious_reason TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING_ADMIN', 'APPROVED', 'REJECTED')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (match_id) REFERENCES matches(id),
  FOREIGN KEY (claimant_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  item_id TEXT,
  match_id TEXT,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'WARN', 'FAILED')),
  summary TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '{}',
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  match_id TEXT,
  item_id TEXT,
  type TEXT NOT NULL CHECK (type IN ('MATCH_ALERT', 'VERIFICATION_UPDATE', 'ADMIN_REVIEW', 'RECOVERY_UPDATE', 'SYSTEM')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS recovery_cases (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL UNIQUE,
  supervisor_id TEXT,
  handoff_code TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  scheduled_at TEXT NOT NULL,
  handover_confirmed_by_owner INTEGER NOT NULL DEFAULT 0,
  handover_confirmed_by_staff INTEGER NOT NULL DEFAULT 0,
  closed_at TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (match_id) REFERENCES matches(id)
);

CREATE INDEX IF NOT EXISTS idx_items_type_status ON items(type, status);
CREATE INDEX IF NOT EXISTS idx_matches_score ON matches(total_score DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_runs_created ON agent_runs(created_at DESC);
