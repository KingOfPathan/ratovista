import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { start } from './helpers.js';

test('rates reach the TV only through Publish', async t => {
  const { store, base, get, post } = await start(t);
  const values = () => Object.fromEntries(store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, { ...r.values }]))]));

  const tv = (await get('/api/live')).body.getReader();
  const next = async () => { for (;;) { const s = new TextDecoder().decode((await tv.read()).value); if (s.startsWith('data:')) return JSON.parse(s.slice(5)); } };
  assert.equal((await next()).rates, null);

  const v = values();
  v.fc.USD.buy = '1.12';
  await post('/api/rates/draft', { values: v });
  assert.equal(store.latest('rates'), undefined, 'a draft is not published');

  assert.equal((await post('/api/rates/publish', { values: v })).status, 200);
  const first = await next();
  assert.equal(first.rates.boards[0].rows[0].values.buy, '1.1200');

  v.fc.USD.buy = 'abc';
  assert.equal((await post('/api/rates/publish', { values: v })).status, 422);
  v.fc.USD.buy = '11.2';
  const warned = await post('/api/rates/publish', { values: v });
  assert.equal(warned.status, 409);
  const { confirm } = await warned.json();
  assert.equal(store.latest('rates').id, first.rates.id, 'nothing published before confirming');
  v.fc.EUR.buy = '99';
  assert.equal((await post('/api/rates/publish', { values: v, confirmed: confirm })).status, 409, 'a new warning needs a new yes');
  v.fc.EUR.buy = '1.11';
  assert.equal((await post('/api/rates/publish', { values: v, confirmed: confirm })).status, 200);
  assert.equal((await next()).rates.boards[0].rows[0].values.buy, '11.2000');

  assert.equal((await post('/api/rates/publish', { values: v }, 'text/plain')).status, 415);
  assert.equal((await fetch(base + '/shared/..%2fdata/app.db')).status, 404);
  assert.equal((await fetch(base + '/server/db.js')).status, 404);
  const status = await new Promise(r => http.get(base + '/api/state', { headers: { Host: 'evil.example' } }, x => { x.resume(); r(x.statusCode); }));
  assert.equal(status, 403);
});

test('the list of currencies can change without moving a rate to another currency', async t => {
  const { store, post } = await start(t);
  const fc = () => store.boards()[0].rows;
  const sent = fc().map(({ id, code, flag, names }) => ({ id, code, flag, names }));
  const [usd, eur, ...rest] = sent;
  const added = { code: 'aed', flag: 'ae', names: { en: 'UAE Dirham', ar: 'درهم إماراتي' } };
  assert.equal((await post('/api/rows', { board: 'fc', rows: [eur, { ...usd, code: 'BHD', flag: '' }, added, ...rest.slice(1)] })).status, 200);
  assert.deepEqual(fc().slice(0, 3).map(r => [r.code, r.values.buy]), [['EUR', '1.1100'], ['BHD', ''], ['AED', '']]);
  assert.equal(store.latest('rates'), undefined, 'nothing was published');
  const bad = await post('/api/rows', { board: 'fc', rows: [{ ...usd, code: 'ZZ' }] });
  assert.equal(bad.status, 422);
  assert.equal((await bad.json()).errors[0].key, 'code');
  assert.equal((await post('/api/rows', { board: 'nope', rows: [] })).status, 404);
});

test('older rates are filled in for checking, with the current list of currencies', async t => {
  const { store, post } = await start(t);
  const values = () => Object.fromEntries(store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, { ...r.values }]))]));
  const { id } = await (await post('/api/rates/publish', { values: values() })).json();
  const rows = store.boards()[0].rows;
  rows[1].names.en = 'New name';
  await post('/api/rows', { board: 'fc', rows: [rows[1], { code: 'AED', flag: 'ae', names: { en: 'UAE Dirham', ar: 'درهم' } }] });
  const v = values(); v.fc.EUR.buy = '1.12';
  await post('/api/rates/draft', { values: v });
  const r = await post('/api/rates/load', { id });
  assert.deepEqual(await r.json(), { missing: ['UAE Dirham'] });
  const now = store.boards()[0].rows;
  assert.deepEqual(now.map(x => [x.names.en, x.values.buy]), [['New name', '1.1100'], ['UAE Dirham', '']]);
  assert.equal(store.latest('rates').id, id, 'loading does not publish');
  assert.equal((await post('/api/rates/load', { id: store.latest('design').id })).status, 404);
});

test('a draft that misses some rates does not wipe them, and cannot be published', async t => {
  const { store, post } = await start(t);
  await post('/api/rates/draft', { values: { fc: { USD: { buy: '1.12' } } } });
  const [usd, eur] = store.boards()[0].rows;
  assert.deepEqual([usd.values.buy, usd.values.sell, eur.values.buy], ['1.12', '1.1500', '1.1100']);
  assert.equal((await post('/api/rates/publish', { values: {} })).status, 422);
});

test('when publishing fails, nothing is half saved', async t => {
  const { store, post } = await start(t);
  const boards = store.boards(), settings = store.settings(), quiet = t.mock.method(console, 'error', () => {});
  t.mock.method(store, 'publish', () => { throw new Error('disk full'); });
  const values = Object.fromEntries(boards.map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, { ...r.values, buy: '1.13' }]))]));
  assert.equal((await post('/api/rates/publish', { values })).status, 500);
  assert.equal((await post('/api/settings/publish', { settings: { ...settings, changeLimit: 7 } })).status, 500);
  assert.deepEqual(store.boards(), boards);
  assert.deepEqual(store.settings(), settings);
  assert.equal(quiet.mock.callCount(), 2);
});

test('headings can be changed together with the names', async t => {
  const { store, post } = await start(t);
  const { rows } = store.boards()[0], title = { fr: 'Devises' }, labels = { buy: { fr: 'Achat' }, sell: { fr: 'Vente' } };
  assert.equal((await post('/api/rows', { board: 'fc', rows, headings: { title, labels } })).status, 200);
  const b = store.boards()[0];
  assert.deepEqual([b.title, b.columns.map(c => [c.key, c.role, c.label])], [title, [['buy', 'buy', labels.buy], ['sell', 'sell', labels.sell]]]);
  assert.deepEqual(b.rows, rows);
  for (const headings of [{ title: {}, labels }, { title, labels: { buy: labels.buy } }, 5]) {
    assert.equal((await post('/api/rows', { board: 'fc', rows, headings })).status, 422);
  }
});
