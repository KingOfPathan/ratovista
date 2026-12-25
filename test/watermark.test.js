import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';
import { OCCASIONS } from '../shared/occasions.js';
import { WATERMARK, watermarkHard, PALETTES } from '../shared/design.js';

const png = () => { const b = Buffer.alloc(40); b.write('89504e470d0a1a0a0000000d49484452', 'hex'); b.writeUInt32BE(300, 16); b.writeUInt32BE(100, 20); return b.toString('base64'); };
const mark = { ...WATERMARK, on: ['fc', 'greeting'] };

test('a watermark is saved and published with its design, own picture or logo', async t => {
  const { post, store } = await start(t);
  const { id } = await (await post('/api/logo', { data: png() })).json();
  for (const picture of [null, id]) {
    const sent = { ...mark, picture, size: 120, angle: -30, x: 10, repeat: true, colour: 'white' };
    assert.equal((await post('/api/design/publish', { design: { ...store.design(), watermark: { ...sent, extra: 1 } } })).status, 200);
    assert.deepEqual(store.latest('design').payload.design.watermark, sent);
  }
  assert.equal((await post('/api/design/publish', { design: { ...store.design(), watermark: null } })).status, 200);
  assert.equal(store.design().watermark, null);
});

test('a wrong watermark is refused', async t => {
  const { post, store } = await start(t);
  for (const change of [{ picture: 'missing' }, { picture: 5 }, { strength: 0 }, { strength: 61 }, { strength: '10' }, { size: 14 }, { size: 201 }, { angle: 91 }, { x: -1 }, { y: 101 },
    { rows: 101 }, { colour: 'red;' }, { repeat: 'yes' }, { on: [] }, { on: ['none'] }, { on: 'fc' }, { on: ['fc', 'fc'] }]) {
    const r = await post('/api/designs/save', { id: 1, design: { ...store.design(), watermark: { ...mark, ...change } } });
    assert.equal(r.status, 422, JSON.stringify(change));
    assert.equal((await r.json()).key, 'watermark');
  }
  assert.equal((await post('/api/designs/save', { id: 1, design: { ...store.design(), watermark: 'x' } })).status, 422);
});

test('a strong watermark is reported as hard to read, the starting one is not', () => {
  for (const p of [...PALETTES, ...Object.values(OCCASIONS)]) {
    assert.equal(watermarkHard(p.theme, WATERMARK.strength), false, p.name);
    assert.equal(watermarkHard(p.theme, 60), true, p.name);
  }
});
