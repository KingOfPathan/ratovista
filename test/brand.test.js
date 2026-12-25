import test from 'node:test';
import assert from 'node:assert/strict';
import { X509Certificate, createPublicKey, verify } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start, CODE, PASSWORD } from './helpers.js';
import { digestOf } from '../server/apk.js';

// A PNG as far as the server looks at it.
const png = (w, h, mark = 1) => { const b = Buffer.alloc(60, mark); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(b); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
const send = b => b.toString('base64');
const icon = png(192, 192), banner = png(640, 360), logo = png(600, 200);
const brand = { name: 'Example Exchange', colour: '#ffffff', ownIcon: true, icon: send(icon), banner: send(banner), logo: send(logo) };
const base = JSON.parse(readFileSync(new URL('../web/app/app.json', import.meta.url))).version;

// Reads an app file the way Android does: signature first, then the contents.
function open(apk) {
  const end = apk.length - 22, dir = apk.readUInt32LE(end + 16), size = Number(apk.readBigUInt64LE(dir - 24)), at = dir - size - 8;
  assert.equal(apk.toString('latin1', dir - 16, dir), 'APK Sig Block 42');
  assert.equal(apk.readUInt32LE(at + 16), 0x7109871a);
  const take = b => [b.subarray(4, 4 + b.readUInt32LE(0)), b.subarray(4 + b.readUInt32LE(0))];
  const [signers] = take(apk.subarray(at + 20)), [signer] = take(signers), [signed, r1] = take(signer), [signatures, r2] = take(r1), [key] = take(r2);
  const [digests, r3] = take(signed), [certs] = take(r3), [cert] = take(certs), [first] = take(signatures);
  assert.ok(verify('sha256', signed, createPublicKey({ key, format: 'der', type: 'spki' }), take(first.subarray(4))[0]), 'signature');
  const x = new X509Certificate(cert); assert.ok(x.verify(x.publicKey), 'certificate');
  const last = Buffer.from(apk.subarray(end)); last.writeUInt32LE(at, 16);
  assert.deepEqual(take(take(digests)[0].subarray(4))[0], digestOf([apk.subarray(0, at), apk.subarray(dir, end), last]), 'contents');
  const files = {};
  for (let p = dir; p < end;) {
    const n = apk.readUInt16LE(p + 28), name = apk.toString('utf8', p + 46, p + 46 + n), l = apk.readUInt32LE(p + 42), from = l + 30 + apk.readUInt16LE(l + 26) + apk.readUInt16LE(l + 28);
    const packed = apk.subarray(from, from + apk.readUInt32LE(p + 20));
    files[name.split('/').pop()] = apk.readUInt16LE(p + 10) ? inflateRawSync(packed) : packed; p += 46 + n;
  }
  return { files, manifest: files['AndroidManifest.xml'].toString('utf16le'), key: x.fingerprint256 };
}
const app = async a => open(Buffer.from(await (await fetch(`${a.base}/app.apk`)).arrayBuffer()));
const idOf = manifest => /(app\.ratovista\.tv\.[a-z0-9]+)\0/.exec(manifest)?.[1];
const has = (manifest, text) => Buffer.from(manifest, 'utf16le').includes(Buffer.from(text, 'utf16le'));

test('without a brand everything is called Ratovista', async t => {
  const a = await start(t), page = await (await fetch(a.base)).text();
  assert.match(page, /<title>Ratovista<\/title>/);
  assert.match(page, /src="\/brand\/logo/);
  for (const p of ['logo', 'icon']) assert.equal((await fetch(`${a.base}/brand/${p}`)).headers.get('content-type'), 'image/svg+xml');
  const x = await app(a);
  assert.ok(has(x.manifest, 'Ratovista')); assert.equal((await (await a.get('/api/state')).json()).app.version, base);
});

test('a brand changes the portal and the TV app', async t => {
  const a = await start(t), before = await app(a);
  assert.equal((await a.post('/api/brand', brand)).status, 200);
  const page = await (await fetch(a.base)).text();
  assert.match(page, /<title>Example Exchange<\/title>/);
  assert.ok(!page.includes('Ratovista'));
  assert.deepEqual(Buffer.from(await (await fetch(`${a.base}/brand/logo`)).arrayBuffer()), logo);
  assert.deepEqual(Buffer.from(await (await fetch(`${a.base}/brand/icon`)).arrayBuffer()), icon);
  const x = await app(a), s = await (await a.get('/api/state')).json();
  assert.ok(has(x.manifest, 'Example Exchange') && !has(x.manifest, 'Ratovista'));
  assert.deepEqual([x.files['icon.png'], x.files['banner.png']], [icon, banner]);
  assert.equal(x.key, before.key, 'TVs take it as an update only with the same key');
  assert.deepEqual([s.app.version, s.app.name, s.brand.name, s.brand.logo], [`${base}.1`, 'Example Exchange', 'Example Exchange', true]);
  assert.ok(!JSON.stringify(s).includes('PRIVATE KEY'));
  assert.match((await fetch(`${a.base}/app.apk`)).headers.get('content-disposition'), /filename="example-exchange-tv-/);
  assert.equal(a.store.audit({ kind: 'settings' })[0].action, 'brand.save');
});

test('only a change of the app itself is an update for the TVs', async t => {
  const a = await start(t), version = async () => (await (await a.get('/api/status')).json()).app.version;
  await a.post('/api/brand', brand); await a.post('/api/brand', { ...brand, logo: null });
  assert.equal(await version(), `${base}.1`);
  const page = await (await fetch(a.base)).text();
  assert.ok(page.includes('/brand/icon') && page.includes('<span>Example Exchange</span>'), 'without a logo the name is written');
  await a.post('/api/brand', { ...brand, name: 'Other' }); assert.equal(await version(), `${base}.2`);
  await a.post('/api/brand/reset'); assert.equal(await version(), `${base}.3`, 'never back to an older number');
  assert.match(await (await fetch(a.base)).text(), /<title>Ratovista</);
});

test('names from people never become code, and bad input is refused', async t => {
  const a = await start(t);
  assert.equal((await a.post('/api/brand', { ...brand, name: '<script>$&"x"</script>', logo: null })).status, 200);
  const page = await (await fetch(a.base)).text();
  assert.ok(page.includes('<title>&lt;script&gt;$&amp;&quot;x&quot;&lt;/script&gt;</title>'));
  assert.match((await fetch(`${a.base}/app.apk`)).headers.get('content-disposition'), /filename="script-x-script-tv-/);
  for (const wrong of [{ name: ' ' }, { name: 'x'.repeat(31) }, { name: 7 }, { icon: send(png(191, 192)) }, { banner: 'abc' }, { banner: undefined }, { logo: send(png(5000, 10)) }, { colour: 'red' }]) {
    assert.equal((await a.post('/api/brand', { ...brand, ...wrong })).status, 422, JSON.stringify(wrong).slice(0, 60));
  }
  a.setCookie(''); assert.equal((await a.post('/api/brand', brand)).status, 401); assert.equal((await a.post('/api/brand/reset')).status, 401);
});

test('a backup moves brand and signing key to a new server, a restore keeps the key', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'brand-')), a = await start(t), b = await start(t, { login: false }), c = await start(t);
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  await a.post('/api/brand', brand);
  const file = Buffer.from(await (await a.get('/api/backup')).arrayBuffer());
  const up = (x, path, headers = {}) => fetch(x.base + path, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...headers }, body: file });
  assert.equal((await up(b, '/api/setup/restore', { 'X-Setup-Code': CODE })).status, 200);
  const [one, two] = [await app(a), await app(b)];
  assert.equal(two.key, one.key); assert.equal(idOf(two.manifest), idOf(one.manifest)); assert.ok(has(two.manifest, 'Example Exchange'));
  const { key: own, manifest } = await app(c);
  assert.equal((await up(c, '/api/backup/restore', { Cookie: c.cookie(), 'X-Password': encodeURIComponent(PASSWORD) })).status, 200);
  const three = await app(c);
  assert.equal(three.key, own, 'its own TVs still take updates'); assert.equal(idOf(three.manifest), idOf(manifest)); assert.ok(has(three.manifest, 'Example Exchange'));
  assert.equal((await (await c.get('/api/state')).json()).app.version, `${base}.1`);
});

test('each portal has its own inner app name, and its parts are still found', async t => {
  const a = await start(t), b = await start(t), [one, two] = [await app(a), await app(b)];
  assert.match(idOf(one.manifest) ?? 'none', /^app\.ratovista\.tv\.[a-z][a-z0-9]{15}$/);
  assert.notEqual(idOf(one.manifest), idOf(two.manifest));
  assert.ok(!one.manifest.includes('app.ratovista.tv\0'), 'the shared name is gone');
  for (const part of ['MainActivity', 'StartReceiver', 'UpdateReceiver']) assert.ok(has(one.manifest, `app.ratovista.tv.${part}\0`), part);
  await a.post('/api/brand', brand);
  assert.equal(idOf((await app(a)).manifest), idOf(one.manifest), 'a brand does not change it');
  assert.equal((await a.post('/api/backup/reset', { password: PASSWORD })).status, 200);
  assert.equal(idOf((await app(a)).manifest), idOf(one.manifest), 'nor does a reset');
});
