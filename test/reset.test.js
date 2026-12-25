import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, PASSWORD } from './helpers.js';

const password = PASSWORD;
async function used(t) {
  const dir = mkdtempSync(join(tmpdir(), 'reset-')), copyFile = join(dir, 'copy.backup'), a = await start(t, { copyFile });
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const { store, post } = a, fresh = JSON.stringify([store.designs(), store.settings()]);
  await post('/api/rates/publish', { values: Object.fromEntries(store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, Object.fromEntries(b.columns.map((c, i) => [c.key, `2.${i + 1}`]))]))])) });
  await post('/api/design/publish', { id: 1, design: { ...store.design(1), name: 'Mine' } });
  await post('/api/designs/save', { design: { ...store.design(1), name: 'Second' } });
  store.addTv('tv-1', 'hash', { name: 'Counter', room: '', location: '' });
  store.tx(() => { store.saveBrand({ name: 'Example Exchange', colour: '#ffffff', ownIcon: 0 }); store.nextApp(); });
  return { ...a, copyFile, fresh, restore: (body, headers) => fetch(a.base + '/api/backup/restore', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Cookie: a.cookie(), ...headers }, body }) };
}

test('restore, reset and undo need the password, and wrong tries are counted and logged', async t => {
  const { post, restore, store, get } = await used(t), file = Buffer.from(await (await get('/api/backup')).arrayBuffer());
  assert.equal((await restore(file)).status, 403);
  assert.equal((await restore(file, { 'X-Password': 'wrong' })).status, 403);
  assert.equal((await restore(file, { 'X-Password': '%E0%A4%A' })).status, 403, 'broken text');
  assert.equal((await post('/api/backup/reset', { password: 'wrong' })).status, 403);
  assert.equal(store.designs().length, 2, 'nothing happened');
  assert.equal(store.audit({ limit: 1 })[0].action, 'login.failed');
  assert.equal((await post('/api/backup/undo', {})).status, 403);
  assert.equal((await post('/api/backup/reset', { password })).status, 429, 'locked after five wrong tries');
  assert.equal((await get('/api/state')).status, 200, 'still logged in');
});

test('a reset brings back the original, but keeps log, TVs, password and the rates on the TV', async t => {
  const { post, store, fresh, get } = await used(t), rates = store.latest('rates').id, key = store.signing().cert, entries = store.verify().count;
  assert.equal((await post('/api/backup/reset', { password })).status, 200);
  assert.equal(JSON.stringify([store.designs(), store.settings()]), fresh);
  assert.deepEqual([store.brand().name, store.brand().revision], [undefined, 2]);
  assert.equal(store.latest('design').payload.design.name, store.design(1).name);
  assert.equal(store.latest('rates').id, rates);
  assert.ok(store.boards().every(b => b.rows.every(r => Object.values(r.values).every(v => v === ''))), 'no example rate can be published by mistake');
  assert.deepEqual([store.tvs().length, store.signing().cert, store.verify().ok, store.verify().count], [1, key, true, entries + 1]);
  assert.equal(store.audit({ limit: 1 })[0].action, 'backup.reset');
  assert.equal((await get('/api/state')).status, 200);
});

test('a reset or a restore can be undone', async t => {
  const { post, restore, store, get, copyFile } = await used(t), undo = async () => (await (await get('/api/state')).json()).undo;
  assert.equal(await undo(), null); assert.equal((await post('/api/backup/undo', { password })).status, 404);
  const now = () => JSON.stringify([store.designs(), store.settings(), store.boards(), store.brand().name]), before = now();
  await post('/api/backup/reset', { password });
  assert.ok(existsSync(copyFile)); assert.ok(await undo());
  assert.equal((await post('/api/backup/undo', { password })).status, 200);
  assert.equal(now(), before);
  // Undone twice is as after the reset, also for the brand.
  assert.equal((await post('/api/backup/undo', { password })).status, 200);
  assert.equal(store.brand().name, undefined); assert.equal(store.designs().length, 1);
  const bad = await restore(Buffer.from('hello'), { 'X-Password': encodeURIComponent(password) });
  assert.equal(bad.status, 422);
  assert.equal((await post('/api/backup/undo', { password })).status, 200);
  assert.equal(now(), before, 'a refused file does not replace the copy');
});
