// Builds the TV app with Google's own tools, without Gradle (D-037).
//   node android/build.mjs                    builds it, unsigned, into web/app. Each portal adds its brand and signs it itself (server/apk.js)
//                                             Raise tvAppVersion in package.json first, or no TV will take it as an update
//   node android/build.mjs install 192.168.1.20   sends the app of the portal running on this PC to a TV and lets it open by itself
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), out = join(here, 'out'), apk = join(out, 'tv.apk');
const tools = process.env.ANDROID_TOOLS ?? join(homedir(), 'android-tools');
const only = dir => join(dir, readdirSync(dir)[0]);
const exe = process.platform === 'win32' ? '.exe' : '';
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...opts });

if (process.argv[2] === 'install') {
  const adb = join(only(join(tools, 'platform-tools')), 'adb' + exe), tv = `${process.argv[3]}:5555`;
  if (!/^\d+\.\d+\.\d+\.\d+:5555$/.test(tv)) throw new Error('Add the address of the TV.');
  const answer = await fetch(`${process.argv[4] ?? 'http://localhost:8090'}/app.apk`);
  if (!answer.ok) throw new Error('The portal has no TV app.');
  mkdirSync(out, { recursive: true });
  writeFileSync(apk, Buffer.from(await answer.arrayBuffer()));
  // Each portal has its own inner name for the app (D-055).
  const id = execFileSync(join(only(join(tools, 'build-tools')), 'aapt2' + exe), ['dump', 'packagename', apk], { encoding: 'utf8' }).trim();
  console.log(`App ${id}`);
  run(adb, ['connect', tv]);
  run(adb, ['-s', tv, 'install', '-r', apk]);
  for (const right of ['SYSTEM_ALERT_WINDOW', 'REQUEST_INSTALL_PACKAGES']) run(adb, ['-s', tv, 'shell', 'appops', 'set', id, right, 'allow']);
  run(adb, ['-s', tv, 'shell', 'am', 'start', '-n', `${id}/app.ratovista.tv.MainActivity`]);
} else {
  const { tvAppVersion: version } = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'));
  const [a, b, c] = version.split('.').map(Number), versionCode = a * 10000 + b * 100 + c;
  const bt = only(join(tools, 'build-tools')), jar = join(only(join(tools, 'platform')), 'android.jar');
  const jdk = join(only(join(tools, 'jdk')), 'bin'), java = join(jdk, 'java' + exe);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, 'classes'), { recursive: true });
  run(join(bt, 'aapt2' + exe), ['compile', '--dir', join(here, 'res'), '-o', join(out, 'res.zip')]);
  run(join(bt, 'aapt2' + exe), ['link', '-I', jar, '--manifest', join(here, 'AndroidManifest.xml'), '--min-sdk-version', '26', '--target-sdk-version', '30',
    '--version-code', String(versionCode), '--version-name', version, '-o', join(out, 'raw.apk'), join(out, 'res.zip')]);
  const src = join(here, 'src/app/ratovista/tv');
  run(join(jdk, 'javac' + exe), ['-encoding', 'UTF-8', '-Xlint:-options', '-source', '11', '-target', '11', '-classpath', jar, '-d', join(out, 'classes'),
    ...readdirSync(src).map(f => join(src, f))]);
  const classes = join(out, 'classes/app/ratovista/tv');
  run(java, ['-cp', join(bt, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', out,
    ...readdirSync(classes).map(f => join(classes, f))]);
  run(join(jdk, 'jar' + exe), ['--update', '--no-manifest', '--file', join(out, 'raw.apk'), '-C', out, 'classes.dex']);
  run(join(bt, 'zipalign' + exe), ['-f', '-p', '4', join(out, 'raw.apk'), join(out, 'tv.apk')]);
  const data = readFileSync(apk), portal = join(here, '..', 'web', 'app');
  mkdirSync(portal, { recursive: true });
  writeFileSync(join(portal, 'tv.apk'), data);
  writeFileSync(join(portal, 'app.json'), `${JSON.stringify({ version, sha256: createHash('sha256').update(data).digest('hex') })}\n`);
  console.log(`${portal}: version ${version}, ${data.length} bytes`);
}
