// The database layout. Every table is created on first use, so a fresh
// Cloudflare D1 database needs no manual setup.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     webauthn_id TEXT NOT NULL UNIQUE,
     is_owner INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE TABLE IF NOT EXISTS credentials (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     public_key TEXT NOT NULL,
     counter INTEGER NOT NULL DEFAULT 0,
     transports TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS credentials_user ON credentials(user_id)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS challenges (
     id TEXT PRIMARY KEY,
     challenge TEXT NOT NULL,
     kind TEXT NOT NULL,
     data TEXT,
     expires_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS items (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     catalog_id TEXT,
     title TEXT NOT NULL,
     tag TEXT NOT NULL DEFAULT 'Mine',
     object TEXT NOT NULL DEFAULT 'ticket',
     meta TEXT NOT NULL DEFAULT '{}',
     reach TEXT NOT NULL DEFAULT 'toward',
     when_text TEXT NOT NULL DEFAULT '',
     price_text TEXT NOT NULL DEFAULT '',
     why TEXT NOT NULL DEFAULT '',
     note TEXT NOT NULL DEFAULT '',
     lived_at TEXT,
     created_at TEXT NOT NULL DEFAULT (datetime('now'))
   )`,
  `CREATE INDEX IF NOT EXISTS items_user ON items(user_id, lived_at)`,
  `CREATE TABLE IF NOT EXISTS steps (
     id TEXT PRIMARY KEY,
     item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
     user_id TEXT NOT NULL,
     position INTEGER NOT NULL,
     text TEXT NOT NULL,
     note TEXT NOT NULL DEFAULT '',
     done INTEGER NOT NULL DEFAULT 0
   )`,
  `CREATE INDEX IF NOT EXISTS steps_item ON steps(item_id, position)`,
  `CREATE TABLE IF NOT EXISTS journal (
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     day TEXT NOT NULL,
     title TEXT NOT NULL DEFAULT '',
     body TEXT NOT NULL,
     written_at TEXT NOT NULL,
     PRIMARY KEY (user_id, day)
   )`,
  `CREATE TABLE IF NOT EXISTS catalog (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     tag TEXT NOT NULL,
     object TEXT NOT NULL,
     meta TEXT NOT NULL DEFAULT '{}',
     reach TEXT NOT NULL,
     price_text TEXT NOT NULL DEFAULT '',
     note TEXT NOT NULL DEFAULT '',
     steps TEXT NOT NULL DEFAULT '[]',
     sort INTEGER NOT NULL DEFAULT 0
   )`,
  // AI helpers. Each AI gets its own key (stored only as a hash) and can write
  // only the pages it made. The journal and the list are never open to AIs.
  `CREATE TABLE IF NOT EXISTS ais (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     key_hash TEXT NOT NULL UNIQUE,
     key_hint TEXT NOT NULL,
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     last_used_at TEXT,
     revoked_at TEXT
   )`,
  `CREATE INDEX IF NOT EXISTS ais_user ON ais(user_id)`,
  `CREATE TABLE IF NOT EXISTS pages (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     ai_id TEXT NOT NULL,
     ai_name TEXT NOT NULL,
     slug TEXT NOT NULL,
     title TEXT NOT NULL,
     summary TEXT NOT NULL DEFAULT '',
     body TEXT NOT NULL DEFAULT '',
     created_at TEXT NOT NULL DEFAULT (datetime('now')),
     updated_at TEXT NOT NULL,
     UNIQUE (user_id, slug)
   )`,
  `CREATE TABLE IF NOT EXISTS ai_activity (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL,
     ai_id TEXT,
     ai_name TEXT NOT NULL,
     at TEXT NOT NULL,
     action TEXT NOT NULL,
     ok INTEGER NOT NULL DEFAULT 1
   )`,
  `CREATE INDEX IF NOT EXISTS ai_activity_user ON ai_activity(user_id, at)`,
  // One-time codes for adding a passkey on another device. Stored as a hash,
  // good for 10 minutes, used once.
  `CREATE TABLE IF NOT EXISTS device_codes (
     code_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL,
     used_at INTEGER
   )`
];
