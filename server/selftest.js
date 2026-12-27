// What the server can find out about itself, for the Test page. Reads only, and names no TV, rate or address.
import { existsSync, statSync, statfsSync } from 'node:fs';
import { release } from 'node:os';
import { openBackup } from './db.js';
import { checkBoard } from '../shared/checks.js';

const number = v => (/^[\d.]{1,20}$/.test(v) ? v : 'unknown'); // from the database, which may come from a restored file
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function selfTest({ store, version, temporary, folder, app, filesMissing, tvs, latest, answers, waited, asked, maxBackup }) {
  const checks = [], ok = detail => ['ok', detail], fail = detail => ['fail', detail], skip = detail => ['skip', detail];
  // A check that breaks is a finding, not the end of the test. The full error goes to the server's own log, it may name folders.
  // ponytail: each check holds up the server while it runs, like a backup does. The pause between them lets others through. A worker, if a database gets that large.
  const check = async (id, name, work) => {
    await new Promise(r => setImmediate(r));
    let r; try { r = await work(); } catch (e) { console.error(e); r = fail(`The check itself stopped (${e.code ?? e.name}).`); }
    checks.push({ id, name, result: r[0], detail: r[1] });
  };
  await check('database', 'Database', () => {
    const h = store.health();
    return h.ok ? ok(`Intact, structure ${h.structure}.`) : fail('The database is damaged. Keep every backup you have.');
  });
  await check('log', 'Audit log', () => { const v = store.verify(); return v.ok ? ok(`Unbroken, ${count(v.count, 'entry', 'entries')}.`) : fail(`Broken at entry ${v.broken ?? 'unknown'}.`); });
  await check('update', 'Update', () => {
    // Older versions did not write their number down.
    const starts = store.audit({ kind: 'system' }).filter(e => e.action === 'app.start').reverse(), first = starts.findIndex(e => e.data.version === version);
    const older = starts.slice(0, Math.max(first, 0)), names = [...new Set(older.map(e => e.data.version ? number(e.data.version) : 'an unnamed older version'))];
    const copy = store.audit({ kind: 'system' }).find(e => e.action === 'backup.update' && e.data.version === version);
    if (copy && !copy.data.saved) return fail('No usable backup could be saved before the update. Is the disk full? The log of the app says more.');
    return older.length ? ok(`The data comes from before version ${version}: ${names.join(', ')}.${copy ? ' A backup was saved before the update.' : ''}`) : skip('This data has only ever been used with this version.');
  });
  await check('rates', 'Published rates', () => {
    const p = store.latest('rates');
    if (!p) return skip('Nothing is published yet.');
    const used = p.payload.boards.filter(b => b.rows.length); // a list that is not used is published without rows
    if (!used.length) return fail('No list with rates is published.');
    const bad = used.flatMap(b => checkBoard(b, undefined, store.settings().changeLimit).errors);
    return bad.length ? fail(`${count(bad.length, 'published rate')} not valid.`) : ok(`${used.reduce((n, b) => n + b.rows.length, 0)} rows, all valid.`);
  });
  await check('backup', 'Backup', () => temporary(file => {
    store.backup(file);
    if (statSync(file).size > maxBackup) return fail('A backup is too large to be brought back.');
    const copy = openBackup(file); // also walks through its log and checks it
    if (!copy) return fail('A backup was made but cannot be read back.');
    try {
      const same = s => JSON.stringify([s.audit({ limit: 1 }), s.latest('rates'), s.latest('design'), s.boards(), s.designs(), s.settings()]);
      return same(copy) === same(store) ? ok('Made, opened again and compared with the original.') : fail('The backup differs from the original.');
    } finally { copy.close(); }
  }));
  await check('space', 'Free space', () => { const s = statfsSync(folder), gb = s.bavail * s.bsize / 1e9; return (gb < 1 ? fail : ok)(`${gb.toFixed(1)} GB free in the data folder.`); });
  await check('files', 'TV app, flags and guides', () => { const missing = [...filesMissing, ...(app ? [] : ['a usable TV app'])]; return missing.length ? fail(`Missing: ${missing.join(', ')}.`) : ok(`They are there, with TV app ${app}.`); });
  if (!tvs.length) await check('tvs', 'TVs', () => skip('No TV is added.'));
  for (const [i, tv] of tvs.entries()) await check(`tv-${i + 1}`, `TV ${i + 1}`, () => {
    const has = `App ${number(tv.app)}${tv.canUpdate ? `, ${app} is available` : ''}.`;
    if (!tv.online) return skip(`Not connected. ${has}`);
    if (!latest.rates) return skip(`Connected, but no rates are published yet. ${has}`);
    if (!asked.includes(tv.id)) return skip(`Connected only while the test was running. Test again. ${has}`);
    if (!answers.has(tv.id)) return fail(`Connected, but gave no answer in ${waited / 1000} seconds. Right after an update wait a minute and test again. ${has}`);
    const now = tv.showing?.rates === latest.rates && tv.showing?.design === latest.design;
    return now ? ok(`Shows the latest rates and look, answered in ${(answers.get(tv.id) / 1000).toFixed(1)} seconds. ${has}`) : fail(`Answered, but shows an older version. ${has}`);
  });
  return { version, at: new Date().toISOString(), checks, names: tvs.map(t => t.name), // names are for the page only
    system: { System: `${process.platform === 'win32' ? 'Windows' : process.platform}${existsSync('/.dockerenv') ? ' in Docker' : ''}, ${release()}, ${process.arch}`, 'Node.js': process.versions.node,
      'Running for': `${(process.uptime() / 3600).toFixed(1)} hours`, Memory: `${Math.round(process.memoryUsage().rss / 1e6)} MB` } };
}
