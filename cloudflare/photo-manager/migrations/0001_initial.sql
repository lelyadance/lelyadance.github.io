CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  object_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  category TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'deleted')),
  created_at TEXT NOT NULL,
  published_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_photos_public
  ON photos(status, published_at DESC);

CREATE TABLE IF NOT EXISTS admin_sessions (
  telegram_user_id TEXT PRIMARY KEY,
  draft_photo_id TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
