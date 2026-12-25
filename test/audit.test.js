import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, CODE, PASSWORD } from './helpers.js';
import { openStore } from '../server/db.js';
import { PALETTES } from '../shared/design.js';
import { simple } from '../shared/schedule.js';

const png = () => { const b = Buffer.alloc(40); b.write('89504e470d0a1a0a0000000d49484452', 'hex'); b.writeUInt32BE(9, 16); b.writeUInt32BE(9, 20); return b.toString('base64'); };
const values = (store, change = x => x) => Object.fromEntries(store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, change({ ...r.values }, r)]))]));
const setup = async t => { const a = await start(t); return { ...a, log: async (q = '') => (await (await a.get('/api/audit' + q)).json()).entries, json: async p => (await a.get(p)).json() }; };

test('publishing rates records who, when, from where, and every changed rate', async t => {
  const { store, post, log } = await setup(t);
  store.saveBoards(store.boards().map(b => ({ ...b, rows: b.rows.map(r => ({ ...r, values: Object.fromEntries(b.columns.map((c, i) => [c.key, `1.${i + 1}`])) })) })));
  assert.equal((await post('/api/rates/publish', { values: values(store) })).status, 200);
  const row = store.boards()[0].rows[0], key = store.boards()[0].columns[0].key;
  assert.equal((await post('/api/rates/publish', { values: values(store, (v, r) => (r.id === row.id ? { ...v, [key]: '1.15' } : v)) })).status, 200);
  const [e] = await log();
  assert.equal(e.action, 'rates.publish'); assert.equal(e.who, 'admin'); assert.equal(e.address, '127.0.0.1');
  assert.ok(Date.now() - Date.parse(e.at) < 5000);
  assert.equal(e.data.publication, store.latest('rates').id);
  assert.deepEqual(e.data.changes.map(c => [c.from, c.to]), [['1.1000', '1.1500']]);
  assert.match(e.data.changes[0].item, /US Dollar.*USD/);
});

test('a confirmed warning is on record', async t => {
  const { store, post, log } = await setup(t);
  const all = n => values(store, v => Object.fromEntries(Object.keys(v).map((k, i) => [k, String(n + i / 10)])));
  await post('/api/rates/publish', { values: all(1) });
  const r = await post('/api/rates/publish', { values: all(2) });
  assert.equal(r.status, 409);
  assert.equal((await post('/api/rates/publish', { values: all(2), confirmed: (await r.json()).confirm })).status, 200);
  assert.ok((await log())[0].data.confirmed.length > 0);
});

test('every action that changes something leaves an entry', async t => {
  const { store, post, log } = await setup(t), design = store.design(1), theme = PALETTES[0].theme, board = store.boards()[0];
  const did = async (path, body, action) => {
    const r = await post(path, body), out = await r.json();
    assert.equal(r.status, 200, `${path} ${JSON.stringify(out)}`);
    assert.equal((await log())[0].action, action, path); return out;
  };
  const settings = { ...store.settings(), changeLimit: 12 };
  await did('/api/settings/publish', { settings }, 'settings.publish');
  assert.deepEqual((await log())[0].data.changes, [{ item: 'Change limit', from: '10', to: '12' }]);
  const two = await did('/api/designs/save', { design: { ...design, name: 'Evening' } }, 'design.add');
  await did('/api/design/publish', { id: 1, design: { ...design, flagShape: 'circle' } }, 'design.publish');
  assert.ok((await log())[0].data.changes.some(c => c.item === 'Flag shape' && c.to === 'circle'));
  await did('/api/schedule/publish', { schedule: { ...simple(1), everyday: { day: 1, night: two.id } } }, 'schedule.publish');
  assert.ok((await log())[0].data.changes.some(c => c.to === 'Evening'), 'designs are named, not numbered');
  await did('/api/schedule/publish', { schedule: simple(1) }, 'schedule.publish');
  await did('/api/designs/remove', { id: two.id }, 'design.remove');
  assert.match((await log())[0].text, /Evening/);
  const p = await did('/api/palettes/save', { name: 'Ours', theme }, 'palette.save');
  await did('/api/palettes/remove', { id: p.id }, 'palette.remove');
  const pic = await did('/api/pictures/add', { name: 'Offer', data: png() }, 'poster.add');
  await did('/api/pictures/remove', { id: pic.id }, 'poster.remove');
  await did('/api/logo', { data: png() }, 'logo.add');
  await did('/api/rows', { board: board.id, rows: board.rows.slice(1) }, 'list.change');
  assert.deepEqual((await log())[0].data.changes.filter(c => c.to === '').length, 1);
  const before = (await log()).length;
  await post('/api/logout'); await post('/api/login', { password: 'wrong wrong wrong' });
  await post('/api/login', { password: PASSWORD });
  assert.deepEqual((await log()).slice(0, 3).map(e => e.action), ['login', 'login.failed', 'logout']);
  assert.equal((await log()).length, before + 3);
});

test('a refused action changes nothing and passwords never reach the log', async t => {
  const { store, post, log } = await setup(t), n = (await log()).length;
  await post('/api/settings/publish', { settings: {} }); await post('/api/designs/remove', { id: 99 });
  assert.equal((await log()).length, n);
  await post('/api/login', { password: 'secret-typo-1' });
  assert.ok(!JSON.stringify(await log()).includes('secret-typo') && !JSON.stringify(await log()).includes(PASSWORD) && !JSON.stringify(await log()).includes(CODE));
  // If the log cannot be written, the change does not happen either.
  const old = store.log; store.log = () => { throw new Error('full'); };
  t.mock.method(console, 'error', () => {});
  const limit = store.settings().changeLimit;
  assert.equal((await post('/api/settings/publish', { settings: { ...store.settings(), changeLimit: 33 } })).status, 500);
  store.log = old;
  assert.equal(store.settings().changeLimit, limit);
});

test('the log can be searched by day, kind and text', async t => {
  const { store, post, json } = await setup(t);
  await post('/api/palettes/save', { name: 'Desert sand', theme: PALETTES[0].theme });
  assert.equal((await json('/api/audit?q=desert')).entries.length, 1);
  assert.equal((await json('/api/audit?q=100%25')).entries.length, 0, 'a percent sign is just text');
  assert.ok((await json('/api/audit?kind=login')).entries.every(e => /^(login|logout|setup)/.test(e.action)));
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: store.settings().timeZone }).format(new Date());
  assert.ok((await json(`/api/audit?from=${day}&to=${day}`)).entries.length > 0);
  assert.equal((await json('/api/audit?from=2020-01-01&to=2020-01-02')).entries.length, 0);
  assert.equal((await (await start(t, { login: false })).get('/api/audit')).status, 401);
});

test('entries cannot be changed or deleted, and a forged file is found out', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'audit-')), file = join(dir, 'a.db');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let store = openStore(file);
  store.publish('rates', { boards: store.boards() }, 'admin', { address: '', action: 'rates.publish', text: 'x' });
  for (let i = 0; i < 4; i++) store.log({ who: 'admin', address: '', action: 'login', text: `entry ${i}` });
  const good = store.verify();
  assert.equal(good.ok, true); store.close();
  const forge = (...sql) => { const db = new DatabaseSync(file); try { for (const s of sql) db.exec(s); } finally { db.close(); } };
  assert.throws(() => forge("UPDATE audit SET who = 'x' WHERE id = 3"), /audit/);
  assert.throws(() => forge('DELETE FROM audit'), /audit/);
  assert.throws(() => forge("UPDATE publications SET payload = '{}'"), /audit/);
  forge('DROP TRIGGER publications_no_update', `UPDATE publications SET payload = replace(payload, 'USD', 'USX') WHERE kind = 'rates'`);
  store = openStore(file); assert.equal(store.verify().ok, false, 'old published rates are sealed too'); store.close();
  forge('DROP TRIGGER publications_no_update', `UPDATE publications SET payload = replace(payload, 'USX', 'USD') WHERE kind = 'rates'`);
  store = openStore(file); assert.equal(store.verify().ok, true); store.close();
  forge('DROP TRIGGER audit_no_update', "UPDATE audit SET who = 'x' WHERE id = 4");
  store = openStore(file); assert.deepEqual([store.verify().ok, store.verify().broken], [false, 4]); store.close();
});

test('a fingerprint written down earlier can be looked up', async t => {
  const { json, post } = await setup(t), a = await json('/api/audit/check');
  assert.equal(a.ok, true); assert.match(a.last.hash, /^[0-9a-f]{64}$/);
  await post('/api/logout'); await post('/api/login', { password: PASSWORD });
  assert.equal((await json(`/api/audit/check?seal=${a.last.hash.slice(0, 16)}`)).found.id, a.last.id);
  assert.equal((await json(`/api/audit/check?seal=${'0'.repeat(16)}`)).found, null);
});

test('the Excel file has one line per change and cannot run formulas', async t => {
  const { get, post, json } = await setup(t);
  await post('/api/palettes/save', { name: '=1+1', theme: PALETTES[0].theme });
  const r = await get('/api/audit/csv'), text = Buffer.from(await r.arrayBuffer()).toString('utf8');
  assert.match(r.headers.get('content-disposition'), /attachment; filename="audit-log.*\.csv"/);
  assert.ok(text.startsWith('\ufeffNo,'));
  assert.ok(!/(^|,)"?=/m.test(text)); assert.match(text, /,\d\d:\d\d:\d\d,admin,/);
  assert.equal((await json('/api/audit')).entries[0].action, 'audit.export');
});

test('what the TV had at a moment can be looked up', async t => {
  const { store, json, post } = await setup(t);
  await post('/api/settings/publish', { settings: { ...store.settings(), timeZone: 'Asia/Dubai' } });
  const pub = at => store.publish('rates', { boards: store.boards() }, 'admin', { address: '', action: 'rates.publish', text: '' }, at);
  const a = pub('2027-01-05T08:00:00.000Z'), b = pub('2027-01-05T12:00:00.000Z');
  assert.equal((await json('/api/audit/at?date=2027-01-05&time=13:00')).rates.id, a);
  assert.equal((await json('/api/audit/at?date=2027-01-05&time=16:30')).rates.id, b);
  assert.equal((await json('/api/audit/at?date=2027-01-05&time=11:00')).rates, null);
  assert.equal((await json('/api/audit/at?date=2027-01-05&time=15:59:59')).rates.id, a);
  assert.equal((await json('/api/audit/at?date=2027-01-05&time=16:00:01')).rates.id, b);
  assert.ok((await json('/api/audit/at?date=2027-01-05&time=13:00')).design.name);
});

test('a TV that connects, confirms and leaves is on record, without repeats', async t => {
  const { store, base, json } = await setup(t), { sha256 } = await import('../server/auth.js');
  store.addTv('tv-1', sha256('key-1'), { name: 'Counter', room: '', location: '' });
  const Cookie = 'ratetv=key-1', stop = new AbortController();
  const r = await fetch(`${base}/api/live`, { headers: { Cookie }, signal: stop.signal }); await r.body.getReader().read();
  const shows = () => fetch(`${base}/api/tv/showing`, { method: 'POST', headers: { Cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ rates: 7, design: 1 }) });
  await shows(); await shows();
  assert.deepEqual(store.audit({ kind: 'tv' }).map(e => e.action), ['tv.show', 'tv.online']);
  const now = new Intl.DateTimeFormat('en-CA', { timeZone: store.settings().timeZone }).format(Date.now() + 864e5);
  const at = await json(`/api/audit/at?date=${now}&time=12:00`);
  assert.deepEqual([at.tvs[0].name, at.tvs[0].online, at.tvs[0].confirmed.rates], ['Counter', true, 7]);
  stop.abort(); for (let i = 0; i < 40 && store.audit({ limit: 1 })[0].action !== 'tv.offline'; i++) await new Promise(r => setTimeout(r, 25));
  assert.equal(store.audit({ limit: 1 })[0].action, 'tv.offline');
  assert.equal((await fetch(`${base}/api/audit`, { headers: { Cookie } })).status, 401, 'a TV cannot read the log');
});
