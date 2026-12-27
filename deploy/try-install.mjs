// Installs deploy/install.yaml with real Docker on a throwaway machine, as TrueNAS does it. Never run this on a NAS.
//   sudo env GITHUB_ACTIONS=true node deploy/try-install.mjs IMAGE
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, chownSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Only for the automatic test run.');
const image = process.argv[2], folder = '/mnt/tank/apps/ratovista', base = 'http://127.0.0.1:8090', password = 'example password 1'; // for this test only
const text = readFileSync(new URL('install.yaml', import.meta.url), 'utf8'), file = join(mkdtempSync(join(tmpdir(), 'install-')), 'install.yaml');
writeFileSync(file, text.replace('ghcr.io/OWNER/ratovista:stable', image)); // the only change
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: 'pipe' });
const app = (...a) => docker('compose', '-p', 'ix-ratovista', '-f', file, ...a);
const logs = () => app('logs', '--no-color');
const step = s => console.log(`- ${s}`);
const until = async (what, check) => {
  for (let i = 0; i < 60; i++) { try { const r = await check(); if (r) return r; } catch { /* not yet */ } await new Promise(r => setTimeout(r, 1000)); }
  throw new Error(`Waited 60 seconds for: ${what}`);
};
const fresh = () => { rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true }); chownSync(folder, 568, 568); chmodSync(folder, 0o750); };

let cookie = '';
const ask = async (path, { body, raw, headers } = {}) => {
  const r = await fetch(base + path, { method: body || raw ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': raw ? 'application/octet-stream' : 'application/json', ...headers }, body: raw ?? (body && JSON.stringify(body)) });
  if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return /json/.test(r.headers.get('content-type')) ? r.json() : Buffer.from(await r.arrayBuffer());
};
const up = () => until('an answer', () => ask('/healthz'));
const newestCode = () => until('the first-start code', () => [...logs().matchAll(/Your code: (\S+)/g)].at(-1)?.[1]);
const actions = async () => (await ask('/api/audit')).entries.map(e => e.action);
const ratesNumber = async () => (await ask('/api/state')).live.rates?.id;

try {
  step('Docker Compose accepts the text');
  app('config', '-q');

  step('a missing data folder stops the installation');
  rmSync(folder, { recursive: true, force: true });
  assert.throws(() => app('up', '-d'));
  assert.equal(existsSync(folder), false, 'no folder was made');

  step('a folder without the right to write is explained in the log');
  mkdirSync(folder, { recursive: true }); chownSync(folder, 0, 0); chmodSync(folder, 0o755);
  app('up', '-d');
  await until('the message', () => logs().includes('Cannot write to the data folder /data (EACCES)'));
  app('down', '--remove-orphans', '-v');

  step('install, first-start code, password, publish');
  fresh();
  app('up', '-d');
  await up();
  await ask('/api/setup', { body: { code: await newestCode(), password } });
  const state = await ask('/api/state');
  assert.equal(state.version, JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  await ask('/api/rates/publish', { body: { values: Object.fromEntries(state.boards.map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, Object.fromEntries(b.columns.map(c => [c.key, '1.5']))]))])), base: state.mark, confirmed: true } });
  const number = await ratesNumber();
  assert.ok(number);
  assert.match((await ask('/docs/daily-use.md')).toString(), /^# Everyday use/, 'the guides are in the image');
  assert.equal((await ask('/app.apk')).subarray(0, 2).toString(), 'PK', 'the TV app, made and signed by this portal');
  await until('TrueNAS to see it as healthy', () => docker('inspect', '-f', '{{.State.Health.Status}}', 'ratovista').trim() === 'healthy');

  step('no administrator, and nothing but the data folder can be changed');
  assert.equal(docker('exec', 'ratovista', 'id', '-u').trim(), '568');
  for (const f of ['/app/x', '/tmp/x', '/etc/x']) assert.throws(() => docker('exec', 'ratovista', 'touch', f), f);
  docker('exec', 'ratovista', 'touch', '/data/x'); rmSync(join(folder, 'x'));
  assert.match(docker('exec', 'ratovista', 'grep', 'CapEff', '/proc/1/status'), /CapEff:\s+0+\n/);

  step('restart: still logged in, same rates, stopped properly');
  app('restart');
  await up();
  assert.equal(await ratesNumber(), number);
  assert.ok((await actions()).includes('app.stop'));

  step('delete the app as TrueNAS does, install it again: the data is still there');
  const backup = await ask('/api/backup');
  app('down', '--remove-orphans', '-v');
  assert.ok(existsSync(join(folder, 'app.db')));
  app('up', '-d');
  await up();
  assert.equal(await ratesNumber(), number);
  assert.equal((await ask('/api/audit/check')).ok, true);
  const tested = await ask('/api/test', { body: {} });
  assert.deepEqual(tested.checks.filter(c => c.result === 'fail'), [], 'the Test page finds no problem');
  assert.match(tested.system.System, /in Docker/);

  step('empty folder: everything comes back from the backup');
  app('down', '--remove-orphans', '-v');
  fresh();
  app('up', '-d');
  await up();
  cookie = '';
  await ask('/api/setup/restore', { raw: backup, headers: { 'X-Setup-Code': (await newestCode()).replace(/[^\w-]/g, '') } });
  await ask('/api/login', { body: { password } });
  assert.equal(await ratesNumber(), number);
  assert.equal((await ask('/api/audit/check')).ok, true);
  console.log('Installed, restarted, deleted, installed again and restored.');
} catch (e) {
  try { console.log(logs().split('\n').slice(-40).join('\n')); } catch { /* nothing to show */ }
  throw e;
} finally {
  try { app('down', '--remove-orphans', '-v'); } catch { /* not running */ }
}
