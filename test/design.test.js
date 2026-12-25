import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';
import { PALETTES, contrast, textScale } from '../shared/design.js';

const theme = { background: '#101820', text: '#ffffff', accent: '#ffc400', onAccent: '#101820', band: '#1c2733' };
const design = { theme, flagShape: 'circle', transition: 'none', screens: [{ board: 'remit', rowsPerPage: 5, seconds: 8 }, { board: 'fc', rowsPerPage: 12, seconds: 6 }] };

test('publishing a design changes the look and the order, and nothing else', async t => {
  const { post, store } = await start(t);
  const rates = store.latest('rates'), before = store.latest('design').payload;
  assert.equal((await post('/api/design/publish', { design: { ...design, width: 1, extra: 1 } })).status, 200);
  const now = store.latest('design').payload;
  assert.deepEqual(now.design, { ...before.design, ...design });
  assert.deepEqual(now.settings, before.settings);
  assert.deepEqual(store.design(), now.design);
  assert.deepEqual(store.latest('rates'), rates);
});

test('settings published later keep the chosen design', async t => {
  const { post, store } = await start(t);
  await post('/api/design/publish', { design });
  assert.equal((await post('/api/settings/publish', { settings: store.settings() })).status, 200);
  assert.deepEqual(store.latest('design').payload.design.theme, theme);
});

test('a wrong design is refused and the TV keeps the old one', async t => {
  const { post, store } = await start(t);
  const id = store.latest('design').id, [a, b] = design.screens;
  for (const [change, key] of [[{ theme: { ...theme, text: 'red;x:y' } }, 'theme'], [{ theme: { ...theme, band: undefined } }, 'theme'], [{ theme: null }, 'theme'],
    [{ flagShape: 'star' }, 'flagShape'], [{ transition: 'spin' }, 'transition'], [{ screens: [] }, 'screens'], [{ screens: 'fc' }, 'screens'],
    [{ screens: [a, a] }, 'screens'], [{ screens: [{ ...a, board: 'none' }] }, 'screens'], [{ screens: [null] }, 'screens'],
    [{ screens: [{ ...a, seconds: 1 }, b] }, 'seconds'], [{ screens: [{ ...a, seconds: '5' }] }, 'seconds'], [{ screens: [{ ...a, seconds: 601 }] }, 'seconds'],
    [{ screens: [{ ...a, rowsPerPage: 2 }] }, 'rowsPerPage'], [{ screens: [{ ...a, rowsPerPage: 17 }] }, 'rowsPerPage'], [{ screens: [{ ...a, rowsPerPage: 5.5 }] }, 'rowsPerPage']]) {
    const r = await post('/api/design/publish', { design: { ...design, ...change } });
    assert.equal(r.status, 422, JSON.stringify(change));
    assert.equal((await r.json()).key, key);
  }
  assert.equal((await post('/api/design/publish', {})).status, 422);
  assert.equal(store.latest('design').id, id);
});

test('a design needs the login', async t => {
  const { post } = await start(t, { login: false });
  assert.equal((await post('/api/design/publish', { design })).status, 401);
});

test('every ready-made colour set is easy to read', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  for (const p of PALETTES) {
    const c = p.theme;
    for (const [a, b] of [[c.text, c.background], [c.text, c.band], [c.onAccent, c.accent], [c.accent, c.background], [c.accent, c.band]]) assert.ok(contrast(a, b) >= 4.5, `${p.name} ${a} ${b}`);
  }
});

test('text shrinks with more rows and grows with fewer, up to a limit', () => {
  assert.equal(textScale(10), 1);
  assert.equal(textScale(16), 0.625);
  assert.equal(textScale(3), 1.3);
});
