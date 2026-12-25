import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';
import { contrast } from '../shared/design.js';
import { OCCASIONS, art } from '../shared/occasions.js';
import { listPages } from '../shared/render.js';

const dress = (design, key) => ({ ...design, name: OCCASIONS[key].name, occasion: key, theme: OCCASIONS[key].theme, greeting: OCCASIONS[key].greeting });
const setup = async t => {
  const a = await start(t), json = async r => (await r).json();
  const state = () => json(a.get('/api/state'));
  const save = body => a.post('/api/designs/save', body);
  return { ...a, state, save, add: async key => (await json(save({ design: dress(a.store.design(), key) }))).id };
};

test('a saved design does not reach the TV until it is published', async t => {
  const { store, state, add, post } = await setup(t);
  const before = store.latest('design'), id = await add('national');
  assert.deepEqual(store.latest('design'), before);
  let s = await state();
  assert.deepEqual(s.designs.map(d => d.design.occasion), ['none', 'national']);
  assert.notEqual(s.onTv, id);
  assert.equal((await post('/api/design/publish', { id, design: store.design(id) })).status, 200);
  s = await state();
  assert.equal(s.onTv, id);
  assert.equal(s.live.design.design.occasion, 'national');
  assert.equal(s.designs[0].design.occasion, 'none', 'the everyday design is untouched');
});

test('settings published later keep the design on the TV, not a draft', async t => {
  const { store, state, add, save, post } = await setup(t);
  const id = await add('fitr');
  await post('/api/design/publish', { id, design: store.design(id) });
  await save({ id, design: { ...store.design(id), flagShape: 'square' } });
  await post('/api/settings/publish', { settings: store.settings() });
  const s = await state();
  assert.equal(s.onTv, id);
  assert.equal(s.live.design.design.occasion, 'fitr');
  assert.equal(s.live.design.design.flagShape, 'rounded');
});

test('the design on the TV cannot be deleted, others can', async t => {
  const { store, state, add, post } = await setup(t);
  const id = await add('adha'), { onTv } = await state();
  assert.equal((await post('/api/designs/remove', { id: onTv })).status, 409);
  assert.equal((await post('/api/designs/remove', { id })).status, 200);
  assert.equal((await post('/api/designs/remove', { id })).status, 404);
  assert.equal((await post('/api/designs/remove', { id: 'x' })).status, 404);
  assert.equal(store.designs().length, 1);
});

test('wrong names, occasions, greetings and ids are refused', async t => {
  const { store, save, post } = await setup(t);
  const design = store.design();
  for (const [change, key] of [[{ name: ' ' }, 'name'], [{ name: 'x'.repeat(41) }, 'name'], [{ occasion: 'toString' }, 'occasion'],
    [{ greeting: 'hi' }, 'greeting'], [{ greeting: { en: 'x'.repeat(61) } }, 'greeting'], [{ greetingSeconds: 1 }, 'greetingSeconds'], [{ greetingSeconds: '8' }, 'greetingSeconds']]) {
    const r = await save({ design: { ...design, ...change } });
    assert.equal(r.status, 422, JSON.stringify(change));
    assert.equal((await r.json()).key, key);
  }
  assert.equal((await save({ id: 99, design })).status, 404);
  assert.equal((await post('/api/design/publish', { id: 99, design })).status, 404);
  assert.equal(store.designs().length, 1);
});

test('saved designs need the login', async t => {
  const { post } = await start(t, { login: false });
  for (const p of ['/api/designs/save', '/api/designs/remove']) assert.equal((await post(p, {})).status, 401);
});

test('a design from before occasions still publishes and draws', async t => {
  const { store, post, state } = await setup(t);
  const { name, occasion, greeting, greetingSeconds, ...old } = store.design();
  store.saveDesign(1, { ...old, name: 'Mirrored table' });
  store.publish('design', { design: { ...old, name: 'Mirrored table' }, settings: store.settings() }, 'test');
  assert.equal((await state()).onTv, 1);
  assert.equal((await post('/api/design/publish', { design: old })).status, 200);
  assert.equal(store.design().occasion, 'none');
  assert.equal(store.design().name, 'Mirrored table');
});

test('the greeting screen comes once per round, only with an occasion and a time', async t => {
  const { store } = await setup(t);
  const live = change => ({ rates: { boards: store.boards() }, design: { design: { ...store.design(), ...change } } });
  const greetings = c => listPages(live(c)).filter(p => p.greeting);
  assert.equal(greetings({ occasion: 'none', greetingSeconds: 8 }).length, 0);
  assert.equal(greetings({ occasion: 'fitr', greetingSeconds: 0 }).length, 0);
  assert.deepEqual(greetings({ occasion: 'fitr', greetingSeconds: 8 }).map(p => p.seconds), [8]);
  assert.equal(listPages({ ...live({ occasion: 'fitr', greetingSeconds: 8 }), rates: null }).length, 0, 'never a greeting instead of missing rates');
});

test('every occasion is easy to read, greets in English and Arabic, and has artwork', () => {
  assert.deepEqual(Object.keys(OCCASIONS), ['ramadan', 'fitr', 'adha', 'newyear', 'hijri', 'national']);
  for (const [key, o] of Object.entries(OCCASIONS)) {
    const c = o.theme;
    for (const [a, b] of [[c.text, c.background], [c.text, c.band], [c.onAccent, c.accent], [c.accent, c.background], [c.accent, c.band]]) assert.ok(contrast(a, b) >= 4.5, `${key} ${a} ${b}`);
    assert.ok(o.greeting.en && o.greeting.ar && o.when);
    for (const big of [false, true]) { assert.match(art(key, big), /^<svg /); assert.doesNotMatch(art(key, big), /NaN|undefined/); }
  }
});
