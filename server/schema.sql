-- No phone numbers or emails are stored. A card keeps the name as its greeting uses it, usually a first name. marks.k is a keyed hash (see api.js).
CREATE TABLE IF NOT EXISTS desks (id TEXT PRIMARY KEY, key_hash TEXT UNIQUE NOT NULL, space TEXT NOT NULL, name TEXT NOT NULL, sandbox INTEGER NOT NULL, ip TEXT, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, desk TEXT NOT NULL, space TEXT NOT NULL, donor TEXT NOT NULL, who TEXT NOT NULL, mode TEXT NOT NULL, body TEXT NOT NULL, made INTEGER NOT NULL, answer TEXT, amount REAL, monthly INTEGER, answered INTEGER, stopped INTEGER, checked INTEGER);
-- One row per reason to leave a donor alone: ask, stop, later, monthly, quiet (a follower who is never asked), or hold (left alone to compare). Taking a reason back deletes only its own row.
CREATE TABLE IF NOT EXISTS marks (space TEXT NOT NULL, k TEXT NOT NULL, kind TEXT NOT NULL, desk TEXT NOT NULL, card TEXT NOT NULL, until INTEGER NOT NULL, PRIMARY KEY (space, k, kind, desk, card)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS marks_card ON marks (card);
CREATE INDEX IF NOT EXISTS cards_desk ON cards (desk, made);
CREATE INDEX IF NOT EXISTS desks_made ON desks (sandbox, made);
-- Following an animal. A follower is a keyed hash and a secret inbox link; the address itself is not stored. grp 0 is never asked, so the platform can see what asking brings. grp 2 is someone trying the demo by hand and is left out of that comparison. posts.match is what the sponsor added to a gift.
CREATE TABLE IF NOT EXISTS animals (id TEXT PRIMARY KEY, desk TEXT NOT NULL, space TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, about TEXT NOT NULL, made INTEGER NOT NULL, home INTEGER);
CREATE TABLE IF NOT EXISTS updates (id TEXT PRIMARY KEY, animal TEXT NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, ask TEXT, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS follows (id TEXT PRIMARY KEY, animal TEXT NOT NULL, desk TEXT NOT NULL, space TEXT NOT NULL, k TEXT NOT NULL, grp INTEGER NOT NULL, lang TEXT NOT NULL, made INTEGER NOT NULL, ended INTEGER, UNIQUE (animal, k));
CREATE TABLE IF NOT EXISTS posts (card TEXT PRIMARY KEY, follow TEXT NOT NULL, upd TEXT NOT NULL, made INTEGER NOT NULL, match REAL);
-- People who said other animals may write to them too.
CREATE TABLE IF NOT EXISTS wider (space TEXT NOT NULL, k TEXT NOT NULL, PRIMARY KEY (space, k)) WITHOUT ROWID;
-- Email (mail.js). `waits` holds an address for two days until its owner confirms it, `mails` the confirmed ones. Both are encrypted. `sent` lists the postcards that went out by email.
CREATE TABLE IF NOT EXISTS waits (id TEXT PRIMARY KEY, animal TEXT NOT NULL, space TEXT NOT NULL, k TEXT NOT NULL, lang TEXT NOT NULL, wide INTEGER NOT NULL, addr TEXT NOT NULL, ip TEXT, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mails (space TEXT NOT NULL, k TEXT NOT NULL, addr TEXT NOT NULL, PRIMARY KEY (space, k)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS sent (card TEXT PRIMARY KEY, made INTEGER NOT NULL) WITHOUT ROWID;
-- A small JPEG the rescuer adds, re-encoded in the browser, so it carries no location or camera data.
CREATE TABLE IF NOT EXISTS photos (animal TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS animals_space ON animals (space, made);
CREATE INDEX IF NOT EXISTS updates_animal ON updates (animal, made);
CREATE INDEX IF NOT EXISTS follows_desk ON follows (desk);
CREATE INDEX IF NOT EXISTS follows_person ON follows (space, k);
CREATE INDEX IF NOT EXISTS posts_follow ON posts (follow, made);
CREATE INDEX IF NOT EXISTS posts_upd ON posts (upd);
