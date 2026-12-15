const { DatabaseSync } = require('node:sqlite');

function openStore(file) {
  const db = new DatabaseSync(file);
  // Keep the original Mac schema readable by both clients.
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS farm(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
    CREATE TABLE IF NOT EXISTS entry(
      id INTEGER PRIMARY KEY, farm INTEGER NOT NULL REFERENCES farm(id),
      kind TEXT NOT NULL, body TEXT NOT NULL, original BLOB,
      created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE UNIQUE INDEX IF NOT EXISTS animal_tag ON entry(farm,body) WHERE kind='Animal';
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, action TEXT, farm INTEGER, item INTEGER, created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TRIGGER IF NOT EXISTS log_entry AFTER INSERT ON entry BEGIN
      INSERT INTO audit(action,farm,item) VALUES(NEW.kind,NEW.farm,NEW.id); END;
    CREATE TRIGGER IF NOT EXISTS log_farm AFTER INSERT ON farm BEGIN
      INSERT INTO audit(action,farm) VALUES('Alta',NEW.id); END;
  `);
  const farms = db.prepare('SELECT id,name FROM farm ORDER BY name');
  const entries = db.prepare("SELECT id,kind,body,datetime(created,'localtime') AS date FROM entry WHERE farm=? ORDER BY id DESC");
  return {
    list(farm) {
      const all = farms.all();
      const id = farm ?? all[0]?.id ?? null;
      return { farms: all, farm: id, rows: entries.all(id) };
    },
    save(farm, kind, value, original = null) {
      const body = typeof value === 'string' ? value.trim() : '';
      if (!body || body.length > 4000 || body.includes('\0')) throw Error('invalid');
      if (kind === 'Explotación') return db.prepare('INSERT INTO farm(name) VALUES(?)').run(body).lastInsertRowid;
      if (!['Animal','Nota','Documento'].includes(kind)) throw Error('invalid');
      if (kind === 'Documento' ? !Buffer.isBuffer(original) || !original.length || original.length > 25000000 : original !== null) throw Error('invalid');
      db.prepare('INSERT INTO entry(farm,kind,body,original) VALUES(?,?,?,?)')
        .run(farm, kind, kind === 'Animal' ? body.toUpperCase() : body, original);
      return farm;
    },
    original(farm, id) {
      return db.prepare("SELECT original,body FROM entry WHERE farm=? AND id=? AND kind='Documento'").get(farm, id);
    },
    backup(target) {
      db.prepare('VACUUM INTO ?').run(target);
      try { require('node:fs').chmodSync(target, 0o600); } catch {}
    },
    close() { db.close(); },
  };
}
module.exports = { openStore };
