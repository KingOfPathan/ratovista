// Unpacks the finished ZIP file and uses it as a user would: start, password, publish, stop, update, start again.
//   node deploy/windows/try-zip.mjs ratovista-windows.zip
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const zip = process.argv[2], home = mkdtempSync(join(tmpdir(), 'zip-')), place = join(home, 'Meine Büro & Kasse (1)'), dir = join(place, 'Ratovista'), port = '8097', base = `http://127.0.0.1:${port}`, password = 'example password 1'; // for this test only
const step = s => console.log(`- ${s}`), pause = ms => new Promise(r => setTimeout(r, ms));
const until = async (what, check) => { for (let i = 0; i < 120; i++) { try { const r = await check(); if (r) return r; } catch { /* not yet */ } await pause(500); } throw new Error(`Waited 60 seconds for: ${what}`); };
const unpack = () => execFileSync(join(process.env.SystemRoot, 'System32/tar.exe'), ['-xf', zip, '-C', place]);
let said = '', cookie = '', p;
const start = () => {
  said = '';
  // Windows' own shell, with the quotes a double-click adds. The data goes to a throwaway folder
  p = spawn('cmd.exe', ['/d', '/s', '/c', `""${join(dir, 'Start Ratovista.cmd')}" --quiet"`], { windowsVerbatimArguments: true, env: { ...process.env, LOCALAPPDATA: home, DATA_DIR: '', PORT: port } });
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { said += d; });
  return until('the start', () => /Close it to stop/.test(said));
};
const stop = async () => { if (!p || p.exitCode !== null) return; const end = new Promise(r => p.on('close', r)); try { execFileSync('taskkill', ['/pid', String(p.pid), '/t', '/f'], { stdio: 'ignore' }); } catch { /* ended by itself */ } await end; };
const ask = async (path, body) => {
  const r = await fetch(base + path, { method: body ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return /json/.test(r.headers.get('content-type')) ? r.json() : Buffer.from(await r.arrayBuffer());
};

try {
  mkdirSync(place);
  step('unpack, start, first-start code, password, publish');
  unpack();
  await start();
  await ask('/api/setup', { code: /Your code: (\S+)/.exec(said)[1], password });
  const state = await ask('/api/state');
  assert.equal(state.version, JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version);
  await ask('/api/rates/publish', { values: Object.fromEntries(state.boards.map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, Object.fromEntries(b.columns.map(c => [c.key, '1.5']))]))])), base: state.mark, confirmed: true });
  const number = (await ask('/api/state')).live.rates.id;
  assert.equal((await ask('/app.apk')).subarray(0, 2).toString(), 'PK');
  assert.ok(existsSync(join(home, 'Ratovista/app.db')), 'the data is outside the program');
  assert.equal(existsSync(join(dir, 'app/data')), false, 'nothing is stored in the program folder');

  step('update: stop, unpack over the old files, start. Still logged in, same rates');
  await stop();
  writeFileSync(join(dir, 'app/server/index.js'), 'broken'); // shows that unpacking really replaces
  unpack();
  await start();
  assert.equal((await ask('/api/state')).live.rates.id, number);
  assert.equal((await ask('/api/audit/check')).ok, true);
  assert.doesNotMatch(said, /Your code/);

  step('licences are there');
  for (const f of ['LICENSE', 'THIRD-PARTY-NOTICES.md', 'PRIVACY.md', 'licenses/node.txt', 'web/flags/LICENSE', 'docs/daily-use.md']) assert.ok(existsSync(join(dir, 'app', f)), f);
  console.log('Unpacked, started, updated and started again.');
} catch (e) { console.log(said); throw e; } finally { await stop(); rmSync(home, { recursive: true, force: true, maxRetries: 20 }); }
