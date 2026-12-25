import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isZone } from '../server/settings.js';
import { CODE, PASSWORD, start } from './helpers.js';

const root = fileURLToPath(new URL('..', import.meta.url)), read = f => readFileSync(join(root, f), 'utf8');
const { version } = JSON.parse(read('package.json'));

test('the health check answers without a login and tells nothing else', async t => {
  const { get } = await start(t, { login: false });
  const r = await get('/healthz');
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true });
});

test('the page knows the version of the portal', async t => {
  const { get } = await start(t);
  assert.equal((await (await get('/api/state')).json()).version, version);
});

// A container knows only UTC, and day and night would switch at the wrong hour.
test('the first start takes the time zone from the browser, and later nothing but Settings changes it', async t => {
  const { store, post } = await start(t, { login: false }), zone = () => [store.settings().timeZone, store.latest('design').payload.settings.timeZone];
  const other = store.settings().timeZone === 'Asia/Tokyo' ? 'Asia/Seoul' : 'Asia/Tokyo', setup = timeZone => post('/api/setup', { code: CODE, password: PASSWORD, timeZone });
  assert.equal((await setup(other)).status, 200);
  assert.deepEqual(zone(), [other, other]);
  assert.equal(store.verify().ok, true);
  store.resetLogin();
  assert.equal((await setup('Mars/One')).status, 200, 'an unknown zone does not stop the first start');
  assert.deepEqual(zone(), [other, other]);
  await post('/api/settings/publish', { settings: { ...store.settings(), timeZone: 'Europe/Paris' } });
  store.resetLogin();
  await setup(other);
  assert.deepEqual(zone(), ['Europe/Paris', 'Europe/Paris'], 'a portal in use keeps its own');
  assert.equal((await post('/api/backup/reset', { password: PASSWORD })).status, 200);
  assert.deepEqual(zone(), ['Europe/Paris', 'Europe/Paris'], 'also after a reset');
});

// Starts the real program in a folder until it has said something or ended, and always stops it again.
const program = async (dir, until) => {
  const p = spawn(process.execPath, [join(root, 'server/index.js')], { env: { ...process.env, DATA_DIR: dir, PORT: '0', HOST: '127.0.0.1' }, timeout: 15000 });
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; if (until?.test(out)) p.kill(); });
  const code = await new Promise(r => p.on('close', r));
  return { out, code };
};

test('only a known name counts as a time zone', () => {
  for (const z of [undefined, null, '', 5, 'Mars/One']) assert.equal(isZone(z), false, String(z));
  assert.equal(isZone('Asia/Tokyo'), true);
});

test('a server with a time zone nobody knows still starts, in UTC', () => {
  const zone = execFileSync(process.execPath, ['--input-type=module', '-e', "console.log((await import('./server/example.js')).example.settings.timeZone)"], { cwd: root, encoding: 'utf8', env: { ...process.env, TZ: 'UTC0' } }).trim();
  assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: zone }), zone);
});

test('a data folder that cannot be written is explained in plain words', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'nas-')), file = join(dir, 'a-file');
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  writeFileSync(file, '');
  const { out, code } = await program(file);
  assert.equal(code, 1);
  assert.match(out, /Cannot write to the data folder/);
  assert.match(out, /568/);
  assert.doesNotMatch(out, /node:internal/, 'no technical trace');
});

test('leftovers of a backup cut off by a power failure go away at the start, data stays', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'nas-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  mkdirSync(join(dir, 'ratovista-Ab12Cd')); writeFileSync(join(dir, 'ratovista-Ab12Cd', 'copy.db'), 'x');
  mkdirSync(join(dir, 'ratovista-my own folder')); writeFileSync(join(dir, 'before-change.backup'), 'x');
  await program(dir, /First start/);
  assert.equal(existsSync(join(dir, 'ratovista-Ab12Cd')), false);
  for (const f of ['ratovista-my own folder', 'before-change.backup', 'app.db']) assert.ok(existsSync(join(dir, f)), f);
});

// Traps from TRIAL-AND-ERROR.md that a look at the files can catch. The real test is deploy/try-install.mjs.
test('the files for the NAS avoid the known traps', () => {
  const yaml = read('deploy/install.yaml'), docker = read('Dockerfile'), ignore = read('.dockerignore');
  for (const f of ['Dockerfile', '.dockerignore', 'deploy/install.yaml', '.github/workflows/tests.yml', '.github/workflows/release.yml']) assert.ok(!read(f).includes('\r'), `${f} has Windows line ends (T-005)`);
  assert.equal(/pids_limit: (\d+)/.exec(yaml)[1], / pids: (\d+)/.exec(yaml)[1], 'T-006');
  assert.match(yaml, /image: ghcr\.io\/OWNER\/ratovista:stable\n/, 'T-008');
  assert.doesNotMatch(yaml, /^volumes:/m, 'no Docker volume, TrueNAS deletes those with the app (T-020)');
  assert.match(docker, /apt-get upgrade -y/, 'T-023');
  for (const line of docker.match(/^FROM .*/gm)) assert.match(line, /@sha256:[0-9a-f]{64}/);
  assert.match(docker, /^USER 568:568$/m);
  assert.equal(ignore.split('\n')[0], '*', 'nothing goes into the image unless it is named');
  for (const f of ['private', 'data', 'media']) assert.doesNotMatch(ignore, new RegExp(`^!.*${f}`, 'm'));
  for (const f of ['tests', 'release']) for (const use of read(`.github/workflows/${f}.yml`).match(/uses: (?!\.\/).*/g) ?? []) assert.match(use, /@[0-9a-f]{40}/, use);
  assert.match(read('CHANGELOG.md'), new RegExp(`^## ${version.replaceAll('.', '\\.')} `, 'm'), 'the version has its notes');
});

// tools/ stays on this PC, so this test is skipped on GitHub.
test('the search before an upload finds what must not go out', { skip: !existsSync(join(root, 'tools/export.mjs')) }, async () => {
  const { search } = await import('../tools/export.mjs'), look = (t, name = 'a.txt') => search(name, Buffer.from(t), ['Secret Shop']);
  assert.deepEqual(look('The TV is at 192.168.1.20.'), []);
  for (const t of ['at secret shop', ['me', 'home.example'].join('@'), ['192', '168', '7', '7'].join('.'), ['C:', 'Users', 'me'].join('/'), `-----BEGIN ${'PRIVATE KEY'}`, `ghp${'_'}${'a'.repeat(30)}`]) assert.equal(look(t).length, 1, t);
  assert.equal(search('a.txt', Buffer.from('Secret Shop', 'utf16le'), ['Secret Shop']).length, 1);
  assert.equal(look('xxExifxx', 'a.jpg').length, 1);
  assert.equal(look('', 'secret shop.txt').length, 1);
});

test('the public documents exist and their links to each other work', () => {
  const main = ['LICENSE', 'PRIVACY.md', 'SECURITY.md', 'THIRD-PARTY-NOTICES.md', 'CONTRIBUTING.md', 'CODE_OF_CONDUCT.md', 'SUPPORT.md', 'RULES.md', 'PUBLISHING.md', 'CHANGELOG.md'], docs = readdirSync(join(root, 'docs')).filter(f => f.endsWith('.md')).map(f => `docs/${f}`);
  const anchors = f => read(f).split('\n').filter(l => /^#+ /.test(l)).map(l => l.replace(/^#+ /, '').toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/ /g, '-'));
  for (const f of ['README.md', ...main.slice(1), ...docs])
    for (const [, a, b] of read(f).matchAll(/\]\(([^)\s]+)\)|src="([^"]+)"/g)) {
      const to = a ?? b;
      if (/^https?:|^(\.\.\/)+(releases\/latest|issues)$/.test(to)) continue; // the pages of GitHub itself
      const [file, part] = to.split('#'), path = file ? join(dirname(f), file) : f;
      assert.ok(existsSync(join(root, path)), `${f}: ${to}`);
      if (part) assert.ok(anchors(path).includes(part), `${f}: ${to}`);
    }
  for (const f of [...main, ...docs]) assert.ok(read('README.md').includes(`](${f})`), `README does not lead to ${f}`);
});

test('published texts have no em dashes and no semicolons', () => {
  const list = dir => readdirSync(join(root, dir)).map(f => `${dir}/${f}`);
  const files = [...readdirSync(root).filter(f => read('README.md').includes(`](${f})`) && f.endsWith('.md')), 'README.md', ...list('docs').filter(f => f.endsWith('.md')), ...list('.github').filter(f => f.endsWith('.md')), ...list('.github/ISSUE_TEMPLATE')];
  assert.ok(files.length > 20);
  for (const f of files) read(f).replace(/```[\s\S]*?```|`[^`\n]*`/g, '').split('\n').forEach((l, i) => assert.ok(!/[\u2013\u2014;]/.test(l), `${f}: ${l.slice(0, 80)}`));
});
