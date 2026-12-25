import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { start } from './helpers.js';

test('after a request that is too large the same connection still works', async t => {
  const a = await start(t), agent = new http.Agent({ keepAlive: true, maxSockets: 1 }), ports = [];
  t.after(() => agent.destroy());
  const ask = (method, path, body) => new Promise((done, failed) => {
    const r = http.request(a.base + path, { method, agent, headers: { Cookie: a.cookie(), ...(body && { 'Content-Type': 'application/json', 'Content-Length': body.length }) } }, res => { ports.push(res.socket.localPort); res.resume(); res.on('end', () => done(res.statusCode)); });
    r.setTimeout(3000, () => r.destroy(new Error(`no answer from ${path}`))); r.on('error', failed); r.end(body);
  });
  assert.equal(await ask('POST', '/api/rates/draft', Buffer.alloc(3.5e6, 'a')), 413);
  assert.equal(await ask('GET', '/api/state'), 200);
  assert.equal(ports[0], ports[1], 'one and the same connection');
});

test('every page forbids foreign base addresses and form targets', async t => {
  const { get } = await start(t);
  for (const p of ['/', '/tv', '/api/session']) assert.match((await get(p)).headers.get('content-security-policy'), /base-uri 'none'; form-action 'self'/, p);
});

test('a picture from a forged backup is never served as a page', async t => {
  const { get, store } = await start(t);
  store.addMedia('forged', 'text/html', Buffer.from('<script>alert(1)</script>'));
  const r = await get('/media/forged');
  assert.equal(r.headers.get('content-type'), 'image/png');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
});
