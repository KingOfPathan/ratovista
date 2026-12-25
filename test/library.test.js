import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';
import { WATERMARK, PALETTES } from '../shared/design.js';
import { listPages } from '../shared/render.js';

const png = (w, h) => { const b = Buffer.alloc(40); b.write('89504e470d0a1a0a0000000d49484452', 'hex'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b.toString('base64'); };
const jpg = (w, h) => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0, ...Array(20).fill(0)]).toString('base64');
const setup = async t => { const a = await start(t), state = async () => (await a.get('/api/state')).json(); return { ...a, state, add: async (name, data) => (await (await a.post('/api/pictures/add', { name, data })).json()).id }; };

test('pictures are kept with a name, PNG and JPEG up to TV size', async t => {
  const { post, get, add, state } = await setup(t);
  const a = await add('Summer offer', png(1920, 1080)), b = await add('Photo', jpg(1920, 1080));
  assert.deepEqual((await state()).pictures.map(p => [p.id, p.name]), [[a, 'Summer offer'], [b, 'Photo']]);
  assert.equal((await get(`/media/${b}`)).headers.get('content-type'), 'image/jpeg');
  for (const [name, data] of [['x', png(1921, 10)], ['x', jpg(4000, 10)], ['x', Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString('base64')], ['x', 'nonsense'], [' ', png(10, 10)], ['x'.repeat(41), png(10, 10)]]) {
    assert.equal((await post('/api/pictures/add', { name, data })).status, 422);
  }
});

test('posters can be slides and watermarks, and one in use cannot be deleted', async t => {
  const { post, add, store } = await setup(t);
  const id = await add('Offer', png(1920, 1080)), base = store.design();
  const design = { ...base, slides: [{ poster: id, seconds: 6 }, { poster: 'art:ramadan', seconds: 9 }], watermark: { ...WATERMARK, picture: 'art:national', colour: 'theme', words: true, on: ['fc'] } };
  assert.equal((await post('/api/design/publish', { design })).status, 200);
  assert.deepEqual(store.latest('design').payload.design.slides, design.slides);
  assert.equal((await post('/api/pictures/remove', { id })).status, 409);
  assert.equal((await post('/api/design/publish', { design: base })).status, 200);
  assert.equal((await post('/api/pictures/remove', { id })).status, 200);
  assert.equal((await post('/api/pictures/remove', { id })).status, 404);
  for (const [change, key] of [[{ slides: 'x' }, 'slides'], [{ slides: [{ poster: 'art:none', seconds: 5 }] }, 'slides'], [{ slides: [{ poster: id, seconds: 5 }] }, 'slides'], [{ slides: [{ poster: 'art:fitr', seconds: 1 }] }, 'slides'],
    [{ slides: Array(21).fill({ poster: 'art:fitr', seconds: 5 }) }, 'slides'], [{ watermark: { ...design.watermark, picture: 'art:toString' } }, 'watermark'], [{ watermark: { ...design.watermark, words: 1 } }, 'watermark']]) {
    const r = await post('/api/designs/save', { id: 1, design: { ...base, ...change } });
    assert.equal(r.status, 422, JSON.stringify(change)); assert.equal((await r.json()).key, key);
  }
});

test('slides follow the tables, and never replace missing rates', async t => {
  const { store } = await setup(t);
  const live = { rates: { boards: store.boards() }, design: { design: { ...store.design(), slides: [{ poster: 'art:fitr', seconds: 7 }] } } };
  assert.deepEqual(listPages(live).map(p => p.poster ?? p.board.id), ['fc', 'fc', 'remit', 'art:fitr']);
  assert.equal(listPages({ ...live, rates: null }).length, 0);
});

test('own colour sets can be saved, changed and deleted', async t => {
  const { post, state } = await setup(t), theme = PALETTES[0].theme;
  const { id } = await (await post('/api/palettes/save', { name: ' Our brand ', theme })).json();
  assert.deepEqual((await state()).palettes, [{ id, name: 'Our brand', theme }]);
  const next = { ...theme, text: '#000000' };
  assert.equal((await post('/api/palettes/save', { id, name: 'Brand 2', theme: next })).status, 200);
  assert.deepEqual((await state()).palettes, [{ id, name: 'Brand 2', theme: next }]);
  for (const bad of [{ name: '', theme }, { name: 'Brand 2', theme }, { name: 'green', theme }, { name: 'x'.repeat(41), theme }, { name: 'a', theme: { ...theme, text: 'red' } }, { name: 'a' }]) assert.equal((await post('/api/palettes/save', bad)).status, 422, JSON.stringify(bad));
  assert.equal((await post('/api/palettes/save', { id: 99, name: 'z', theme })).status, 404);
  assert.equal((await post('/api/palettes/remove', { id })).status, 200);
  assert.equal((await post('/api/palettes/remove', { id })).status, 404);
});

test('the new pages need the login', async t => {
  const { post } = await start(t, { login: false });
  for (const p of ['/api/schedule/publish', '/api/pictures/add', '/api/pictures/remove', '/api/palettes/save', '/api/palettes/remove']) assert.equal((await post(p, {})).status, 401, p);
});
