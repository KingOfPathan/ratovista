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

// A shop without remittance leaves that list empty (F-28).
const typed = (store, change = () => {}) => {
  const v = Object.fromEntries(store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, { ...r.values }]))]));
  change(v); return v;
};
const clear = list => { for (const row of Object.values(list)) for (const k of Object.keys(row)) row[k] = ''; };
const onTv = store => store.latest('rates').payload.boards.map(b => b.rows.length);

test('a list without any rate does not stop publishing, stays off the TV and keeps its rows', async t => {
  const { store, post } = await start(t);
  const r = await post('/api/rates/publish', { values: typed(store, v => clear(v.remit)) });
  assert.equal(r.status, 200);
  assert.deepEqual(onTv(store), [20, 0]);
  assert.deepEqual(store.boards().map(b => b.rows.length), [20, 3]);
  assert.equal(changes(store.boards(), store.latest('rates').payload.boards), 0, 'the page says the TV has these rates');
});

test('a list with some rates still needs all of them', async t => {
  const { store, post } = await start(t);
  const r = await post('/api/rates/publish', { values: typed(store, v => { v.remit.INR.rate = ' '; }) });
  assert.equal(r.status, 422);
  assert.deepEqual((await r.json()).errors.map(e => e.message), ['India has no rate yet.']);
});

test('without any rate at all nothing is published', async t => {
  const { store, post } = await start(t);
  const r = await post('/api/rates/publish', { values: typed(store, v => { clear(v.fc); clear(v.remit); }) });
  assert.equal(r.status, 422);
  assert.match((await r.json()).errors[0].message, /at least one list/);
  assert.equal(store.latest('rates'), undefined);
});

test('a list that was not sent is a fault, not an empty list', async t => {
  const { store, post } = await start(t);
  assert.equal((await post('/api/rates/publish', { values: typed(store, v => { delete v.remit; }) })).status, 422);
  assert.equal(store.boards()[1].rows[0].values.rate, '20.0000');
});

test('taking a list off the TV by emptying it must be confirmed', async t => {
  const { store, post } = await start(t);
  await post('/api/rates/publish', { values: typed(store) });
  const values = typed(store, v => clear(v.remit)), r = await post('/api/rates/publish', { values }), { warnings, confirm } = await r.json();
  assert.equal(r.status, 409);
  assert.match(warnings[0].message, /Remittance.*not show/);
  assert.equal((await post('/api/rates/publish', { values, confirmed: confirm })).status, 200);
  assert.deepEqual(onTv(store), [20, 0]);
});

test('no way of publishing leaves a TV without any list', async t => {
  const { store, post } = await start(t);
  const { id, design } = store.designs()[0], only = board => ({ ...design, screens: design.screens.filter(s => s.board === board) });
  const noRemit = typed(store, v => clear(v.remit));
  await post('/api/rates/publish', { values: typed(store) });
  assert.equal((await post('/api/design/publish', { id, design: only('remit') })).status, 200);
  const r = await post('/api/rates/publish', { values: noRemit });
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, new RegExp(design.name));
  assert.deepEqual(onTv(store), [20, 3]);
  // The other way round: the rates are out, then a design or a schedule comes that shows only the empty list.
  const other = await start(t), s = other.store, d = s.designs()[0].id;
  await other.post('/api/rates/publish', { values: noRemit });
  const before = s.latest('design').id;
  assert.equal((await other.post('/api/design/publish', { id: d, design: only('remit') })).status, 422);
  const night = s.addDesign({ ...only('remit'), name: 'Night look' });
  assert.equal((await other.post('/api/schedule/publish', { schedule: { nightFrom: '19:00', nightTo: '07:00', everyday: { day: d, night }, dates: [] } })).status, 422);
  assert.equal(s.latest('design').id, before);
  assert.equal((await other.post('/api/design/publish', { id: d, design: only('fc') })).status, 200);
});

test('filling in older rates also brings back that a list was empty then', async t => {
  const { store, post } = await start(t);
  const { id } = await (await post('/api/rates/publish', { values: typed(store, v => clear(v.remit)) })).json();
  const full = typed(store); for (const r of Object.values(full.remit)) r.rate = '3.0000';
  await post('/api/rates/publish', { values: full });
  assert.deepEqual(await (await post('/api/rates/load', { id })).json(), { missing: [] });
  assert.ok(store.boards()[1].rows.every(r => r.values.rate === ''));
});

test('a rate after many spaces is a rate, not an empty field', async t => {
  const { store, post } = await start(t);
  const values = typed(store, v => { clear(v.remit); v.remit.INR.rate = ' '.repeat(30) + '20'; });
  assert.equal((await post('/api/rates/publish', { values })).status, 422);
  await post('/api/rates/draft', { values });
  assert.equal(store.boards()[1].rows[0].values.rate, '20');
});

test('a shop can change from one list to the other by the way the message names', async t => {
  const { store, post } = await start(t);
  const { id, design } = store.designs()[0], only = board => ({ ...design, screens: design.screens.filter(s => s.board === board) });
  const fc = typed(store, v => clear(v.remit)), remit = typed(store, v => clear(v.fc));
  await post('/api/rates/publish', { values: fc });
  await post('/api/design/publish', { id, design: only('fc') });
  const r = await post('/api/rates/publish', { values: remit });
  assert.equal(r.status, 422);
  assert.match((await r.json()).error, /show both lists/);
  assert.equal((await post('/api/design/publish', { id, design })).status, 200);
  const { confirm } = await (await post('/api/rates/publish', { values: remit })).json();
  assert.equal((await post('/api/rates/publish', { values: remit, confirmed: confirm })).status, 200);
  assert.equal((await post('/api/design/publish', { id, design: only('remit') })).status, 200);
});

test('a value too long to be a rate is refused, not cut to something that looks like one', async t => {
  const { store, post } = await start(t);
  const values = typed(store, v => { v.fc.USD.buy = '20' + ' '.repeat(28) + '9'; });
  assert.equal((await post('/api/rates/publish', { values })).status, 422);
  await post('/api/rates/draft', { values });
  assert.equal((await post('/api/rates/publish', { values: typed(store) })).status, 422, 'also from the draft');
});
