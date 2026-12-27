// An update, or a page that was left open, must never change the typed rates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { backupBeforeUpdate, openBackup, openStore, savedBackups } from '../server/db.js';
import { start } from './helpers.js';

const typed = (store, n) => Object.fromEntries(store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, Object.fromEntries(b.columns.map((c, i) => [c.key, `${n}.${i + 1}000`]))]))]));
const state = async a => (await a.get('/api/state')).json();

test('a page opened earlier cannot put its old rates back, not even one from an older version', async t => {
  const a = await start(t), old = typed(a.store, 1), before = await state(a);
  assert.equal((await a.post('/api/rates/publish', { values: typed(a.store, 2) })).status, 200);
  const now = JSON.stringify(a.store.boards()), rates = a.store.latest('rates').id;
  for (const base of [before.mark, undefined, 5]) for (const path of ['draft', 'publish']) {
    const r = await a.post(`/api/rates/${path}`, { values: old, base });
    assert.equal(r.status, 409, `${path} with ${base}`);
    const said = await r.json(); assert.match(said.error, /Reload/); assert.equal(said.confirm, undefined);
  }
  assert.equal(JSON.stringify(a.store.boards()), now);
  assert.equal(a.store.latest('rates').id, rates);
});

test('one page can save again and again, and hears when the rates changed elsewhere', async t => {
  const a = await start(t); let { mark } = await state(a);
  for (const n of [2, 3]) {
    const r = await a.post('/api/rates/draft', { values: typed(a.store, n), base: mark });
    assert.equal(r.status, 200); ({ mark } = await r.json());
  }
  assert.equal((await (await a.get('/api/status')).json()).mark, mark);
  assert.equal((await a.post('/api/rates/publish', { values: typed(a.store, 3), base: mark })).status, 200);
});

test('taking the rates from the TV takes the ones there now, and an old page cannot fill in anything', async t => {
  const a = await start(t), publish = async n => { const r = await a.post('/api/rates/publish', { values: typed(a.store, n) }); const b = await r.json(); assert.equal(r.status, 200); return b; };
  const { mark } = await publish(2); assert.equal(mark, a.store.mark(), 'the answer names the new mark');
  await a.post('/api/rates/draft', { values: typed(a.store, 9) });
  assert.equal((await a.post('/api/rates/load', { id: 'tv', base: mark })).status, 409);
  assert.equal((await a.post('/api/rates/load', { id: 'tv' })).status, 200);
  assert.equal(a.store.boards()[0].rows[0].values.buy, '2.1000');
});

test('publishing the same rates again also makes an old page old', async t => {
  const a = await start(t); await a.post('/api/rates/publish', { values: typed(a.store, 2) });
  const mark = a.store.mark(), boards = JSON.stringify(a.store.boards());
  assert.equal((await a.post('/api/rates/publish', { values: typed(a.store, 2) })).status, 200);
  assert.equal(JSON.stringify(a.store.boards()), boards); assert.notEqual(a.store.mark(), mark);
});

const folder = t => { const d = mkdtempSync(join(tmpdir(), 'update-')); t.after(() => rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })); return d; };
const used = (dir, version) => {
  const s = openStore(join(dir, 'app.db'));
  s.log({ who: 'server', action: 'app.start', text: 'App started.', data: version ? { version } : {} }); s.close();
};

test('the first start of another version saves a backup that can be brought back', t => {
  const dir = folder(t); used(dir, '0.6.0');
  const name = backupBeforeUpdate(dir, '0.7.0');
  assert.equal(name, 'before-update-0.6.0-to-0.7.0.backup');
  const copy = openBackup(join(dir, name)); assert.ok(copy); copy.close();
  assert.deepEqual(savedBackups(dir).map(b => b.name), [name]);
});

test('no backup at the first start ever, or at a restart of the same version', t => {
  const dir = folder(t);
  assert.equal(backupBeforeUpdate(dir, '0.7.0'), null); assert.equal(existsSync(join(dir, 'app.db')), false, 'makes no empty database');
  used(dir, '0.7.0'); assert.equal(backupBeforeUpdate(dir, '0.7.0'), null);
});

test('an older version that did not write its number is backed up too, and strange numbers make no file names', t => {
  const dir = folder(t); used(dir);
  assert.equal(backupBeforeUpdate(dir, '0.7.0'), 'before-update-older-to-0.7.0.backup');
  used(dir, '../../x'); assert.equal(backupBeforeUpdate(dir, '0.7.0'), 'before-update-older-to-0.7.0.backup');
});

test('a copy that could not be restored does not replace a good one, and leaves nothing behind', t => {
  const dir = folder(t); used(dir, '0.6.0'); const name = backupBeforeUpdate(dir, '0.7.0'), good = readFileSync(join(dir, name));
  const db = new DatabaseSync(join(dir, 'app.db')); db.exec("DROP TRIGGER audit_no_update; UPDATE audit SET text = 'changed' WHERE id = 1"); db.close();
  assert.throws(() => backupBeforeUpdate(dir, '0.7.0'));
  assert.ok(readFileSync(join(dir, name)).equals(good));
  assert.deepEqual(readdirSync(dir).filter(f => !/^app\.db/.test(f)), [name]);
});

test('a folder or link with the name of a backup is not one', t => {
  const dir = folder(t); mkdirSync(join(dir, 'before-update-0.1.0-to-0.2.0.backup'));
  try { symlinkSync(join(dir, 'gone'), join(dir, 'before-update-0.2.0-to-0.3.0.backup')); } catch { /* Windows may not allow links */ }
  assert.deepEqual(savedBackups(dir), []);
});

test('only the three newest are kept, and nothing else is deleted', t => {
  const dir = folder(t); writeFileSync(join(dir, 'before-change.backup'), 'x'); let last = '0.1.0'; used(dir, last);
  for (const v of ['0.2.0', '0.3.0', '0.4.0', '0.5.0']) { assert.ok(backupBeforeUpdate(dir, v)); used(dir, v); last = v; }
  assert.equal(savedBackups(dir).length, 3); assert.ok(savedBackups(dir)[0].name.endsWith('to-0.5.0.backup'));
  assert.ok(existsSync(join(dir, 'before-change.backup'))); assert.ok(!readdirSync(dir).some(f => f.endsWith('.new')));
});

test('the saved backups can be downloaded with a login, and no other file', async t => {
  const dir = folder(t); used(dir, '0.6.0'); const name = backupBeforeUpdate(dir, '0.7.0');
  const a = await start(t, { copyFile: join(dir, 'before-change.backup') });
  assert.deepEqual((await state(a)).saved.map(b => b.name), [name]);
  const r = await a.get(`/api/backup/saved?name=${name}`); assert.equal(r.status, 200);
  assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0, 6).toString(), 'SQLite');
  assert.equal(a.store.audit({ limit: 1 })[0].action, 'backup.download');
  for (const bad of ['app.db', '../app.db', '', 'before-update-x']) assert.equal((await a.get(`/api/backup/saved?name=${encodeURIComponent(bad)}`)).status, 404);
  a.setCookie(''); assert.equal((await a.get(`/api/backup/saved?name=${name}`)).status, 401);
});
