import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';

const png = (w, h) => {
  const b = Buffer.alloc(40);
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b);
  b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b.toString('base64');
};
const texts = { languages: ['en', 'ar'], directions: ['auto', 'rtl'], updated: { en: 'Updated' }, company: { en: 'Example Co', ar: 'مثال' }, welcome: { en: '', ar: '' }, notice: { en: 'N', ar: 'ن' }, timeZone: 'Asia/Dubai', changeLimit: 5, logo: null };

test('publishing settings changes the look and leaves the published rates alone', async t => {
  const { post, get, store } = await start(t);
  const before = store.latest('rates');
  assert.equal((await post('/api/settings/publish', { settings: { ...texts, extra: 'x' } })).status, 200);
  const s = store.latest('design').payload.settings;
  assert.deepEqual(s, texts);
  assert.deepEqual((await (await get('/api/state')).json()).settings, texts);
  assert.deepEqual(store.latest('rates'), before);
});

test('wrong settings are refused with the field that is wrong', async t => {
  const { post, store } = await start(t);
  const id = store.latest('design').id;
  for (const [change, key] of [[{ timeZone: 'Mars/One' }, 'timeZone'], [{ changeLimit: 0 }, 'changeLimit'], [{ changeLimit: '5' }, 'changeLimit'],
    [{ company: { en: '', ar: '' } }, 'company'], [{ notice: { en: 'x'.repeat(201), ar: '' } }, 'notice'], [{ notice: null }, 'notice'], [{ logo: 'missing' }, 'logo'],
    [{ languages: ['en', 'en'] }, 'languages'], [{ languages: ['en', 'xx'] }, 'languages'], [{ languages: ['en'] }, 'languages'], [{ languages: 'en' }, 'languages'],
    [{ directions: ['up', 'rtl'] }, 'directions'], [{ directions: ['ltr'] }, 'directions']]) {
    const r = await post('/api/settings/publish', { settings: { ...texts, ...change } });
    assert.equal(r.status, 422, key);
    assert.equal((await r.json()).key, key);
  }
  assert.equal(store.latest('design').id, id);
});

test('a logo is stored by content, and the TV can open it', async t => {
  const { post, get, base } = await start(t);
  for (const bad of ['', 'nonsense', Buffer.from('<svg xmlns="x"/>').toString('base64'), png(4000, 10), png(0, 10)]) {
    assert.equal((await post('/api/logo', { data: bad })).status, 422);
  }
  const { id } = await (await post('/api/logo', { data: png(300, 100) })).json();
  const r = await get(`/media/${id}`);
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await r.arrayBuffer()).toString('base64'), png(300, 100));
  assert.equal((await post('/api/settings/publish', { settings: { ...texts, logo: id } })).status, 200);
  assert.equal((await get('/media/nothing')).status, 404);
  assert.equal((await fetch(`${base}/media/${id}`)).status, 401);
});

test('any two languages can be used, and texts of other languages are kept', async t => {
  const { post, store } = await start(t);
  const s = { ...texts, languages: ['ur', 'fr'], company: { ...texts.company, fr: 'Exemple' } };
  assert.equal((await post('/api/settings/publish', { settings: s })).status, 200);
  assert.deepEqual(store.latest('design').payload.settings, s);
});

test('settings saved before languages could be chosen still work', async t => {
  const { get, store } = await start(t);
  const { languages, directions, updated, ...old } = store.settings();
  store.publish('design', { design: store.design(), settings: old }, 'test');
  assert.deepEqual((await (await get('/api/state')).json()).live.design.settings.languages, ['en', 'ar']);
  assert.deepEqual(store.settings().directions, ['auto', 'auto']);
});
