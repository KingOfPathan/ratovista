import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../server/auth.js';
import { start, CODE, PASSWORD } from './helpers.js';

test('nothing but the TV content opens without a login', async t => {
  const { get, post } = await start(t, { login: false });
  assert.equal((await get('/api/state')).status, 401);
  for (const p of ['rates/draft', 'rates/publish', 'rates/load', 'rows', 'settings/publish', 'logo']) {
    assert.equal((await post('/api/' + p)).status, 401, p);
  }
  assert.deepEqual(await (await get('/api/session')).json(), { needsSetup: true, loggedIn: false });
});

test('the first password needs the code and can be set only once', async t => {
  const { get, post, store } = await start(t, { login: false });
  assert.equal((await post('/api/setup', { code: 'wrong', password: PASSWORD })).status, 401);
  assert.equal((await post('/api/setup', { code: CODE, password: 'short' })).status, 422);
  const ok = await post('/api/setup', { code: CODE.toLowerCase(), password: PASSWORD });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal((await get('/api/state')).status, 200);
  assert.equal((await post('/api/setup', { code: CODE, password: 'another password' })).status, 409);
  assert.ok(!JSON.stringify(store.user()).includes(PASSWORD), 'only a hash is stored');
});

test('login works with the password, and logging out ends the session on the server', async t => {
  const { get, post, cookie, setCookie } = await start(t);
  const old = cookie();
  assert.equal((await post('/api/logout')).status, 200);
  setCookie(old);
  assert.equal((await get('/api/state')).status, 401);
  assert.equal((await post('/api/login', { password: 'wrong password' })).status, 401);
  assert.equal((await post('/api/login', { password: PASSWORD })).status, 200);
  assert.equal((await get('/api/state')).status, 200);
});

test('five wrong passwords lock the login, even sent at the same time', async t => {
  const { post } = await start(t);
  const tries = await Promise.all(Array.from({ length: 8 }, () => post('/api/login', { password: 'wrong password' })));
  assert.deepEqual(tries.map(r => r.status).sort(), [401, 401, 401, 401, 401, 429, 429, 429]);
  assert.equal((await post('/api/login', { password: PASSWORD })).status, 429);
});

test('an expired session no longer opens anything', async t => {
  const { get, store, setCookie } = await start(t);
  store.addSession(sha256('old token'), -1);
  setCookie('ratovista=old token');
  assert.equal((await get('/api/state')).status, 401);
});

test('resetting the login keeps the rates and asks for a new password', async t => {
  const { get, store } = await start(t);
  store.resetLogin();
  assert.equal((await get('/api/state')).status, 401);
  assert.deepEqual(await (await get('/api/session')).json(), { needsSetup: true, loggedIn: false });
  assert.equal(store.boards().length, 2);
});

const NEXT = 'example password 2'; // for tests only
test('a new password ends every other login and keeps this one', async t => {
  const { get, post, store, cookie, setCookie } = await start(t);
  const other = cookie();
  await post('/api/login', { password: PASSWORD });
  const before = cookie();
  assert.equal((await post('/api/password', { password: PASSWORD, next: NEXT })).status, 200);
  const mine = cookie();
  assert.notEqual(mine, before, 'this login gets a new cookie');
  assert.equal((await get('/api/state')).status, 200);
  for (const old of [other, before]) { setCookie(old); assert.equal((await get('/api/state')).status, 401); }
  assert.equal((await post('/api/login', { password: PASSWORD })).status, 401, 'the old password is gone');
  assert.equal((await post('/api/login', { password: NEXT })).status, 200);
  const [e] = store.audit({ kind: 'login' }).filter(x => x.action === 'login.password');
  assert.ok(e?.address);
  assert.ok(!JSON.stringify([store.audit(), store.user()]).includes(NEXT), 'never written down');
  assert.ok(store.verify().ok);
});

test('the password changes only with the old one and a good new one', async t => {
  const { get, post, setCookie, cookie } = await start(t), mine = cookie();
  const change = async body => (await post('/api/password', body)).status;
  for (const next of ['short', 'x'.repeat(201), 12345678901, undefined, PASSWORD]) assert.equal(await change({ password: PASSWORD, next }), 422, String(next).slice(0, 12));
  setCookie('');
  assert.equal(await change({ password: PASSWORD, next: NEXT }), 401, 'not without a login');
  setCookie(mine);
  for (let i = 0; i < 5; i++) assert.equal(await change({ password: 'wrong password', next: NEXT }), 403);
  assert.equal(await change({ password: PASSWORD, next: NEXT }), 429, 'locked after five wrong tries');
  assert.equal((await get('/api/state')).status, 200, 'still logged in');
});

test('of two changes at the same time only one counts', async t => {
  const { post } = await start(t), all = ['example password 3', 'example password 4'];
  const r = await Promise.all(all.map(next => post('/api/password', { password: PASSWORD, next })));
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409]);
  assert.equal((await post('/api/login', { password: all[r.findIndex(x => x.status === 200)] })).status, 200);
});
