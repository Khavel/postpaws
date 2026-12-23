-- No phone numbers or emails are stored. A card keeps the name as its greeting uses it, usually a first name. marks.k is a keyed hash (see api.js).
CREATE TABLE IF NOT EXISTS desks (id TEXT PRIMARY KEY, key_hash TEXT UNIQUE NOT NULL, space TEXT NOT NULL, name TEXT NOT NULL, sandbox INTEGER NOT NULL, ip TEXT, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, desk TEXT NOT NULL, space TEXT NOT NULL, donor TEXT NOT NULL, who TEXT NOT NULL, mode TEXT NOT NULL, body TEXT NOT NULL, made INTEGER NOT NULL, answer TEXT, amount REAL, monthly INTEGER, answered INTEGER, stopped INTEGER, checked INTEGER);
-- One row per reason to leave a donor alone: ask, stop, later, monthly, or hold (left alone to compare). Taking a reason back deletes only its own row.
CREATE TABLE IF NOT EXISTS marks (space TEXT NOT NULL, k TEXT NOT NULL, kind TEXT NOT NULL, desk TEXT NOT NULL, card TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (space, k, kind, desk, card)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS marks_card ON marks (card);
CREATE INDEX IF NOT EXISTS cards_desk ON cards (desk, made);
CREATE INDEX IF NOT EXISTS desks_made ON desks (sandbox, made);
