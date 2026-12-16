-- Additional gallery administrators are managed by the permanent owner in Telegram.
-- ADMIN_TELEGRAM_IDS remains the owner allowlist in Cloudflare Worker secrets.
CREATE TABLE IF NOT EXISTS photo_admins (
  telegram_user_id TEXT PRIMARY KEY,
  username TEXT,
  first_name TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'active', 'rejected')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_photo_admins_status
  ON photo_admins(status);
