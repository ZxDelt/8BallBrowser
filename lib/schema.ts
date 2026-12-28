// Plain SQL shared by the app and the scripts in scripts/.

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS table_types (
    kind TEXT PRIMARY KEY, label TEXT NOT NULL,
    rate INTEGER NOT NULL CHECK (rate > 0), sort INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tables (
    id INTEGER PRIMARY KEY, kind TEXT NOT NULL REFERENCES table_types(kind),
    name TEXT NOT NULL, cloth TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY, table_id INTEGER NOT NULL REFERENCES tables(id),
    table_name TEXT NOT NULL, kind TEXT NOT NULL, player TEXT NOT NULL DEFAULT '',
    rate INTEGER NOT NULL, limit_min INTEGER,
    started_at INTEGER NOT NULL, paused_at INTEGER, paused_ms INTEGER NOT NULL DEFAULT 0,
    ended_at INTEGER, minutes INTEGER, amount INTEGER,
    discount INTEGER NOT NULL DEFAULT 0, paid INTEGER, method TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','void'))
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS one_open_session ON sessions(table_id) WHERE status = 'open'`,
  `CREATE INDEX IF NOT EXISTS sessions_ended ON sessions(ended_at)`,
  `CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1), hall_name TEXT NOT NULL,
    min_minutes INTEGER NOT NULL, day_start_hour INTEGER NOT NULL,
    discount_limit INTEGER NOT NULL DEFAULT 20
  )`,
  `CREATE TABLE IF NOT EXISTS owner (
    id INTEGER PRIMARY KEY CHECK (id = 1), salt TEXT NOT NULL, hash TEXT NOT NULL,
    wrong INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS owner_unlocks (token TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sign_in_tries (ip TEXT PRIMARY KEY, tries INTEGER NOT NULL, until INTEGER NOT NULL)`,
];

/** First run only. Safe if two servers start together: the settings row is written last, in the same transaction. */
export const SEED = [
  `INSERT OR IGNORE INTO table_types VALUES ('pool', '8-ball', 200, 1), ('snooker', 'Snooker', 300, 2)`,
  `INSERT INTO tables (kind, name, cloth)
   SELECT * FROM (VALUES
     ('pool', '8-ball 1', 'blue'), ('pool', '8-ball 2', 'blue'), ('pool', '8-ball 3', 'blue'),
     ('snooker', 'Snooker 1', 'green'), ('snooker', 'Snooker 2', 'green'))
   WHERE NOT EXISTS (SELECT 1 FROM settings)`,
  `INSERT OR IGNORE INTO settings (id, hall_name, min_minutes, day_start_hour) VALUES (1, 'My pool hall', 0, 5)`,
];
