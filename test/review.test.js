// Faults the second review before 0.4.0 found. Each could put a wrong rate on the TV or lose what was typed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../server/db.js';
import { changes } from '../shared/checks.js';
import { example } from '../server/example.js';
import { CODE, PASSWORD, start } from './helpers.js';

test('a new installation starts with empty rates, so no example can be published by mistake', () => {
  const store = openStore(':memory:');
  assert.ok(store.boards().every(b => b.rows.length && b.rows.every(r => Object.values(r.values).every(v => v === ''))));
  store.close();
});

test('after a password reset, the first-start code cannot replace the data that is there', async t => {
  const { store, base, get, post } = await start(t);
  const file = Buffer.from(await (await get('/api/backup')).arrayBuffer()), before = store.audit().length;
  store.resetLogin();
  const send = () => fetch(`${base}/api/setup/restore`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Setup-Code': CODE }, body: file });
  const r = await send();
  assert.equal(r.status, 409);
  assert.match((await r.json()).error, /Set a password/);
  assert.equal(store.audit().length, before + 1, 'only the reset itself was added to the log');
  assert.equal((await post('/api/setup', { code: CODE, password: PASSWORD })).status, 200);
});

test('the page says when the TV has another list, not only when it has other rates', () => {
  const old = structuredClone(example.boards), now = () => structuredClone(old);
  assert.equal(changes(now(), old), 0);
  let x = now(); x[0].rows[0].values.buy = '9.0000'; assert.equal(changes(x, old), 1);
  x = now(); x[0].rows.pop(); assert.equal(changes(x, old), 1, 'a row is gone');
  x = now(); x[0].rows.reverse(); assert.ok(changes(x, old) > 0, 'another order');
  x = now(); x[0].rows[1].names.ar = 'x'; assert.equal(changes(x, old), 1, 'another name');
  x = now(); x[0].rows[1].flag = 'fr'; assert.equal(changes(x, old), 1, 'another flag');
  x = now(); x[1].title.en = 'Transfers'; assert.equal(changes(x, old), 1, 'another heading');
  assert.equal(changes(now(), undefined), 23, 'nothing published yet');
});

test('looking back uses the time zone of that time, not the one of today', async t => {
  const { store, get } = await start(t);
  const { design } = store.latest('design').payload, id = store.designs()[0].id, night = store.addDesign({ ...design, name: 'Night look' });
  const settings = { ...store.settings(), timeZone: 'Asia/Dubai' };
  store.publish('design', { design, designs: { [id]: design, [night]: { ...design, name: 'Night look' } }, settings,
    schedule: { nightFrom: '19:00', nightTo: '07:00', everyday: { day: id, night }, dates: [] } }, 'admin', { action: 'design.publish', text: '' }, '2027-01-05T00:00:00.000Z');
  store.saveSettings({ ...settings, timeZone: 'UTC' });
  assert.equal((await (await get('/api/audit/at?date=2027-01-05&time=16:00')).json()).design.name, 'Night look', '16:00 in London was 20:00 in Dubai');
});
