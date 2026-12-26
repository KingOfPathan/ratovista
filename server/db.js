// All database code lives here, so the storage can be swapped (D-012).
import { DatabaseSync } from 'node:sqlite';
import { sha256 } from './auth.js';
import { makeKey } from './apk.js';
import { actionsOf } from '../shared/audit.js';
import { PLAIN } from '../shared/design.js';
import { complete } from '../shared/languages.js';
import { example } from './example.js';

// Append only. Each entry upgrades the database by one version.
const MIGRATIONS = [`
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE boards (rate_set TEXT NOT NULL, id TEXT NOT NULL, pos INTEGER NOT NULL,
    data TEXT NOT NULL, PRIMARY KEY (rate_set, id));
  CREATE TABLE designs (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE publications (id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('rates','design')), rate_set TEXT, targets TEXT NOT NULL,
    payload TEXT NOT NULL, user TEXT NOT NULL, created_at TEXT NOT NULL);
`, `
  CREATE TABLE users (id INTEGER PRIMARY KEY CHECK (id = 1), name TEXT NOT NULL, password TEXT NOT NULL);
  CREATE TABLE sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires INTEGER NOT NULL);
  CREATE TABLE media (id TEXT PRIMARY KEY, type TEXT NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
`, `
  CREATE TABLE tvs (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, name TEXT NOT NULL, room TEXT NOT NULL, location TEXT NOT NULL,
    showing TEXT, last_seen TEXT, created_at TEXT NOT NULL);
`, `
  ALTER TABLE media ADD COLUMN name TEXT NOT NULL DEFAULT '';
  CREATE TABLE palettes (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, theme TEXT NOT NULL);
`, `
  CREATE TABLE audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL, who TEXT NOT NULL, address TEXT NOT NULL, action TEXT NOT NULL,
    text TEXT NOT NULL, data TEXT NOT NULL, prev TEXT NOT NULL, hash TEXT NOT NULL);
  CREATE INDEX audit_at ON audit (at);
`, `
  ALTER TABLE tvs ADD COLUMN app TEXT NOT NULL DEFAULT '';
`, `
  CREATE TABLE brand (key TEXT PRIMARY KEY, value BLOB NOT NULL);
`];
// The database itself refuses to change or delete what was logged and published. Checked again at every start.
const GUARDS = ['audit', 'publications'].flatMap(t => ['UPDATE', 'DELETE'].map(what => [`${t}_no_${what.toLowerCase()}`, what, t]));
const TABLES = ['settings', 'boards', 'designs', 'publications', 'users', 'media', 'tvs', 'palettes', 'audit', 'brand'];
const seal = p => sha256(JSON.stringify([p.id, p.kind, p.payload, p.user, p.created_at]));
const link = e => sha256(JSON.stringify([e.id, e.at, e.who, e.address, e.action, e.text, e.data, e.prev]));

// A backup is the whole database. Refused unless it is complete and its log is untouched.
export function openBackup(file) {
  let db;
  try {
    db = new DatabaseSync(file, { readOnly: true });
    const v = db.prepare('PRAGMA user_version').get().user_version;
    if (v < 5 || v > MIGRATIONS.length || db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') return null;
  } catch { return null; } finally { db?.close(); }
  let store;
  try { store = openStore(file); if (store.verify().ok && store.latest('design')) return store; } catch { /* not ours */ }
  store?.close(); return null;
}

export function openStore(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

  // All or nothing. A step inside another one joins it.
  let busy = false;
  function tx(work) {
    if (busy) return work();
    db.exec('BEGIN IMMEDIATE');
    busy = true;
    try { const r = work(); db.exec('COMMIT'); return r; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
    finally { busy = false; }
  }

  const version = db.prepare('PRAGMA user_version').get().user_version;
  if (version > MIGRATIONS.length) throw new Error('This data was made by a newer version of the app.');
  for (let v = version; v < MIGRATIONS.length; v++) {
    tx(() => { db.exec(MIGRATIONS[v]); db.exec(`PRAGMA user_version = ${v + 1}`); });
  }

  const guard = on => { for (const [name, what, table] of GUARDS) db.exec(on ? `CREATE TRIGGER IF NOT EXISTS ${name} BEFORE ${what} ON ${table} BEGIN SELECT RAISE(ABORT, 'The audit log cannot be changed.'); END` : `DROP TRIGGER IF EXISTS ${name}`); };
  guard(true);
  const entry = r => r && ({ ...r, data: JSON.parse(r.data) });
  // Copies tables from a backup file. Reading it by name keeps this one step in the database.
  const from = (file, work) => {
    db.prepare('ATTACH ? AS old').run(file);
    try { return tx(work); } finally { db.exec('DETACH old'); }
  };
  const copy = table => db.exec(`DELETE FROM main.${table}; INSERT INTO main.${table} SELECT * FROM old.${table}`);

  const store = {
    tx,
    // Each entry carries the fingerprint of the one before, so a later change breaks the chain.
    log: ({ at = new Date().toISOString(), who = '', address = '', action, text, data = {} }) => tx(() => {
      const last = db.prepare('SELECT id, hash FROM audit ORDER BY id DESC LIMIT 1').get();
      const e = { id: (last?.id ?? 0) + 1, at, who, address, action, text, data: JSON.stringify(data), prev: last?.hash ?? '' };
      db.prepare('INSERT INTO audit (id, at, who, address, action, text, data, prev, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(e.id, e.at, e.who, e.address, e.action, e.text, e.data, e.prev, link(e));
    }),
    audit: ({ from: a, to: b, kind, q, before, limit = -1 } = {}) => {
      const where = ['1'], values = [];
      const add = (sql, ...v) => { where.push(sql); values.push(...v); };
      if (a) add('at >= ?', a);
      if (b) add('at < ?', b);
      if (before) add('id < ?', before);
      if (kind) { const list = actionsOf(kind); add(`action IN (${list.map(() => '?').join()})`, ...list); }
      if (q) { const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`; add("(text LIKE ? ESCAPE '\\' OR data LIKE ? ESCAPE '\\' OR who LIKE ? ESCAPE '\\' OR address LIKE ? ESCAPE '\\')", like, like, like, like); }
      return db.prepare(`SELECT * FROM audit WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`).all(...values, limit).map(entry);
    },
    // Walks the whole chain and compares everything ever published with the fingerprint in the log.
    verify: () => {
      const sealed = new Map(), out = (ok, broken) => ({ ok, broken, count, last });
      let prev = '', count = 0, last = null;
      for (const e of db.prepare('SELECT * FROM audit ORDER BY id').iterate()) {
        if (e.id !== count + 1 || e.prev !== prev || e.hash !== link(e)) return out(false, count + 1);
        const d = JSON.parse(e.data);
        for (const [id, s] of d.sealed ?? (d.seal ? [[d.publication, d.seal]] : [])) sealed.set(id, [s, e.id]);
        count = e.id; prev = e.hash; last = { id: e.id, at: e.at, hash: e.hash };
      }
      for (const p of db.prepare('SELECT * FROM publications').iterate()) {
        const s = sealed.get(p.id);
        if (!s || s[0] !== seal(p)) return out(false, s?.[1] ?? null);
        sealed.delete(p.id);
      }
      return sealed.size ? out(false, [...sealed.values()][0][1]) : out(count > 0, null);
    },
    health: () => {
      const structure = db.prepare('PRAGMA user_version').get().user_version;
      return { structure, ok: structure === MIGRATIONS.length && db.prepare('PRAGMA integrity_check').get().integrity_check === 'ok' && !db.prepare('PRAGMA foreign_key_check').all().length };
    },
    sealed: hash => db.prepare('SELECT id, at FROM audit WHERE substr(hash, 1, ?) = ?').get(hash.length, hash) ?? null,
    // What was published at a moment, and what each TV had said by then.
    at: when => {
      const p = kind => read(db.prepare('SELECT * FROM publications WHERE kind = ? AND created_at <= ? ORDER BY created_at DESC, id DESC LIMIT 1').get(kind, when));
      const tvs = new Map();
      for (const e of db.prepare("SELECT * FROM audit WHERE at <= ? AND (action LIKE 'tv.%' OR action LIKE 'app.%') ORDER BY id").all(when).map(entry)) {
        if (!e.data.tv) { for (const tv of tvs.values()) tv.online = false; continue; }
        if (e.action === 'tv.remove') { tvs.delete(e.data.tv); continue; }
        const tv = tvs.get(e.data.tv) ?? { name: e.data.name, online: false, confirmed: null };
        if (e.action === 'tv.show') tv.confirmed = { at: e.at, rates: e.data.rates, design: e.data.design };
        if (e.action === 'tv.online' || e.action === 'tv.offline') tv.online = e.action === 'tv.online';
        tvs.set(e.data.tv, tv);
      }
      return { rates: p('rates') ?? null, design: p('design') ?? null, tvs: [...tvs.values()] };
    },
    // Open logins stay behind.
    backup: file => {
      db.prepare('VACUUM INTO ?').run(file);
      const c = new DatabaseSync(file);
      try { c.exec('PRAGMA secure_delete = ON; DELETE FROM sessions'); } finally { c.close(); }
    },
    // Everything, for a new server.
    takeOver: (file, e) => from(file, () => { guard(false); db.exec('DELETE FROM main.sessions'); TABLES.forEach(copy); guard(true); store.log(e); }),
    // The look and the lists only. Rates come back as a draft, and log, history, TVs and password stay as they are.
    // exact also takes over that there was no brand, for undoing.
    restore: (file, user, e, exact) => from(file, () => {
      ['settings', 'boards', 'designs', 'palettes'].forEach(copy);
      db.exec("INSERT INTO main.media SELECT * FROM old.media WHERE true ON CONFLICT (id) DO UPDATE SET name = excluded.name WHERE excluded.name != ''");
      // Not the signing key, or the TVs of this server would refuse every update. A backup without a brand changes nothing here.
      if (exact || db.prepare("SELECT 1 FROM old.brand WHERE key = 'name'").get()) {
        db.exec("DELETE FROM main.brand WHERE key NOT IN ('signing', 'revision'); INSERT INTO main.brand SELECT * FROM old.brand WHERE key NOT IN ('signing', 'revision')");
        store.nextApp();
      }
      const look = db.prepare("SELECT payload FROM old.publications WHERE kind = 'design' ORDER BY id DESC LIMIT 1").get();
      store.publish('design', JSON.parse(look.payload), user, e);
    }),
    // Back to a new installation. Log, everything published, TVs, password and signing key stay.
    reset: (user, e) => tx(() => {
      const branded = !!store.brand().name, { timeZone } = store.settings();
      db.exec("DELETE FROM settings; DELETE FROM boards; DELETE FROM designs; DELETE FROM palettes; DELETE FROM media WHERE name != ''");
      store.saveBrand({});
      if (branded) store.nextApp();
      seed(user, e, { ...example.settings, timeZone });
    }),
    settings: () => complete(Object.fromEntries(db.prepare('SELECT key, value FROM settings').all()
      .map(r => [r.key, JSON.parse(r.value)]))),
    boards: () => db.prepare("SELECT data FROM boards WHERE rate_set = 'main' ORDER BY pos").all()
      .map(r => JSON.parse(r.data)),
    saveBoards: boards => tx(() => {
      const q = db.prepare("UPDATE boards SET data = ? WHERE rate_set = 'main' AND id = ?");
      for (const b of boards) q.run(JSON.stringify(b), b.id);
    }),
    saveSettings: all => tx(() => {
      const q = db.prepare('INSERT OR REPLACE INTO settings VALUES (?, ?)');
      for (const [k, v] of Object.entries(all)) q.run(k, JSON.stringify(v));
    }),
    // The key that signs the TV app is kept apart, so it is never sent to a page by accident.
    brand: () => { const { signing, ...b } = Object.fromEntries(db.prepare('SELECT key, value FROM brand').all().map(r => [r.key, r.value])); return b; },
    signing: () => JSON.parse(db.prepare("SELECT value FROM brand WHERE key = 'signing'").get().value),
    saveBrand: b => tx(() => {
      db.exec("DELETE FROM brand WHERE key NOT IN ('signing', 'revision')");
      for (const [k, v] of Object.entries(b)) if (v !== null) db.prepare('INSERT INTO brand VALUES (?, ?)').run(k, v);
    }),
    nextApp: () => db.exec("INSERT INTO brand VALUES ('revision', 1) ON CONFLICT (key) DO UPDATE SET value = value + 1"),
    // One administrator for now. The CHECK on id makes a second first-start impossible.
    user: () => db.prepare('SELECT * FROM users').get(),
    addUser: password => db.prepare("INSERT OR IGNORE INTO users VALUES (1, 'admin', ?)").run(password).changes === 1,
    // Only if it is still the old one.
    changePassword: (old, next) => {
      if (!db.prepare('UPDATE users SET password = ? WHERE password = ?').run(next, old ?? '').changes) return false;
      db.exec('DELETE FROM sessions');
      return true;
    },
    addSession: (token, days) => {
      db.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now());
      db.prepare('INSERT INTO sessions VALUES (?, 1, ?)').run(token, Date.now() + days * 864e5);
    },
    session: token => db.prepare(`SELECT u.name FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.expires > ?`).get(token, Date.now()),
    endSession: token => db.prepare('DELETE FROM sessions WHERE token = ?').run(token),
    resetLogin: () => tx(() => { db.exec('DELETE FROM users'); store.log({ who: 'server', action: 'login.reset', text: 'The password was removed on the server itself.' }); }),
    tvs: () => db.prepare('SELECT id, name, room, location, showing, app, last_seen AS seen FROM tvs ORDER BY location, room, name').all()
      .map(t => ({ ...t, showing: JSON.parse(t.showing) })),
    tv: key => db.prepare('SELECT id, name FROM tvs WHERE key = ?').get(key),
    addTv: (id, key, t) => db.prepare('INSERT INTO tvs (id, key, name, room, location, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(id, key, t.name, t.room, t.location, new Date().toISOString()),
    tvApp: (id, version) => db.prepare('UPDATE tvs SET app = ? WHERE id = ?').run(version, id),
    removeTv: id => db.prepare('DELETE FROM tvs WHERE id = ?').run(id).changes === 1,
    tvSeen: (id, showing) => db.prepare('UPDATE tvs SET last_seen = ?, showing = COALESCE(?, showing) WHERE id = ?')
      .run(new Date().toISOString(), showing ? JSON.stringify(showing) : null, id),
    // Only pictures with a name are listed under Posters. A logo has none.
    addMedia: (id, type, data, name = '') => db.prepare(`INSERT INTO media (id, type, data, created_at, name) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET name = excluded.name WHERE excluded.name != ''`).run(id, type, data, new Date().toISOString(), name),
    pictures: () => db.prepare("SELECT id, name FROM media WHERE name != '' ORDER BY created_at, rowid").all().map(p => ({ ...p })),
    removeMedia: id => db.prepare("DELETE FROM media WHERE id = ? AND name != ''").run(id),
    palettes: () => db.prepare('SELECT * FROM palettes ORDER BY id').all().map(p => ({ ...p, theme: JSON.parse(p.theme) })),
    addPalette: (name, theme) => Number(db.prepare('INSERT INTO palettes (name, theme) VALUES (?, ?)').run(name, JSON.stringify(theme)).lastInsertRowid),
    savePalette: (id, name, theme) => db.prepare('UPDATE palettes SET name = ?, theme = ? WHERE id = ?').run(name, JSON.stringify(theme), id),
    removePalette: id => db.prepare('DELETE FROM palettes WHERE id = ?').run(id).changes === 1,
    media: id => db.prepare('SELECT type, data FROM media WHERE id = ?').get(id),
    designs: () => db.prepare('SELECT id, data FROM designs ORDER BY id').all().map(r => ({ id: r.id, design: { ...PLAIN, ...JSON.parse(r.data) } })),
    design: id => { const all = store.designs(); return (id === undefined ? all[0] : all.find(d => d.id === id))?.design; },
    addDesign: d => Number(db.prepare('INSERT INTO designs (data) VALUES (?)').run(JSON.stringify(d)).lastInsertRowid),
    saveDesign: (id, d) => db.prepare('UPDATE designs SET data = ? WHERE id = ?').run(JSON.stringify(d), id),
    removeDesign: id => db.prepare('DELETE FROM designs WHERE id = ?').run(id),
    publish: (kind, payload, user, e = { action: `${kind}.publish`, text: '' }, at = new Date().toISOString()) => tx(() => {
      const r = db.prepare(`INSERT INTO publications (kind, rate_set, targets, payload, user, created_at)
        VALUES (?, ?, '"all"', ?, ?, ?)`)
        .run(kind, kind === 'rates' ? 'main' : null, JSON.stringify(payload), user, at);
      const id = Number(r.lastInsertRowid);
      store.log({ who: user, at, ...e, data: { ...e.data, publication: id, seal: seal(db.prepare('SELECT * FROM publications WHERE id = ?').get(id)) } });
      return id;
    }),
    latest(kind) { return read(db.prepare('SELECT * FROM publications WHERE kind = ? ORDER BY id DESC LIMIT 1').get(kind)); },
    publication(id) { return read(db.prepare('SELECT * FROM publications WHERE id = ?').get(id)); },
    history: () => db.prepare(`SELECT id, kind, user, created_at AS at FROM publications
      WHERE kind = 'rates' ORDER BY id DESC LIMIT 50`).all(),
    close: () => db.close(),
  };
  function read(r) { return r && { id: r.id, kind: r.kind, at: r.created_at, user: r.user, payload: JSON.parse(r.payload) }; }

  function seed(user, e, settings = example.settings) {
    store.saveSettings(settings);
    // Without the example rates, or somebody could publish them by mistake.
    const empty = r => ({ ...r, values: Object.fromEntries(Object.keys(r.values).map(k => [k, ''])) });
    example.boards.forEach((b, i) => db.prepare("INSERT INTO boards VALUES ('main', ?, ?, ?)").run(b.id, i, JSON.stringify({ ...b, rows: b.rows.map(empty) })));
    store.addDesign(example.design);
    store.publish('design', { design: example.design, settings }, user, e);
  }
  if (!db.prepare('SELECT 1 FROM audit LIMIT 1').get()) {
    const old = db.prepare('SELECT * FROM publications ORDER BY id').all();
    store.log({ who: 'system', action: 'log.start', text: old.length ? `The audit log starts here. ${old.length} earlier publications are sealed as they were found.` : 'The audit log starts here.', data: { sealed: old.map(p => [p.id, seal(p)]) } });
  }
  if (!db.prepare("SELECT 1 FROM brand WHERE key = 'signing'").get()) db.prepare("INSERT INTO brand VALUES ('signing', ?)").run(JSON.stringify(makeKey()));
  if (!db.prepare('SELECT 1 FROM boards LIMIT 1').get()) tx(() => seed('system', { action: 'design.publish', text: 'Example design of a new installation.' }));
  return store;
}
