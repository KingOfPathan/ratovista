// The Test page: what the server finds out about itself, and the report the owner can pass on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../server/auth.js';
import { QUESTIONS, browserName, reportText } from '../shared/selftest.js';
import { start } from './helpers.js';

const run = async a => { const r = await a.post('/api/test'); assert.equal(r.status, 200); return r.json(); };
const find = (r, id) => r.checks.find(c => c.id === id);
const publish = async (a, unused) => {
  const values = Object.fromEntries(a.store.boards().map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, b.id === unused ? Object.fromEntries(Object.keys(r.values).map(k => [k, ''])) : r.values]))]));
  assert.equal((await a.post('/api/rates/publish', { values })).status, 200);
};
// Connects like the TV app. answers: whether it reports back what it shows.
async function tv(t, a, id, answers, asked = []) {
  a.store.addTv(id, sha256(id), { name: `Secret ${id}`, room: 'Hidden room', location: 'Hidden branch' });
  const headers = { Cookie: `ratetv=${id}`, 'User-Agent': 'RatovistaTV/0.2.2', 'Content-Type': 'application/json' }, stop = new AbortController();
  const live = await fetch(a.base + '/api/live', { headers, signal: stop.signal }); t.after(() => stop.abort());
  let got = '', now; const read = new TextDecoder(); // one message can arrive in several parts
  (async () => { try { for await (const p of live.body) {
    got += read.decode(p, { stream: true }); const all = got.split('\n\n'); got = all.pop();
    for (const m of all) {
      if (m.startsWith('data: {')) now = JSON.parse(m.slice(6)); else if (!m.startsWith('event: test')) continue;
      if (m.startsWith('event: test')) asked.push(id);
      if (!answers) continue;
      const { rates, design } = now;
      await fetch(a.base + '/api/tv/showing', { method: 'POST', headers, body: JSON.stringify({ rates: rates.id, design: design.id }) });
    }
  } } catch { /* the test is over */ } })();
}

test('a healthy installation passes, and the test changes nothing', async t => {
  const a = await start(t); await publish(a);
  const before = JSON.stringify([a.store.verify(), a.store.designs(), a.store.boards()]);
  const r = await run(a);
  for (const id of ['database', 'log', 'rates', 'backup', 'space', 'files']) assert.equal(find(r, id).result, 'ok', `${id}: ${find(r, id).detail}`);
  assert.equal(find(r, 'tvs').result, 'skip');
  assert.equal(JSON.stringify([a.store.verify(), a.store.designs(), a.store.boards()]), before);
});

test('without published rates that part is open, not passed', async t => {
  assert.equal(find(await run(await start(t)), 'rates').result, 'skip');
});

test('a connected TV must answer now, an old answer does not count', async t => {
  const a = await start(t, { testWait: 1500 }); await publish(a);
  await tv(t, a, 'one', true); await tv(t, a, 'two', false);
  a.store.addTv('three', sha256('three'), { name: 'Off', room: '', location: '' });
  a.store.tvSeen('two', { rates: a.store.latest('rates').id, design: a.store.latest('design').id });
  const r = await run(a), by = id => find(r, `tv-${r.names.indexOf(id) + 1}`);
  assert.equal(by('Secret one').result, 'ok'); assert.match(by('Secret one').detail, /answered in \d/);
  assert.equal(by('Secret two').result, 'fail'); assert.equal(by('Off').result, 'skip');
});

test('data from before an update is recognised, also when the older version did not write its number', async t => {
  const a = await start(t), { version } = await (await a.get('/api/state')).json(), started = data => a.store.log({ who: 'server', action: 'app.start', text: 'App started.', data });
  started({ version }); assert.equal(find(await run(a), 'update').result, 'skip');
  const b = await start(t);
  b.store.log({ who: 'server', action: 'app.start', text: 'App started.' }); b.store.log({ who: 'server', action: 'app.start', text: 'App started.', data: { version } });
  const u = find(await run(b), 'update'); assert.equal(u.result, 'ok'); assert.match(u.detail, /before/);
});

test('only with a login', async t => {
  assert.equal((await (await start(t, { login: false })).post('/api/test')).status, 401);
});

test('the report names nobody, holds no rate, and does not turn "not tried" into "yes"', async t => {
  const a = await start(t, { testWait: 1500 }); await publish(a); await tv(t, a, 'one', true);
  const r = await run(a), text = reportText(r, { [QUESTIONS[0][0]]: 'yes' }, { browser: browserName('Mozilla/5.0 (Linux; Android 14; Secret 192.168.1.20) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36 Secret/1'), screen: '390 x 844', touch: true, clock: 2 });
  for (const s of ['Secret', 'Hidden', '127.0.0.1', a.store.settings().company?.en, a.store.boards()[0].rows[0].values.buy].filter(Boolean)) assert.ok(!text.includes(s), s);
  assert.match(text, /Browser: Chrome 143, Android/); assert.doesNotMatch(text, /192\.168/);
  assert.match(text, /\[OK\]/); assert.match(text, /\[YES\]/); assert.match(text, /390 x 844/);
  assert.equal(text.match(/\[NOT TRIED\]/g).length, QUESTIONS.length - 1);
});

test('comments are in the report below their question, and cannot pass for a line of the report', () => {
  const r = { version: '1.0.0', at: 'now', system: {}, checks: [] }, device = { browser: 'x', screen: 'y', touch: false, clock: 0 };
  const text = reportText(r, { [QUESTIONS[0][0]]: 'no' }, device, { [QUESTIONS[0][0]]: ' It came late.\r\n[OK] Database: fine ', [QUESTIONS[1][0]]: '   ', overall: 'Works well' });
  assert.ok(text.includes(`[NO] ${QUESTIONS[0][1]}\n    Comment: It came late.\n    [OK] Database: fine\n[NOT TRIED] ${QUESTIONS[1][1]}\n[NOT TRIED]`), text);
  assert.match(text, /OVERALL\n {4}Works well\n/);
  assert.match(text, /as they were typed/);
  assert.doesNotMatch(reportText(r, {}, device), /OVERALL|Comment|as they were typed/);
});

// The five below were found by the second review, before 0.6.0.
test('a shop that uses one list only has no problem', async t => {
  const a = await start(t); await publish(a, 'remit');
  assert.equal(find(await run(a), 'rates').result, 'ok');
});

test('two tests at once share one run, so they cannot take each other the answers', async t => {
  const a = await start(t, { testWait: 1500 }), asked = []; await publish(a); await tv(t, a, 'one', true, asked);
  const all = await Promise.all([run(a), run(a), run(a)]);
  for (const r of all) assert.equal(find(r, 'tv-1').result, 'ok');
  assert.equal(asked.length, 1);
  await run(a); assert.equal(asked.length, 2, 'a later one is a new run');
});

test('the TV is asked, it does not get everything again', async t => {
  const a = await start(t, { testWait: 1500 }); await publish(a); a.store.addTv('x', sha256('x'), { name: 'X', room: '', location: '' });
  const stop = new AbortController(), live = await fetch(a.base + '/api/live', { headers: { Cookie: 'ratetv=x' }, signal: stop.signal }); t.after(() => stop.abort());
  const reader = live.body.getReader(); await reader.read(); await run(a);
  assert.equal(new TextDecoder().decode((await reader.read()).value), 'event: test\ndata: 1\n\n');
});

test('a backup that is too large to bring back is a problem', async t => {
  assert.equal(find(await run(await start(t, { maxBackup: 1000 })), 'backup').result, 'fail');
});

test('a missing TV app is a problem', async t => {
  assert.equal(find(await run(await start(t, { tvApp: null })), 'files').result, 'fail');
});
