import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { start } from './helpers.js';

// Stands in for the TV app: answers the pairing call and then talks with the key it was given.
async function fakeTv(t, code = '123456') {
  const tv = { got: null };
  const server = http.createServer(async (req, res) => {
    let text = ''; for await (const p of req) text += p;
    const b = JSON.parse(text);
    if (req.url !== '/pair' || b.code !== code) { res.writeHead(403); return res.end('{}'); }
    tv.got = b; res.end('{"ok":true}');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  tv.port = server.address().port;
  return tv;
}
const pair = { address: '127.0.0.1', code: '123456', name: 'Front counter', room: 'Hall', location: 'Main' };

test('a TV is added with its code, and only then receives content', async t => {
  const tv = await fakeTv(t), { base, post, get } = await start(t, { tvPort: tv.port });
  assert.equal((await fetch(base + '/api/live')).status, 401);
  const wrong = await post('/api/tvs/add', { ...pair, code: '999999' });
  assert.equal(wrong.status, 422);
  assert.deepEqual((await (await get('/api/status')).json()).tvs, []);

  assert.equal((await post('/api/tvs/add', pair)).status, 200);
  assert.equal(tv.got.port, Number(new URL(base).port));
  const asTv = { headers: { Cookie: `ratetv=${tv.got.key}` } };
  const live = await fetch(base + '/api/live', asTv);
  assert.equal(live.status, 200);
  const [one] = (await (await get('/api/status')).json()).tvs;
  assert.deepEqual([one.name, one.room, one.location, one.online], ['Front counter', 'Hall', 'Main', true]);
  assert.ok(!JSON.stringify(one).includes(tv.got.key));
  assert.equal((await fetch(base + '/api/state', asTv)).status, 401, 'a TV cannot open anything else');
  assert.equal((await fetch(base + '/api/tvs/remove', { method: 'POST', headers: { ...asTv.headers, 'Content-Type': 'application/json' }, body: '{}' })).status, 401);
  await live.body.cancel();
});

test('the TV says what it shows, and a removed TV is cut off', async t => {
  const tv = await fakeTv(t), { base, post, get } = await start(t, { tvPort: tv.port });
  const { id } = await (await post('/api/tvs/add', pair)).json();
  const headers = { Cookie: `ratetv=${tv.got.key}`, 'Content-Type': 'application/json' };
  const showing = body => fetch(base + '/api/tv/showing', { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal((await showing({ rates: 3, design: 1 })).status, 200);
  assert.equal((await showing({ rates: 'x', design: {} })).status, 400);
  const list = async () => (await (await get('/api/status')).json()).tvs;
  assert.deepEqual((await list())[0].showing, { rates: 3, design: 1 });

  const reader = (await fetch(base + '/api/live', { headers })).body.getReader();
  await reader.read();
  assert.equal((await post('/api/tvs/identify', { id })).status, 200);
  assert.match(new TextDecoder().decode((await reader.read()).value), /event: identify\ndata: "Front counter"/);
  assert.equal((await post('/api/tvs/remove', { id })).status, 200);
  assert.equal((await reader.read()).done, true, 'the open connection ends');
  assert.equal((await fetch(base + '/api/live', { headers })).status, 401);
  assert.deepEqual(await list(), []);
});

test('only addresses inside the local network can be asked', async t => {
  const { post } = await start(t);
  for (const address of ['8.8.8.8', 'example.com', '192.168.1', '', '192.168.1.5:80', null]) {
    assert.equal((await post('/api/tvs/add', { ...pair, address })).status, 422, String(address));
  }
  assert.equal((await post('/api/tvs/add', { ...pair, name: ' ' })).status, 422);
});

test('the TV page carries the version it was made for, so an outdated copy is noticed', async t => {
  const { base, get } = await start(t);
  const html = await (await fetch(base + '/tv')).text();
  const { build } = (await (await get('/api/state')).json()).live;
  assert.match(build, /^[0-9a-f]{12}$/);
  assert.ok(html.includes(`data-build="${build}"`));
});
