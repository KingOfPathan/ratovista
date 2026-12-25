import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), starter = 'deploy/windows/start.mjs';
const started = new Set();
// The folder goes last: Windows deletes no file that a program still has open.
const folder = t => { const dir = mkdtempSync(join(tmpdir(), 'win-')); t.after(async () => { for (const stop of started) await stop(); started.clear(); rmSync(dir, { recursive: true, force: true, maxRetries: 10 }); }); return dir; };
const listen = (server, port = 0) => new Promise(r => server.listen(port, '0.0.0.0', () => r(server.address().port)));
const freePort = async () => { const s = createServer(), port = await listen(s); await new Promise(r => s.close(r)); return port; };
// Starts a program, stops it at the latest after 15 seconds (T-030), and tells what it said.
const run = (file, env, args = []) => {
  const p = spawn(process.execPath, [join(root, file), ...args], { env: { ...process.env, ...env }, timeout: 15000 }), said = { text: '' };
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { said.text += d; });
  said.end = new Promise(r => p.on('close', r));
  said.until = async re => { while (!re.test(said.text) && p.exitCode === null) await new Promise(r => setTimeout(r, 50)); assert.match(said.text, re); };
  started.add(() => { p.kill(); return said.end; });
  return said;
};

test('a port used by another program is explained in plain words', async t => {
  const other = createServer(), port = await listen(other), dir = folder(t);
  t.after(() => other.close());
  const app = run('server/index.js', { DATA_DIR: dir, PORT: String(port) });
  assert.equal(await app.end, 1);
  assert.match(app.text, new RegExp(`Port ${port} is already used by another program`));
  assert.doesNotMatch(app.text, /node:internal|EADDRINUSE/, 'no technical trace');
});

test('the Windows starter keeps the data outside the program, and a second start does not start a second portal', async t => {
  const home = folder(t), env = { LOCALAPPDATA: home, DATA_DIR: '', PORT: String(await freePort()) };
  const first = run(starter, env, ['--quiet']);
  await first.until(/Your code: \S+/);
  await first.until(/Close it to stop/);
  assert.ok(existsSync(join(home, 'Ratovista', 'app.db')));
  const second = run(starter, env, ['--quiet']);
  assert.equal(await second.end, 0);
  assert.match(second.text, /already running/);
  assert.doesNotMatch(second.text, /Your code/);
});

test('the Windows files are plain ASCII, so every Windows shows them right', () => {
  for (const f of ['Start Ratovista.cmd', 'Start with Windows.cmd', 'READ ME.txt']) assert.match(readFileSync(join(root, 'deploy/windows', f), 'latin1'), /^[\x20-\x7e\r\n]+$/, f);
});
