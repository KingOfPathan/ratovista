import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, CODE, PASSWORD } from './helpers.js';

const send = (a, path, data, headers = {}) => fetch(a.base + path, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', Cookie: a.cookie(), 'X-Password': encodeURIComponent(PASSWORD), ...headers }, body: data });
const backup = async a => { const r = await a.get('/api/backup'); assert.equal(r.status, 200); return Buffer.from(await r.arrayBuffer()); };
const fill = store => store.boards().map(b => ({ ...b, rows: b.rows.map(r => ({ ...r, values: Object.fromEntries(b.columns.map((c, i) => [c.key, `2.${i + 1}`])) })) }));
const publish = (a, boards) => a.post('/api/rates/publish', { values: Object.fromEntries(boards.map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, r.values]))])) });

test('a backup brings back designs, settings, colour sets and schedule, but never old rates on the TV', async t => {
  const a = await start(t), { store, post } = a, base = store.design(1);
  assert.equal((await publish(a, fill(store))).status, 200);
  await post('/api/design/publish', { id: 1, design: { ...base, name: 'As in the backup' } });
  const file = await backup(a), rates = store.latest('rates').id;
  await post('/api/design/publish', { id: 1, design: { ...base, name: 'Changed later' } });
  await post('/api/designs/save', { design: { ...base, name: 'Extra' } });
  const entries = store.verify().count;
  assert.equal((await send(a, '/api/backup/restore', file)).status, 200);
  assert.deepEqual(store.designs().map(d => d.design.name), ['As in the backup']);
  assert.equal(store.latest('design').payload.design.name, 'As in the backup');
  assert.equal(store.latest('rates').id, rates);
  assert.equal(store.verify().ok, true);
  assert.equal(store.verify().count, entries + 1, 'the audit log goes on, it is not replaced');
  assert.equal(store.audit({ limit: 1 })[0].action, 'backup.restore');
});

test('a new server takes over everything with the first-start code', async t => {
  const a = await start(t); await publish(a, fill(a.store));
  const file = await backup(a), sessions = a.cookie(), b = await start(t, { login: false });
  assert.equal((await send(b, '/api/setup/restore', file, { 'X-Setup-Code': 'WRONG' })).status, 401);
  assert.equal((await send(b, '/api/setup/restore', file, { 'X-Setup-Code': CODE })).status, 200);
  assert.equal(b.store.latest('rates').payload.boards[0].rows[0].values[a.store.boards()[0].columns[0].key], '2.1000');
  assert.equal(b.store.verify().ok, true);
  assert.equal(b.store.verify().count, a.store.verify().count + 1);
  b.setCookie(sessions); assert.equal((await b.get('/api/state')).status, 401, 'open logins do not travel');
  assert.equal((await b.post('/api/login', { password: PASSWORD })).status, 200);
  assert.equal((await send(b, '/api/setup/restore', file, { 'X-Setup-Code': CODE })).status, 409, 'only before a password is set');
});

test('a wrong or changed file is refused and nothing changes', async t => {
  const a = await start(t), before = JSON.stringify([a.store.designs(), a.store.verify().count]), file = await backup(a);
  const count = a.store.verify().count, forged = Buffer.from(file), at = forged.lastIndexOf('admin');
  forged.write('other', at);
  for (const bad of [Buffer.from('hello'), Buffer.alloc(0), Buffer.concat([file.subarray(0, 100), Buffer.alloc(9000, 1)]), forged]) assert.equal((await send(a, '/api/backup/restore', bad)).status, 422);
  assert.equal(a.store.verify().count, count);
  assert.equal(JSON.parse(before)[0].length, a.store.designs().length);
  assert.equal((await a.post('/api/backup/restore', {})).status, 415);
  const out = await start(t, { login: false });
  assert.equal((await out.get('/api/backup')).status, 401); assert.equal((await send(out, '/api/backup/restore', file)).status, 401);
});

test('a backup whose look shows only a list without rates is refused, so the TV never goes empty', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'undo-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const a = await start(t, { copyFile: join(dir, 'copy.db') }), { store, post } = a, base = store.design(1), only = { ...base, name: 'Only remittance', screens: base.screens.filter(s => s.board === 'remit') };
  await publish(a, fill(store));
  await post('/api/design/publish', { id: 1, design: only });
  const file = await backup(a);
  await post('/api/design/publish', { id: 1, design: base });
  const boards = fill(store); for (const r of boards[1].rows) r.values = { rate: '' };
  const { confirm } = await (await publish(a, boards)).json();
  await post('/api/rates/publish', { confirmed: confirm, values: Object.fromEntries(boards.map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, r.values]))])) });
  const r = await send(a, '/api/backup/restore', file);
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /Only remittance/);
  assert.equal(store.design(1).name, base.name);
  assert.deepEqual(store.latest('rates').payload.boards.map(b => b.rows.length), [20, 0]);
  assert.equal((await (await a.get('/api/state')).json()).undo, null, 'a refused restore leaves the copy for Undo as it was');
});
