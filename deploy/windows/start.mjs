// Starts Ratovista on Windows and opens it in the browser. If it runs already, only the browser opens.
//   --quiet   without the browser, for the start together with Windows
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.DATA_DIR ||= join(process.env.LOCALAPPDATA, 'Ratovista'); // outside the program folder, so an update cannot touch it
const port = process.env.PORT ||= '8090', quiet = process.argv.includes('--quiet');
const running = async () => { try { return (await (await fetch(`http://127.0.0.1:${port}/healthz`, { signal: AbortSignal.timeout(2000) })).json()).ok === true; } catch { return false; } };
const show = () => { if (!quiet) spawn('explorer.exe', [`http://localhost:${port}`], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); };

if (!process.argv.includes('--reset-login') && await running()) {
  console.log('Ratovista is already running.');
  show();
} else {
  process.argv[1] = fileURLToPath(new URL('../../server/index.js', import.meta.url)); // the server starts only as the main program
  await import('../../server/index.js');
  if (!process.argv.includes('--reset-login')) {
    for (let i = 0; i < 60 && !await running(); i++) await new Promise(r => setTimeout(r, 500));
    console.log(`Your data: ${process.env.DATA_DIR}\nKeep this window open, it is Ratovista. Close it to stop.`);
    show();
  }
}
