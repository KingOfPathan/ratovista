import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { start } from './helpers.js';
import { sha256 } from '../server/auth.js';

// The real app from web/app, called 0.3.0 here.
const tvApp = { baseVersion: JSON.parse(readFileSync(new URL('../web/app/app.json', import.meta.url))).version, version: '0.3.0', data: readFileSync(new URL('../web/app/tv.apk', import.meta.url)) };
async function setup(t, options) {
  const a = await start(t, { tvApp, ...options });
  a.store.addTv('tv-1', sha256('key-1'), { name: 'Counter', room: '', location: '' });
  const connect = async version => {
    const stop = new AbortController(), r = await fetch(`${a.base}/api/live`, { headers: { Cookie: 'ratetv=key-1', 'User-Agent': `Mozilla/5.0 RatovistaTV/${version}` }, signal: stop.signal });
    const reader = r.body.getReader(); await reader.read();
    return { read: async () => new TextDecoder().decode((await reader.read()).value), leave: async () => { stop.abort(); for (let i = 0; i < 40 && (await status()).tvs[0].online; i++) await new Promise(ok => setTimeout(ok, 25)); } };
  };
  const status = async () => (await a.get('/api/status')).json();
  const tell = body => fetch(`${a.base}/api/tv/update`, { method: 'POST', headers: { Cookie: 'ratetv=key-1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ...a, connect, status, tell };
}

test('the TV app can be downloaded from the portal without a login', async t => {
  const { base } = await setup(t, { login: false }), r = await fetch(`${base}/app.apk`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'application/vnd.android.package-archive');
  assert.match(r.headers.get('content-disposition'), /filename="ratovista-tv-0\.3\.0\.apk"/);
  assert.match(Buffer.from(await r.arrayBuffer()).toString('latin1'), /APK Sig Block 42/);
  assert.equal((await fetch(`${(await start(t, { tvApp: null })).base}/app.apk`)).status, 404);
});

test('an older TV is updated from the portal, step by step on record', async t => {
  const { connect, status, post, tell, store } = await setup(t), tv = await connect('0.2.0');
  let s = await status();
  assert.deepEqual([s.app.version, s.tvs[0].app, s.tvs[0].canUpdate], ['0.3.0', '0.2.0', true]);
  assert.equal((await post('/api/tvs/update', { id: 'tv-1' })).status, 200);
  assert.match(await tv.read(), /event: update\ndata: "0\.3\.0"/);
  assert.equal((await status()).tvs[0].updating, 'sent');
  assert.equal((await tell({ state: 'confirm' })).status, 200);
  assert.equal((await status()).tvs[0].updating, 'confirm');
  assert.equal((await tell({ state: '<b>' })).status, 400);
  await tv.leave(); await connect('0.3.0'); s = await status();
  assert.deepEqual([s.tvs[0].app, s.tvs[0].canUpdate, s.tvs[0].updating], ['0.3.0', false, null]);
  const [a, , b] = store.audit({ kind: 'tv' }).filter(e => e.action.startsWith('tv.upd') || e.action === 'tv.online');
  assert.equal(b?.action ?? a.action, 'tv.update');
  assert.ok(store.audit().some(e => e.action === 'tv.updated' && /0\.2\.0.*0\.3\.0/.test(e.text)));
  assert.equal((await post('/api/tvs/update', { id: 'tv-1' })).status, 409, 'already up to date');
});

test('no update for a TV that is away, too old, newer or unknown', async t => {
  const { connect, status, post } = await setup(t), ask = async id => (await post('/api/tvs/update', { id })).status;
  assert.equal(await ask('tv-1'), 404); assert.equal(await ask('nope'), 404);
  const first = await connect('1');
  assert.deepEqual([(await status()).tvs[0].app, (await status()).tvs[0].canUpdate, await ask('tv-1')], ['', false, 409], 'no version told');
  await first.leave(); const next = await connect('0.10.0');
  assert.equal(await ask('tv-1'), 409, '0.10.0 is newer than 0.3.0'); await next.leave();
  assert.equal((await fetch(`${(await setup(t, { login: false })).base}/api/tvs/update`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
});

test('the packaged app is the version this portal says it is', () => {
  const info = JSON.parse(readFileSync(new URL('../web/app/app.json', import.meta.url))), apk = readFileSync(new URL('../web/app/tv.apk', import.meta.url));
  assert.equal(info.version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).tvAppVersion);
  assert.equal(info.sha256, sha256(apk));
});
