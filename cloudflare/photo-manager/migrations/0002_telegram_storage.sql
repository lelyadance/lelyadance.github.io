-- Telegram file_id becomes the source of truth for image bytes.
-- object_key remains populated with a telegram:<file_id> marker only because
-- migration 0001 created it as NOT NULL. No R2 bucket or object is used.
ALTER TABLE photos ADD COLUMN telegram_file_id TEXT;

CREATE INDEX IF NOT EXISTS idx_photos_telegram_file
  ON photos(telegram_file_id);
