CREATE TABLE journal(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 nonce TEXT NOT NULL UNIQUE,
 at TEXT NOT NULL,
 actor TEXT NOT NULL,
 action TEXT NOT NULL,
 reason TEXT NOT NULL,
 item TEXT NOT NULL,
 prior TEXT, current TEXT NOT NULL
);
CREATE INDEX item_history ON journal(item,seq);
CREATE TRIGGER no_rewrite BEFORE UPDATE ON journal BEGIN SELECT RAISE(ABORT,'immutable journal'); END;
CREATE TRIGGER no_erase BEFORE DELETE ON journal BEGIN SELECT RAISE(ABORT,'immutable journal'); END;
CREATE TABLE records(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL);
CREATE INDEX changed ON records(version);
CREATE INDEX bill_payments ON records(json_extract(data,'$.bill'));
CREATE TRIGGER project AFTER INSERT ON journal BEGIN
 INSERT INTO records(id,version,data) VALUES(NEW.item,NEW.seq,NEW.current)
 ON CONFLICT(id) DO UPDATE SET version=NEW.seq,data=NEW.current;
END;
CREATE TABLE sessions(token TEXT PRIMARY KEY, role TEXT NOT NULL, expiry INTEGER NOT NULL, generation TEXT NOT NULL);
CREATE TABLE pins(generation TEXT PRIMARY KEY, digest TEXT NOT NULL);
CREATE TABLE security(seq INTEGER PRIMARY KEY, at TEXT NOT NULL, role TEXT NOT NULL, event TEXT NOT NULL);
CREATE INDEX security_time ON security(at);
CREATE TRIGGER security_no_update BEFORE UPDATE ON security BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TRIGGER security_no_delete BEFORE DELETE ON security BEGIN SELECT RAISE(ABORT,'immutable history'); END;
CREATE TABLE throttle(name TEXT PRIMARY KEY,until_ms INTEGER NOT NULL, hits INTEGER NOT NULL);
CREATE TABLE mail(month TEXT PRIMARY KEY,sent TEXT NOT NULL);
