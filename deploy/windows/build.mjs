// Makes the ZIP file for Windows. Runs on Windows only.
//   node deploy/windows/build.mjs FOLDER [FOLDER_WITH_NODE]     FOLDER must not exist. Without the second one, Node comes from nodejs.org
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Fixed by checksum, like the images in the Dockerfile. Renew both at each release: https://nodejs.org/dist/vX/SHASUMS256.txt
const NODE = 'node-v24.24.0-win-x64', SHA256 = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc';
const root = fileURLToPath(new URL('../..', import.meta.url)), here = join(root, 'deploy/windows'), out = resolve(process.argv[2]), app = join(out, 'Ratovista');
const tar = join(process.env.SystemRoot, 'System32/tar.exe'); // Windows' own, it can do ZIP
if (existsSync(out)) throw new Error('Name a folder that does not exist yet.');
mkdirSync(join(app, 'app/licenses'), { recursive: true });

let node = process.argv[3];
if (!node) {
  const r = await fetch(`https://nodejs.org/dist/${NODE.split('-')[1]}/${NODE}.zip`), data = Buffer.from(await r.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== SHA256) throw new Error('Node from nodejs.org is not the expected file.');
  writeFileSync(join(out, 'node.zip'), data);
  execFileSync(tar, ['-xf', join(out, 'node.zip'), '-C', out, `${NODE}/node.exe`, `${NODE}/LICENSE`]);
  node = join(out, NODE);
}
cpSync(join(node, 'node.exe'), join(app, 'node.exe'));
cpSync(join(node, 'LICENSE'), join(app, 'app/licenses/node.txt'));
for (const f of ['server', 'shared', 'web', 'docs', 'package.json', 'LICENSE', 'PRIVACY.md', 'SECURITY.md', 'THIRD-PARTY-NOTICES.md', 'deploy/windows/start.mjs']) cpSync(join(root, f), join(app, 'app', f), { recursive: true });
// Windows' command window needs its own line ends
for (const f of ['Start Ratovista.cmd', 'Start with Windows.cmd', 'READ ME.txt']) writeFileSync(join(app, f), readFileSync(join(here, f), 'latin1').replace(/\r?\n/g, '\r\n'), 'latin1');
execFileSync(tar, ['-a', '-cf', join(out, 'ratovista-windows.zip'), '-C', out, 'Ratovista']);
console.log(join(out, 'ratovista-windows.zip'));
