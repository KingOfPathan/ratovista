import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers.js';
import { assign, expected, showing, nextChange, simple } from '../shared/schedule.js';

const plan = { nightFrom: '19:00', nightTo: '07:00', everyday: { day: 1, night: 2 }, dates: [{ from: '2027-12-02', to: '2027-12-03', day: 3, night: null }] };
const at = (iso, s = plan, zone = 'Asia/Dubai') => showing(s, new Date(iso), zone);

test('day and night follow the time zone, also across midnight', () => {
  assert.equal(at('2027-01-10T14:59:00Z').id, 1); // 18:59 in Dubai
  assert.equal(at('2027-01-10T15:00:00Z').id, 2); // 19:00
  assert.equal(at('2027-01-10T21:30:00Z').id, 2); // 01:30
  assert.equal(at('2027-01-11T02:59:00Z').id, 2); // 06:59
  assert.equal(at('2027-01-11T03:00:00Z').id, 1); // 07:00
  assert.equal(at('2027-01-10T15:00:00Z', plan, 'Europe/London').id, 1);
  const noon = { ...plan, nightFrom: '12:00', nightTo: '13:00' };
  assert.deepEqual(['07:59', '08:00', '09:00'].map(t => at(`2027-01-10T${t}:00Z`, noon).id), [1, 2, 1]);
});

test('without a night design the day design stays', () => {
  assert.equal(at('2027-01-10T20:00:00Z', simple(5)).id, 5);
  assert.equal(nextChange(simple(5), new Date('2027-01-10T20:00:00Z'), 'Asia/Dubai'), null);
});

test('dates count from midnight to midnight and win over every day', () => {
  assert.equal(at('2027-12-01T19:59:00Z').id, 2); // 1 Dec 23:59
  assert.equal(at('2027-12-01T20:00:00Z').id, 3); // 2 Dec 00:00, no own night
  assert.equal(at('2027-12-03T19:59:00Z').id, 3);
  assert.equal(at('2027-12-03T20:00:00Z').id, 2);
});

test('the next change is found', () => {
  assert.deepEqual(nextChange(plan, new Date('2027-01-10T08:00:00Z'), 'Asia/Dubai'), { date: '2027-01-10', time: '19:00', id: 2 });
  assert.deepEqual(nextChange(plan, new Date('2027-12-02T08:00:00Z'), 'Asia/Dubai'), { date: '2027-12-04', time: '00:00', id: 2 });
});

const setup = async t => {
  const a = await start(t), add = async name => (await (await a.post('/api/designs/save', { design: { ...a.store.design(), name } })).json()).id;
  const state = async () => (await a.get('/api/state')).json();
  return { ...a, add, state, send: schedule => a.post('/api/schedule/publish', { schedule }) };
};

test('a schedule reaches the TV with a copy of every design in it', async t => {
  const { add, state, send, store, post } = await setup(t);
  const night = await add('Night'), feast = await add('Feast');
  const schedule = { nightFrom: '20:30', nightTo: '06:00', everyday: { day: 1, night }, dates: [{ from: '2027-12-02', to: '2027-12-03', day: feast, night }] };
  assert.equal((await send(schedule)).status, 200);
  let live = (await state()).live.design;
  assert.deepEqual(live.schedule, schedule);
  assert.deepEqual(Object.values(live.designs).map(d => d.name), ['Mirrored table', 'Night', 'Feast']);
  // A draft in the schedule stays a draft until it is published, also when the schedule or the settings are published.
  await post('/api/designs/save', { id: night, design: { ...store.design(night), flagShape: 'square' } });
  await send(schedule); await post('/api/settings/publish', { settings: store.settings() });
  live = (await state()).live.design;
  assert.deepEqual(live.schedule, schedule);
  assert.equal(live.designs[night].flagShape, 'rounded');
  // Publishing it changes its copy, and the schedule stays.
  await post('/api/design/publish', { id: night, design: store.design(night) });
  live = (await state()).live.design;
  assert.equal(live.designs[night].flagShape, 'square');
  assert.deepEqual(live.schedule, schedule);
  assert.equal((await post('/api/designs/remove', { id: night })).status, 409);
});

test('publishing a design outside the schedule makes it the everyday one', async t => {
  const { add, state, send, store, post } = await setup(t);
  const night = await add('Night'), other = await add('Other');
  await send({ ...simple(1), everyday: { day: 1, night } });
  await post('/api/design/publish', { id: other, design: store.design(other) });
  const live = (await state()).live.design;
  assert.deepEqual(live.schedule.everyday, { day: other, night });
  assert.deepEqual(Object.keys(live.designs).map(Number), [night, other]);
  assert.equal((await post('/api/designs/remove', { id: 1 })).status, 200);
});

test('a wrong schedule is refused', async t => {
  const { send, store } = await setup(t), good = simple(1), d = { from: '2027-01-01', to: '2027-01-02', day: 1, night: null }, id = store.latest('design').id;
  for (const change of [{ nightFrom: '24:00' }, { nightFrom: '7:00' }, { nightTo: good.nightFrom }, { everyday: { day: 9, night: null } }, { everyday: { day: 1, night: 9 } }, { everyday: null },
    { dates: 'x' }, { dates: [{ ...d, from: '2027-02-30' }] }, { dates: [{ ...d, to: '2026-12-31' }] }, { dates: [{ ...d, day: null }] }, { dates: [d, { ...d, from: '2027-01-02', to: '2027-01-05' }] }, { dates: [null] }]) {
    assert.equal((await send({ ...good, ...change })).status, 422, JSON.stringify(change));
  }
  assert.equal((await send(undefined)).status, 422);
  assert.equal(store.latest('design').id, id);
});

test('days chosen in the calendar replace what was there, and leave the days around them', () => {
  const old = [{ from: '2027-02-08', to: '2027-03-08', day: 4, night: 5 }];
  assert.deepEqual(assign(old, '2027-02-28', '2027-03-01', { day: 6, night: null }), [
    { from: '2027-02-08', to: '2027-02-27', day: 4, night: 5 }, { from: '2027-02-28', to: '2027-03-01', day: 6, night: null }, { from: '2027-03-02', to: '2027-03-08', day: 4, night: 5 }]);
  assert.deepEqual(assign(old, '2027-01-01', '2027-12-31', null), []);
  assert.deepEqual(assign(old, '2027-03-08', '2027-03-10', null), [{ ...old[0], to: '2027-03-07' }]);
  assert.deepEqual(assign([], '2027-05-01', '2027-05-01', { day: 1, night: 2 }), [{ from: '2027-05-01', to: '2027-05-01', day: 1, night: 2 }]);
});

test('occasions get their expected dates for a year', () => {
  const y = expected(2027);
  assert.deepEqual(y.newyear, [{ from: '2027-01-01', to: '2027-01-01' }]);
  assert.deepEqual(y.national, [{ from: '2027-12-02', to: '2027-12-03' }]);
  assert.deepEqual(y.adha, [{ from: '2027-05-16', to: '2027-05-18' }]); // as expected by the press, R-15
  assert.deepEqual(y.hijri, [{ from: '2027-06-06', to: '2027-06-06' }]);
  assert.match(y.ramadan[0].from, /^2027-02-0[789]$/);
  assert.match(y.fitr[0].from, /^2027-03-(09|10)$/);
  assert.ok(y.ramadan[0].to < y.fitr[0].from);
  assert.equal(expected(2030).ramadan.length, 2, 'the lunar year is shorter, so some years have two');
});
