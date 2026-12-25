CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 role TEXT NOT NULL CHECK(role IN ('admin','accountant')),
 password_hash TEXT NOT NULL,
 must_change INTEGER NOT NULL DEFAULT 0,
 enabled INTEGER NOT NULL DEFAULT 1,
 generation TEXT NOT NULL,
 created_at TEXT NOT NULL
);
ALTER TABLE sessions ADD COLUMN user_id TEXT;
