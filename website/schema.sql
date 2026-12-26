CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  initials TEXT NOT NULL,
  score INTEGER NOT NULL,
  wave INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  ip_hash TEXT
);
CREATE INDEX IF NOT EXISTS scores_score ON scores (score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS scores_recent ON scores (created_at);
CREATE INDEX IF NOT EXISTS scores_ip ON scores (ip_hash, created_at);
