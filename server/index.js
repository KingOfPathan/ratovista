import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { copyFileSync, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { networkInterfaces, tmpdir } from 'node:os';
import { pipeline } from 'node:stream/promises';
import { dirname, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { backupBeforeUpdate, openBackup, openStore, savedBackups } from './db.js';
import { csv, diff, listChanges, moment, rateChanges, scheduleChanges } from './audit.js';
import { KINDS } from '../shared/audit.js';
import { known } from './example.js';
import { hashPassword, checkPassword, createLimiter, newToken, newSetupCode, sameText, sha256 } from './auth.js';
import { BASE_NAME, brandApk } from './apk.js';
import { cleanBrand, cleanSettings, isZone, readLogo, readPicture } from './settings.js';
import { checkBoard, forTv, showsNothing, unused } from '../shared/checks.js';
import { cleanTexts, complete, hasText } from '../shared/languages.js';
import { PALETTES, cleanDesign, cleanTheme } from '../shared/design.js';
import { cleanSchedule, local, showing, simple, usedIn } from '../shared/schedule.js';
import { cleanRows } from '../shared/rows.js';
import { selfTest } from './selftest.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const SESSION_DAYS = 7, MAX_DESIGNS = 50, MAX_PICTURES = 100, MAX_PALETTES = 30;
const FLAGS = readdirSync(join(ROOT, 'web/flags')).filter(f => f.endsWith('.svg')).map(f => f.slice(0, -4));
const CODES = Intl.supportedValuesOf('currency');
const currencyName = new Intl.DisplayNames('en', { type: 'currency' }), countryName = new Intl.DisplayNames('en', { type: 'region' });
// What the "add currency" window offers. Arabic only from our own list (T-011).
const CATALOG = {
  currencies: CODES.map(code => ({ code, names: known[code] ? { en: known[code].en, ar: known[code].ar } : { en: currencyName.of(code) },
    flag: known[code]?.flag ?? FLAGS.find(f => f === code.slice(0, 2).toLowerCase()) ?? '' })),
  flags: FLAGS.map(id => ({ id, name: countryName.of(id.toUpperCase()) })).sort((a, b) => a.name.localeCompare(b.name)),
};
// Changes when the page files change, so a TV that stays open for weeks knows when to load itself again.
const BUILD = sha256(['web', 'shared'].flatMap(d => readdirSync(join(ROOT, d)).filter(f => TYPES[extname(f)]).sort()
  .map(f => readFileSync(join(ROOT, d, f), 'utf8'))).join()).slice(0, 12);
const TV_PORT = 8099; // where the TV app waits for its code
const LOCAL = /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.(25[0-5]|2[0-4]\d|1?\d?\d)){1,3}$/;
const PAGES = { '/': 'web/admin.html', '/tv': 'web/tv.html' };

class Refused extends Error { constructor(status, body) { super(body.error); this.status = status; this.body = body; } }

// The TV app that comes with this portal, put there by android/build.mjs. Without brand and signature.
function packagedApp() {
  try { const { version } = JSON.parse(readFileSync(join(ROOT, 'web/app/app.json'), 'utf8')); return { version, baseVersion: version, data: readFileSync(join(ROOT, 'web/app/tv.apk')) }; } catch { return null; }
}
const newer = (a, b) => { const [x, y] = [a, b].map(v => [...v.split('.').map(Number), 0].slice(0, 4)), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] > y[i]; };
const html = text => text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function createApp(store, { setupCode, tvPort = TV_PORT, tvApp: base = packagedApp(), copyFile, testWait = 10000, maxBackup = 1e9 }) {
  // The TV app with the brand of this portal, made anew after each change. The last part of its version counts those changes.
  let tvApp;
  const makeApp = () => {
    const { name = BASE_NAME, icon, banner, revision = 0 } = store.brand();
    const [a, b, c] = base?.version.split('.').map(Number) ?? [];
    const version = base && base.version + (revision ? `.${revision}` : '');
    // ponytail: room for 999 brand changes per app version, Android's highest number is far above that
    tvApp = base && { version, name, data: brandApk(base.data, { baseVersion: base.baseVersion, version, versionCode: (a * 10000 + b * 100 + c) * 1000 + revision, name, icon, banner, signing: store.signing() }) };
  };
  makeApp();
  const updating = new Map(); // how far the update of a TV is, as the TV tells it
  const limiter = createLimiter();
  const answered = new Map(); // when each TV last said what it shows
  const screens = new Map(); // open connections, each with the id of its TV, or null for a page on a PC

  // What is published for the look: the schedule, and a copy of each design in it. Older publications hold one design only.
  const published = () => {
    const p = store.latest('design').payload, id = p.designId ?? store.designs()[0].id;
    return { schedule: p.schedule ?? simple(id), designs: p.designs ?? { [id]: p.design }, settings: p.settings };
  };
  // In the same database step as the change itself: what cannot be logged does not happen.
  const log = (ctx, action, text, data) => store.log({ who: ctx.user, address: ctx.address, action, text, data });
  const note = (ctx, action, text, data) => ({ address: ctx.address, action, text, data });
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const nameOf = id => store.design(id)?.name ?? published().designs[id]?.name ?? `design ${id}`;
  // The everyday design stands apart as well, for a TV that still runs an older page.
  const mustShow = (designs, boards) => {
    const bad = boards && showsNothing(designs, boards);
    if (bad) throw new Refused(422, { error: `The design "${bad.name}" shows only lists that have no rates, so the TV would be empty. First open Design, Screens, show both lists and publish that design.` });
  };
  const publishLook = ({ schedule, designs, settings }, user, entry) => {
    const id = schedule.everyday.day;
    mustShow(usedIn(schedule).map(x => designs[x]), store.latest('rates')?.payload.boards);
    store.publish('design', { designId: id, design: designs[id], schedule, designs: Object.fromEntries(usedIn(schedule).map(x => [x, designs[x]])), settings }, user, entry);
  };

  // Asked before anything is replaced, also the copy for Undo.
  const showable = look => {
    const boards = store.latest('rates')?.payload.boards, bad = boards && showsNothing(Object.values(look.designs ?? [look.design]), boards);
    if (bad) throw new Refused(422, { error: `The design "${bad.name}" in this copy shows only lists that have no rates on the TV now, so the TV would be empty. Publish rates for both lists first. Nothing was changed.` });
  };

  const live = () => {
    const rates = store.latest('rates'), design = store.latest('design');
    return { rates: !rates ? null : { id: rates.id, at: rates.at, boards: rates.payload.boards },
      design: { id: design.id, design: design.payload.design, ...published(), settings: complete(design.payload.settings) }, now: new Date().toISOString(), build: BUILD };
  };
  const push = () => { const m = `data: ${JSON.stringify(live())}\n\n`; for (const s of screens.keys()) s.write(m); };
  const beat = setInterval(() => { for (const s of screens.keys()) s.write('event: alive\ndata: 1\n\n'); }, 15000);
  beat.unref();

  // Only the typed values are taken from the browser. Names, flags and columns stay as stored.
  // A draft keeps stored rates that were not sent. Publishing does not: a missing rate (null) must stop it, also in a list that is otherwise empty.
  const mergeValues = (sent, keep) => {
    if (!sent || typeof sent !== 'object') throw new Refused(400, { error: 'Rates are missing.' });
    return store.boards().map(b => ({ ...b, rows: b.rows.map(r => ({ ...r,
      values: Object.fromEntries(b.columns.map(c => {
        const x = sent[b.id]?.[r.id]?.[c.key], v = typeof x === 'string' ? x.trim() : x;
        return [c.key, typeof v === 'string' ? (v.length > 30 ? `${v.slice(0, 29)}…` : v) // the mark keeps a cut value from passing as a rate
          : keep ? r.values[c.key] : null];
      })) })) }));
  };

  // A page left open, also one from before an update, would send back the rates it was opened with. The newer ones win.
  const fresh = base => {
    if (base !== store.mark()) throw new Refused(409, { error: 'The rates or the app were changed since this page was opened, so nothing was saved from here. Reload the page, then type again.' });
  };

  const check = boards => {
    const last = store.latest('rates')?.payload.boards ?? [], limit = store.settings().changeLimit;
    const out = { errors: [], warnings: [], boards: [] };
    if (boards.every(unused)) out.errors.push({ boardId: boards[0].id, rowId: null, key: null, code: 'empty', message: 'Type the rates of at least one list.' });
    for (const b of boards) {
      const old = last.find(x => x.id === b.id)?.rows;
      if (unused(b)) {
        if (old?.length) out.warnings.push({ boardId: b.id, rowId: null, key: null, code: 'list_empty', message: `"${Object.values(b.title).find(Boolean)}" has no rates, so the TV will not show it any more.` });
        out.boards.push(b); continue;
      }
      const r = checkBoard(b, old, limit);
      out.errors.push(...r.errors.map(e => ({ boardId: b.id, ...e })));
      out.warnings.push(...r.warnings.map(e => ({ boardId: b.id, ...e })));
      out.boards.push({ ...b, rows: r.rows });
    }
    return out;
  };

  // The person confirms exactly the warnings they saw. New ones must be confirmed again.
  const key = w => [w.boardId, w.rowId, w.key, w.code].join('/');
  const publishRates = (boards, confirmed, ctx) => {
    const r = check(boards);
    if (r.errors.length) throw new Refused(422, { error: 'Some rates need fixing.', errors: r.errors, warnings: r.warnings });
    const sent = forTv(r.boards);
    mustShow(Object.values(published().designs), sent);
    const seen = new Set(Array.isArray(confirmed) ? confirmed : []);
    if (r.warnings.some(w => !seen.has(key(w)))) {
      throw new Refused(409, { error: 'Please confirm these rates.', warnings: r.warnings, confirm: r.warnings.map(key) });
    }
    const last = store.latest('rates'), changes = rateChanges(last?.payload.boards, sent), yes = r.warnings.map(w => w.message ?? key(w));
    const text = (last ? `${count(changes.length, 'rate')} changed.` : 'First rates.') + (yes.length ? ` ${count(yes.length, 'warning')} confirmed.` : '');
    const id = store.tx(() => { store.saveBoards(r.boards); return store.publish('rates', { boards: sent }, ctx.user, note(ctx, 'rates.publish', text, { changes, ...(yes.length && { confirmed: yes }) })); });
    push();
    return { id, mark: store.mark() };
  };

  const canUpdate = tv => !!tvApp && !!tv.app && newer(tvApp.version, tv.app);
  const status = () => {
    const online = new Set(screens.values());
    return { version: VERSION, mark: store.mark(), screens: screens.size, tvs: store.tvs().map(t => ({ ...t, online: online.has(t.id), canUpdate: canUpdate(t), updating: updating.get(t.id) ?? null })),
      app: tvApp && { version: tvApp.version, name: tvApp.name, size: tvApp.data.length }, addresses: Object.values(networkInterfaces()).flat().filter(n => n.family === 'IPv4' && LOCAL.test(n.address) && !n.internal).map(n => n.address),
      latest: { rates: store.latest('rates')?.id ?? null, design: store.latest('design').id } };
  };
  const connections = id => [...screens].filter(([, tv]) => tv === id).map(([s]) => s);

  const onTv = () => published().schedule.everyday.day;
  const checked = (sent, stored) => {
    if (!stored) throw new Refused(404, { error: 'That design was not found.' });
    const r = cleanDesign(sent, stored, store.boards().map(x => x.id), id => !!store.media(id));
    if (r.error) throw new Refused(422, r);
    return r.design;
  };

  const brandNow = () => { const { name = BASE_NAME, colour = '#0B3B4A', ownIcon = 0, logo, icon } = store.brand(); return { name, colour, ownIcon: !!ownIcon, logo: !!logo, own: !!icon }; };
  const state = () => ({ brand: brandNow(), undo: copyMade(), saved: saved(), boards: store.boards(), designs: store.designs(), onTv: onTv(), pictures: store.pictures(), palettes: store.palettes(), settings: store.settings(), live: live(), catalog: CATALOG,
    history: store.history(), ...status() });

  const limited = ctx => { if (!limiter.allow(ctx.address)) throw new Refused(429, { error: 'Too many wrong tries. Wait 5 minutes.' }); };
  const cookie = (token, seconds) => `ratovista=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}`;
  const logIn = (ctx, action, text) => {
    limiter.clear(ctx.address);
    const token = newToken();
    store.tx(() => { store.addSession(sha256(token), SESSION_DAYS); store.log({ who: store.user().name, address: ctx.address, action, text }); });
    ctx.res.setHeader('Set-Cookie', cookie(token, SESSION_DAYS * 86400));
    return { ok: true };
  };

  const rightPassword = async (ctx, password, status) => {
    limited(ctx);
    const user = store.user();
    if (!user || typeof password !== 'string' || !await checkPassword(password, user.password)) {
      const left = limiter.left(ctx.address);
      log(ctx, 'login.failed', left ? `Wrong password, ${count(left, 'try', 'tries')} left.` : 'Wrong password. This address is locked for 5 minutes.');
      throw new Refused(status, { error: 'That password is not right.' });
    }
  };
  const goodPassword = p => {
    if (typeof p !== 'string' || p.length < 10 || p.length > 200) throw new Refused(422, { error: 'Use at least 10 characters for the password.' });
  };
  // For what replaces everything. 403, because the person is still logged in.
  const confirmed = async (ctx, password) => { await rightPassword(ctx, password, 403); limiter.clear(ctx.address); };

  // Everything not listed here needs the login.
  const open = {
    // For the NAS, which asks again and again whether the app still works. The database was already read for the session.
    'GET /healthz': () => ({ ok: true }),
    'GET /api/tv/me': (b, ctx) => { if (!ctx.tv && !ctx.user) throw new Refused(401, { error: 'This TV is not added yet.' }); return { ok: true }; },
    'GET /api/session': (b, ctx) => ({ needsSetup: !store.user(), loggedIn: !!ctx.user }),
    'POST /api/setup': async (b, ctx) => {
      if (store.user()) throw new Refused(409, { error: 'A password is already set. Log in instead.' });
      limited(ctx);
      if (typeof b.code !== 'string' || !sameText(b.code.trim().toUpperCase(), setupCode)) throw new Refused(401, { error: 'That code is not right.' });
      goodPassword(b.password);
      if (!store.addUser(await hashPassword(b.password))) throw new Refused(409, { error: 'A password is already set. Log in instead.' });
      // A container knows only UTC. The first browser knows better, as long as nothing was published yet.
      const settings = { ...store.settings(), timeZone: b.timeZone };
      if (store.latest('design').id === 1 && typeof b.timeZone === 'string' && isZone(b.timeZone) && b.timeZone !== store.settings().timeZone) store.tx(() => {
        store.saveSettings(settings);
        publishLook({ ...published(), settings }, store.user().name, note(ctx, 'settings.publish', `Time zone ${b.timeZone}, taken from the browser at the first start.`));
      });
      return logIn(ctx, 'setup', 'The password was set with the first-start code.');
    },
    'POST /api/login': async (b, ctx) => {
      await rightPassword(ctx, b.password, 401);
      return logIn(ctx, 'login', 'Logged in.');
    },
  };

  // A TV is offered an update only if something in its app is different.
  const applyBrand = (ctx, next, action, text) => {
    const old = store.brand(), same = ['name', 'icon', 'banner'].every(k => Buffer.compare(Buffer.from(old[k] ?? ''), Buffer.from(next[k] ?? '')) === 0);
    store.tx(() => { store.saveBrand(next); if (!same) store.nextApp(); makeApp(); log(ctx, action, `${text}${same || !tvApp ? '' : ` TV app ${tvApp.version}.`}`, { changes: diff({ name: old.name ?? BASE_NAME, colour: old.colour ?? '' }, { name: next.name ?? BASE_NAME, colour: next.colour ?? '' }) }); });
    return { ok: true };
  };
  const routes = {
    'POST /api/brand': (b, ctx) => {
      const r = cleanBrand(b);
      if (r.error) throw new Refused(422, r);
      return applyBrand(ctx, r.brand, 'brand.save', `The portal and the TV app are called "${r.brand.name}".`);
    },
    'POST /api/brand/reset': (b, ctx) => applyBrand(ctx, {}, 'brand.reset', `Name, logo and icon are those of ${BASE_NAME} again.`),
    'GET /api/state': () => state(),
    'GET /api/status': () => status(),
    // The PC calls the TV, so nothing has to be typed there. The TV checks the code and learns our address from the call itself.
    'POST /api/tvs/add': async (b, ctx) => {
      const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
      const tv = { name: text(b.name, 40), room: text(b.room, 40), location: text(b.location, 40) }, address = text(b.address, 20);
      if (!LOCAL.test(address) || address.split('.').length !== 4) throw new Refused(422, { error: 'Type the address shown on the TV, for example 192.168.1.20.' });
      if (!tv.name) throw new Refused(422, { error: 'Give the TV a name.' });
      const id = randomUUID(), key = newToken();
      store.addTv(id, sha256(key), tv); // first, because the TV connects the moment it has the key
      let problem = '';
      try {
        const r = await fetch(`http://${address}:${tvPort}/pair`, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: text(b.code, 10), key, port: ctx.port }) });
        if (!r.ok) problem = 'The TV did not accept that code. Check the code on its screen.';
      } catch { problem = 'No answer from that address. Is the app open on the TV, and is it on the same network?'; }
      if (problem) { store.removeTv(id); throw new Refused(422, { error: problem }); }
      log(ctx, 'tv.add', `TV "${tv.name}" added at ${address}.`, { tv: id, name: tv.name, room: tv.room, location: tv.location });
      return { id };
    },
    'POST /api/tvs/remove': (b, ctx) => {
      const tv = store.tvs().find(t => t.id === b.id);
      if (!tv) throw new Refused(404, { error: 'That TV was not found.' });
      store.tx(() => { store.removeTv(tv.id); log(ctx, 'tv.remove', `TV "${tv.name}" removed.`, { tv: tv.id, name: tv.name }); });
      for (const s of connections(b.id)) s.end();
      return { ok: true };
    },
    'POST /api/tvs/update': (b, ctx) => {
      const open = connections(b.id), tv = store.tvs().find(t => t.id === b.id);
      if (!tv || !open.length) throw new Refused(404, { error: 'That TV is not connected.' });
      if (!canUpdate(tv)) throw new Refused(409, { error: 'This TV already has the newest app.' });
      log(ctx, 'tv.update', `Update to ${tvApp.version} sent to "${tv.name}", which has ${tv.app}.`, { tv: tv.id, name: tv.name });
      updating.set(tv.id, 'sent');
      for (const s of open) s.write(`event: update\ndata: ${JSON.stringify(tvApp.version)}\n\n`);
      return { ok: true };
    },
    'POST /api/tvs/identify': b => {
      const open = connections(b.id), tv = store.tvs().find(t => t.id === b.id);
      if (!tv || !open.length) throw new Refused(404, { error: 'That TV is not connected.' });
      for (const s of open) s.write(`event: identify\ndata: ${JSON.stringify(tv.name)}\n\n`);
      return { ok: true };
    },
    // Ends every login, also a stolen one, and logs this browser in again.
    'POST /api/password': async (b, ctx) => {
      goodPassword(b.next);
      if (b.next === b.password) throw new Refused(422, { error: 'The new password is the same as the old one.' });
      const old = store.user()?.password;
      await confirmed(ctx, b.password);
      const next = await hashPassword(b.next);
      return store.tx(() => {
        if (!store.changePassword(old, next)) throw new Refused(409, { error: 'The password was changed somewhere else just now.' });
        return logIn(ctx, 'login.password', 'The password was changed. All other logins ended.');
      });
    },
    'POST /api/logout': (b, ctx) => { store.tx(() => { store.endSession(ctx.token); log(ctx, 'logout', 'Logged out.'); }); ctx.res.setHeader('Set-Cookie', cookie('', 0)); return { ok: true }; },
    'POST /api/rates/draft': b => { fresh(b.base); store.saveBoards(mergeValues(b.values, true)); return { mark: store.mark() }; },
    'POST /api/rates/publish': (b, ctx) => { fresh(b.base); return publishRates(mergeValues(b.values), b.confirmed, ctx); },
    // Fills an older version into the draft. Rows, names and flags stay as they are today, and publishing stays a separate step.
    // 'tv' is what is there now, which the page may not know yet.
    'POST /api/rates/load': (b, ctx) => {
      fresh(b.base);
      const p = b.id === 'tv' ? store.latest('rates') : Number.isInteger(b.id) && store.publication(b.id);
      if (!p || p.kind !== 'rates') throw new Refused(404, { error: 'That version was not found.' });
      const missing = [];
      const filled = store.boards().map(board => ({ ...board, rows: board.rows.map(row => {
        const list = p.payload.boards.find(x => x.id === board.id), old = list?.rows.find(x => x.id === row.id);
        if (list && !list.rows.length) return { ...row, values: Object.fromEntries(board.columns.map(c => [c.key, ''])) }; // the list was not used then
        if (!old) { missing.push(row.name); return row; }
        return { ...row, values: Object.fromEntries(board.columns.map(c => [c.key, old.values[c.key] ?? ''])) };
      }) }));
      store.tx(() => { store.saveBoards(filled); log(ctx, 'rates.load', 'Older rates filled into the draft. Nothing was published by this.', { from: p.id, publishedAt: p.at }); });
      return { missing };
    },
    // ponytail: the whole list is replaced, so the last of two open pages wins. Add a version number when staff logins come.
    'POST /api/rows': (b, ctx) => {
      const board = store.boards().find(x => x.id === b.board);
      if (!board) throw new Refused(404, { error: 'That board was not found.' });
      const r = cleanRows(b.rows, board.rows, { columns: board.columns, codes: new Set(CODES), flags: new Set(FLAGS), newId: randomUUID });
      if (r.errors.length) throw new Refused(422, { error: r.errors[0].message, errors: r.errors });
      const next = { ...board, rows: r.rows };
      if (b.headings !== undefined) {
        next.title = cleanTexts(b.headings?.title, 60);
        next.columns = board.columns.map(c => ({ ...c, label: cleanTexts(b.headings?.labels?.[c.key], 60) }));
        if (![next.title, ...next.columns.map(c => c.label)].every(hasText)) throw new Refused(422, { error: 'Type every heading, at most 60 characters.' });
      }
      const changes = listChanges(board, next);
      store.tx(() => { store.saveBoards([next]); if (changes.length) log(ctx, 'list.change', `${count(changes.length, 'change')} in the list "${next.title.en ?? b.board}". Reaches the TV with the next rates.`, { changes }); });
      return { ok: true };
    },
    'POST /api/settings/publish': (b, ctx) => {
      const r = cleanSettings(b.settings, id => !!store.media(id));
      if (r.error) throw new Refused(422, r);
      const changes = diff(published().settings, r.settings);
      store.tx(() => { store.saveSettings(r.settings); publishLook({ ...published(), settings: r.settings }, ctx.user, note(ctx, 'settings.publish', `${count(changes.length, 'setting')} changed.`, { changes })); });
      push();
      return { ok: true };
    },
    'POST /api/design/publish': (b, ctx) => {
      const id = b.id ?? onTv(), design = checked(b.design, store.design(id));
      const now = published(), schedule = usedIn(now.schedule).includes(id) ? now.schedule : { ...now.schedule, everyday: { ...now.schedule.everyday, day: id } };
      const old = now.designs[id], changes = [...(old ? diff(old, design) : []), ...scheduleChanges(now.schedule, schedule, nameOf)];
      store.tx(() => { store.saveDesign(id, design); publishLook({ ...now, schedule, designs: { ...now.designs, [id]: design } }, ctx.user, note(ctx, 'design.publish', `"${design.name}"${schedule === now.schedule ? '' : ', now the main design'}.`, { design: id, changes })); });
      push();
      return { ok: true };
    },
    // Designs that are published already keep their published copy. New ones are taken as they are saved now.
    'POST /api/schedule/publish': (b, ctx) => {
      const saved = Object.fromEntries(store.designs().map(d => [d.id, d.design]));
      const r = cleanSchedule(b.schedule, Object.keys(saved).map(Number));
      if (r.error) throw new Refused(422, r);
      const now = published();
      const changes = scheduleChanges(now.schedule, r.schedule, nameOf);
      publishLook({ ...now, schedule: r.schedule, designs: { ...saved, ...now.designs } }, ctx.user, note(ctx, 'schedule.publish', `${count(changes.length, 'change')} in the schedule.`, { changes }));
      push();
      return { ok: true };
    },
    'POST /api/palettes/save': (b, ctx) => {
      const name = typeof b.name === 'string' ? b.name.trim() : '', theme = cleanTheme(b.theme), all = store.palettes();
      if (!name || name.length > 40) throw new Refused(422, { error: 'Give the colour set a name of at most 40 characters.' });
      if (!theme) throw new Refused(422, { error: 'Choose every colour.' });
      if (b.id !== undefined && !all.some(p => p.id === b.id)) throw new Refused(404, { error: 'That colour set was not found.' });
      if ([...PALETTES, ...all.filter(p => p.id !== b.id)].some(p => p.name.toLowerCase() === name.toLowerCase())) throw new Refused(422, { error: 'Another colour set has this name.' });
      const old = all.find(p => p.id === b.id), told = () => log(ctx, 'palette.save', `Colour set "${name}".`, { changes: old ? diff({ name: old.name, ...old.theme }, { name, ...theme }) : [] });
      if (old) { store.tx(() => { store.savePalette(b.id, name, theme); told(); }); return { id: b.id }; }
      if (all.length >= MAX_PALETTES) throw new Refused(409, { error: `You have ${MAX_PALETTES} colour sets. Delete one first.` });
      return store.tx(() => { told(); return { id: store.addPalette(name, theme) }; });
    },
    'POST /api/palettes/remove': (b, ctx) => {
      const p = store.palettes().find(x => x.id === b.id);
      if (!p) throw new Refused(404, { error: 'That colour set was not found.' });
      store.tx(() => { store.removePalette(p.id); log(ctx, 'palette.remove', `Colour set "${p.name}".`); });
      return { ok: true };
    },
    'POST /api/pictures/add': (b, ctx) => {
      const name = typeof b.name === 'string' ? b.name.trim() : '', p = readPicture(b.data);
      if (!name || name.length > 40) throw new Refused(422, { error: 'Give the poster a name of at most 40 characters.' });
      if (!p) throw new Refused(422, { error: 'That picture could not be used.' });
      if (store.pictures().length >= MAX_PICTURES) throw new Refused(409, { error: `You have ${MAX_PICTURES} posters. Delete one first.` });
      const id = sha256(p.data);
      store.tx(() => { store.addMedia(id, p.type, p.data, name); log(ctx, 'poster.add', `Poster "${name}".`, { picture: id }); });
      return { id };
    },
    'POST /api/pictures/remove': (b, ctx) => {
      const p = store.pictures().find(x => x.id === b.id);
      if (!p) throw new Refused(404, { error: 'That poster was not found.' });
      const users = store.designs().filter(d => JSON.stringify(d).includes(p.id)).map(d => d.design.name);
      if (users.length) throw new Refused(409, { error: `This poster is used in: ${users.join(', ')}. Take it out there first.` });
      if (JSON.stringify([store.latest('design').payload, store.settings()]).includes(p.id)) throw new Refused(409, { error: 'The TV still uses this poster. Publish the design without it first.' });
      store.tx(() => { store.removeMedia(p.id); log(ctx, 'poster.remove', `Poster "${p.name}".`, { picture: p.id }); });
      return { ok: true };
    },
    // Saves only. Without an id it becomes a new design. Edits are logged when they are published, not at every keystroke.
    'POST /api/designs/save': (b, ctx) => {
      const design = checked(b.design, store.design(b.id));
      if (b.id !== undefined) { store.saveDesign(b.id, design); return { id: b.id }; }
      if (store.designs().length >= MAX_DESIGNS) throw new Refused(409, { error: `You have ${MAX_DESIGNS} designs. Delete one first.` });
      return store.tx(() => { const id = store.addDesign(design); log(ctx, 'design.add', `"${design.name}".`, { design: id }); return { id }; });
    },
    'POST /api/designs/remove': (b, ctx) => {
      if (!store.design(b.id ?? null)) throw new Refused(404, { error: 'That design was not found.' });
      if (usedIn(published().schedule).includes(b.id)) throw new Refused(409, { error: 'This design is in the published schedule. Take it out there first.' });
      const { name } = store.design(b.id);
      store.tx(() => { store.removeDesign(b.id); log(ctx, 'design.remove', `"${name}".`, { design: b.id }); });
      return { ok: true };
    },
    'POST /api/logo': (b, ctx) => {
      const data = readLogo(b.data);
      if (!data) throw new Refused(422, { error: 'That picture could not be used.' });
      const id = sha256(data);
      store.tx(() => { store.addMedia(id, 'image/png', data); log(ctx, 'logo.add', 'Shown on the TV once the settings are published.', { picture: id }); });
      return { id };
    },

    'GET /api/audit': (b, ctx) => {
      const f = filter(ctx.query), entries = store.audit({ ...f, before: Number(ctx.query.get('before')) || undefined, limit: 101 });
      return { entries: entries.slice(0, 100), more: entries.length > 100 };
    },
    'GET /api/audit/check': (b, ctx) => {
      const seal = (ctx.query.get('seal') ?? '').toLowerCase().replace(/[^0-9a-f]/g, '');
      return { ...store.verify(), ...(ctx.query.has('seal') && { found: seal.length >= 16 ? store.sealed(seal) : null }) };
    },
    'GET /api/audit/at': (b, ctx) => {
      const zone = store.settings().timeZone, when = moment(ctx.query.get('date'), ctx.query.get('time'), zone);
      if (!when) throw new Refused(422, { error: 'Choose a day and a time.' });
      const { rates, design, tvs } = store.at(when), p = design?.payload, id = p?.schedule && showing(p.schedule, new Date(when), p.settings?.timeZone ?? zone).id;
      return { when, rates: rates && { id: rates.id, at: rates.at, user: rates.user, boards: rates.payload.boards },
        design: p ? { id: design.id, at: design.at, user: design.user, name: (id ? p.designs[id] : p.design).name } : null, tvs };
    },
    // An export is itself on record, before the list is read, so the list ends with it.
    'GET /api/audit/csv': (b, ctx) => {
      const zone = store.settings().timeZone, f = filter(ctx.query);
      log(ctx, 'audit.export', `Excel file${told(ctx.query)}.`);
      download(ctx, Buffer.from(csv(store.audit(f).reverse(), zone)), `audit-log-${local(new Date(), zone).date}.csv`, 'text/csv; charset=utf-8');
    },
    'GET /api/audit/report': (b, ctx) => {
      const f = filter(ctx.query);
      log(ctx, 'audit.export', `Report${told(ctx.query)}.`);
      return { entries: store.audit(f).reverse(), check: store.verify(), settings: store.settings(), now: new Date().toISOString(), user: ctx.user, name: brandNow().name };
    },
    // One run at a time. Whoever asks meanwhile gets the same result.
    'POST /api/test': () => { testing ??= runTest().finally(() => { testing = null; }); return testing; },
    'POST /api/backup/reset': async (b, ctx) => {
      await confirmed(ctx, b.password);
      keepCopy();
      store.reset(ctx.user, note(ctx, 'backup.reset', 'Designs, posters, colour sets, schedule, settings, brand and lists are the original ones again. The rates on the TV did not change.'));
      makeApp(); push();
      return { ok: true };
    },
    'POST /api/backup/undo': async (b, ctx) => {
      await confirmed(ctx, b.password);
      if (!copyMade()) throw new Refused(404, { error: 'There is nothing to undo.' });
      await temporary(async file => {
        copyFileSync(copyFile, file);
        const old = openBackup(file);
        if (!old) throw new Refused(422, { error: 'The saved copy is damaged. Use a backup file instead.' });
        const look = old.latest('design').payload; old.close();
        showable(look); keepCopy();
        store.restore(file, ctx.user, note(ctx, 'backup.undo', 'Everything is as it was before the last restore or reset. Its rates came back as a draft only.'), true);
      });
      makeApp(); push();
      return { ok: true };
    },
    // One of the copies the server made by itself before an update. Only names from its own list.
    'GET /api/backup/saved': async (b, ctx) => {
      const name = ctx.query.get('name');
      if (!saved().some(x => x.name === name)) throw new Refused(404, { error: 'That backup was not found.' });
      const data = await readFile(join(dirname(copyFile), name));
      log(ctx, 'backup.download', `The copy ${name} was downloaded.`);
      download(ctx, data, name, 'application/octet-stream');
    },
    'GET /api/backup': async (b, ctx) => {
      log(ctx, 'backup.download', 'A copy of all data was downloaded.');
      await temporary(async file => { store.backup(file); download(ctx, await readFile(file), `ratovista-${local(new Date(), store.settings().timeZone).date}.backup`, 'application/octet-stream'); });
    },
  };

  // Asks each connected TV what is on its screen, and waits until all say the latest or the time is over.
  let testing = null;
  const runTest = async () => {
    const start = Date.now(), asked = store.latest('rates') ? [...new Set(screens.values())].filter(Boolean) : [];
    answered.clear();
    for (const id of asked) for (const s of connections(id)) s.write('event: test\ndata: 1\n\n');
    const open = () => { const { tvs, latest } = status(); return tvs.some(t => asked.includes(t.id) && t.online && !(answered.has(t.id) && t.showing?.rates === latest.rates && t.showing?.design === latest.design)); };
    while (Date.now() - start < testWait && open()) await new Promise(r => setTimeout(r, 100));
    const { tvs, latest } = status(), needed = ['web/flags/ae.svg', 'docs/daily-use.md'];
    return selfTest({ store, version: VERSION, temporary, folder: copyFile ? dirname(copyFile) : tmpdir(), app: tvApp?.version, tvs, latest, asked, waited: testWait, maxBackup,
      filesMissing: needed.filter(f => !existsSync(join(ROOT, f))), answers: new Map([...answered].map(([id, at]) => [id, at - start])) });
  };

  // --- Audit log and backup
  const filter = q => {
    const zone = store.settings().timeZone, from = q.get('from'), to = q.get('to'), kind = q.get('kind');
    const end = to && moment(to, '00:00', zone), next = end && moment(new Date(Date.parse(`${to}T00:00:00Z`) + 864e5).toISOString().slice(0, 10), '00:00', zone);
    if (from && !moment(from, '00:00', zone) || to && !end || kind && !Object.hasOwn(KINDS, kind)) throw new Refused(422, { error: 'That search is not valid.' });
    return { from: from && moment(from, '00:00', zone), to: next, kind, q: (q.get('q') ?? '').trim().slice(0, 100) };
  };
  const told = q => ['from', 'to', 'kind', 'q'].filter(k => q.get(k)).map(k => `, ${{ from: 'from', to: 'to', kind: 'only', q: 'containing' }[k]} ${k === 'kind' ? KINDS[q.get(k)] : q.get(k).slice(0, 100)}`).join('');
  const download = (ctx, data, name, type) => {
    ctx.res.writeHead(200, { 'Content-Type': type, 'Content-Disposition': `attachment; filename="${name}"`, 'Content-Length': data.length, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    ctx.res.end(data);
  };
  // Kept beside the database before everything is replaced. If it cannot be saved, nothing is replaced.
  const copyMade = () => { try { return statSync(copyFile).mtime.toISOString(); } catch { return null; } };
  const saved = () => (copyFile ? savedBackups(dirname(copyFile)) : []);
  const keepCopy = () => {
    if (!copyFile) return;
    rmSync(`${copyFile}.new`, { force: true });
    store.backup(`${copyFile}.new`);
    renameSync(`${copyFile}.new`, copyFile);
  };
  const temporary = async work => {
    const dir = mkdtempSync(join(tmpdir(), 'ratovista-'));
    try { return await work(join(dir, 'copy.db')); } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
  };
  // The file goes straight to disk. Its content type cannot be sent by another website without permission.
  const received = (req, work) => temporary(async file => {
    let size = 0;
    await pipeline(req, async function* (parts) { for await (const p of parts) { size += p.length; if (size <= maxBackup) yield p; } }, createWriteStream(file));
    if (size > maxBackup) throw new Refused(413, { error: 'Too large.' });
    const old = openBackup(file);
    if (!old) throw new Refused(422, { error: 'This is not a complete backup of this app, or it was changed. Nothing was restored.' });
    const l = local(new Date(old.audit({ limit: 1 })[0].at), old.settings().timeZone), made = `${l.date}, ${l.time}`;
    const look = old.latest('design').payload; old.close();
    return work(file, made, look);
  });
  const uploads = {
    'POST /api/backup/restore': async (req, ctx) => {
      let password; try { password = decodeURIComponent(req.headers['x-password'] ?? ''); } catch { /* not a password */ }
      await confirmed(ctx, password);
      return received(req, (file, made, look) => {
        showable(look); keepCopy();
        store.restore(file, ctx.user, note(ctx, 'backup.restore', `Designs, posters, colour sets, schedule, settings and lists from the backup of ${made}. Its rates came back as a draft only.`));
        makeApp();
        push();
        return { made };
      });
    },
    'POST /api/setup/restore': (req, ctx) => {
      if (store.user()) throw new Refused(409, { error: 'A password is already set. Log in instead.' });
      // After --reset-login everything is still there, and this would replace it without a copy.
      if (store.audit().some(e => e.action === 'setup')) throw new Refused(409, { error: 'This server already has data. Set a password first, then use the Backup page.' });
      limited(ctx);
      if (!sameText(String(req.headers['x-setup-code'] ?? '').trim().toUpperCase(), setupCode)) throw new Refused(401, { error: 'That code is not right.' });
      return received(req, (file, made) => {
        if (store.user()) throw new Refused(409, { error: 'A password is already set. Log in instead.' });
        store.takeOver(file, { who: 'server', address: ctx.address, action: 'backup.restore', text: `Everything was taken over from the backup of ${made} on a new server.` });
        makeApp();
        push();
        return { made };
      });
    },
  };

  // All a TV may do besides reading what is published.
  const tvRoutes = {
    'POST /api/tv/update': (b, ctx) => {
      const said = { download: 'is downloading the update', allow: 'needs permission to install updates', confirm: 'waits for someone to press Install', cancelled: 'was told not to update', failed: 'could not install the update' }[b.state];
      if (typeof b.state !== 'string' || !Object.hasOwn({ download: 1, allow: 1, confirm: 1, cancelled: 1, failed: 1 }, b.state)) throw new Refused(400, { error: 'Not valid.' });
      if (updating.get(ctx.tv.id) !== b.state) store.log({ who: 'TV', address: ctx.address, action: 'tv.update', text: `"${ctx.tv.name}" ${said}.`, data: { tv: ctx.tv.id, name: ctx.tv.name } });
      updating.set(ctx.tv.id, b.state);
      return { ok: true };
    },
    'POST /api/tv/showing': (b, ctx) => {
      if (!Number.isInteger(b.rates) || !Number.isInteger(b.design)) throw new Refused(400, { error: 'Not valid.' });
      const old = store.tvs().find(t => t.id === ctx.tv.id)?.showing;
      store.tx(() => {
        store.tvSeen(ctx.tv.id, { rates: b.rates, design: b.design }); answered.set(ctx.tv.id, Date.now());
        if (old?.rates !== b.rates || old?.design !== b.design) store.log({ who: 'TV', address: ctx.address, action: 'tv.show', text: `"${ctx.tv.name}" shows rates no. ${b.rates} and look no. ${b.design}.`, data: { tv: ctx.tv.id, name: ctx.tv.name, rates: b.rates, design: b.design } });
      });
      return { ok: true };
    },
  };

  const server = http.createServer(async (req, res) => {
    const send = (status, body, type = 'application/json; charset=utf-8') => {
      res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'" });
      res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
    };
    try {
      // Only by number or localhost. A website could point its own name at this address, and this stops that.
      if (!/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/.test(req.headers.host ?? '')) throw new Refused(403, { error: 'Not allowed.' });
      const { pathname: path, searchParams: query } = new URL(req.url, 'http://localhost');

      const from = name => sha256(new RegExp(`(?:^|; )${name}=([^;]+)`).exec(req.headers.cookie ?? '')?.[1] ?? '');
      const token = from('ratovista');
      const ctx = { res, token, user: store.session(token)?.name, tv: store.tv(from('ratetv')), address: req.socket.remoteAddress.replace(/^::ffff:/, ''), query,
        port: Number(req.headers.host.split(':')[1] ?? 80) };

      if (req.method === 'GET' && path === '/api/live') {
        if (!ctx.tv && !ctx.user) throw new Refused(401, { error: 'This TV is not added yet.' });
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
        res.write(`data: ${JSON.stringify(live())}\n\n`);
        const link = (action, text) => { if (ctx.tv && !connections(ctx.tv.id).length) store.log({ who: 'TV', address: ctx.address, action, text: `"${ctx.tv.name}" ${text}.`, data: { tv: ctx.tv.id, name: ctx.tv.name } }); };
        link('tv.online', 'connected');
        const app = /RatovistaTV\/(\d+(?:\.\d+){2,3})/.exec(req.headers['user-agent'] ?? '')?.[1];
        if (ctx.tv && app) {
          const before = store.tvs().find(x => x.id === ctx.tv.id).app;
          if (app !== before) {
            store.tx(() => { store.tvApp(ctx.tv.id, app); if (before) store.log({ who: 'TV', address: ctx.address, action: 'tv.updated', text: `"${ctx.tv.name}" went from ${before} to ${app}.`, data: { tv: ctx.tv.id, name: ctx.tv.name } }); });
            updating.delete(ctx.tv.id);
          }
        }
        screens.set(res, ctx.tv?.id ?? null);
        if (ctx.tv) store.tvSeen(ctx.tv.id);
        res.on('close', () => { screens.delete(res); if (ctx.tv && server.listening) { store.tvSeen(ctx.tv.id); link('tv.offline', 'disconnected'); } });
        return;
      }
      const name = `${req.method} ${path}`;
      if (Object.hasOwn(uploads, name)) {
        if (!ctx.user && name !== 'POST /api/setup/restore') throw new Refused(401, { error: 'Please log in.' });
        if (req.headers['content-type'] !== 'application/octet-stream') throw new Refused(415, { error: 'A backup file only.' });
        return send(200, await uploads[name](req, ctx));
      }
      const route = open[name] ?? (ctx.tv && tvRoutes[name]) ?? routes[name];
      if (route) {
        if (route === routes[name] && !ctx.user) throw new Refused(401, { error: 'Please log in.' });
        let body = {};
        if (req.method === 'POST') {
          // Other websites cannot send this content type without permission.
          if (req.headers['content-type'] !== 'application/json') throw new Refused(415, { error: 'JSON only.' });
          // Read to the end even if it is too large, or the next request on this connection hangs (T-026).
          let text = ''; const most = ctx.user ? 3e6 : 1e4;
          req.setEncoding('utf8');
          for await (const part of req) if (text.length <= most) text += part;
          if (text.length > most) throw new Refused(413, { error: 'Too large.' });
          try { body = JSON.parse(text); } catch { throw new Refused(400, { error: 'Not valid JSON.' }); }
          if (!body || typeof body !== 'object') throw new Refused(400, { error: 'Not valid JSON.' });
        }
        const out = await route(body, ctx);
        return out === undefined ? undefined : send(200, out); // a download has already been sent
      }
      // Without a login, so a new TV can fetch it. It holds nothing about the shop.
      if (req.method === 'GET' && path === '/app.apk' && tvApp) return download(ctx, tvApp.data, `${tvApp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ratovista'}-tv-${tvApp.version}.apk`, 'application/vnd.android.package-archive');
      // Also without a login, for the login page.
      if (req.method === 'GET' && /^\/brand\/(logo|icon)$/.test(path)) {
        const what = path.slice(7), own = store.brand();
        if (own.name && !own[what]) throw new Refused(404, { error: 'Not found.' });
        return own.name ? send(200, own[what], 'image/png') : send(200, await readFile(join(ROOT, `web/${what}.svg`)), TYPES['.svg']);
      }
      // The guides, for the Guide page. Public texts, so without a login like the page files. The pattern allows no way out of the folder.
      if (req.method === 'GET' && /^\/docs\/(?:[a-z-]+\.md|images\/[a-z-]+\.png)$/.test(path)) {
        return send(200, await readFile(join(ROOT, path)), path.endsWith('.png') ? 'image/png' : 'text/plain; charset=utf-8');
      }
      if (req.method === 'GET' && path.startsWith('/media/')) {
        if (!ctx.tv && !ctx.user) throw new Refused(401, { error: 'Please log in.' });
        const m = store.media(path.slice(7));
        if (!m) throw new Refused(404, { error: 'Not found.' });
        return send(200, m.data, m.type === 'image/jpeg' ? 'image/jpeg' : 'image/png'); // a restored backup may claim anything
      }
      if (req.method === 'GET') {
        const file = join(ROOT, PAGES[path] ?? path);
        const allowed = ['web', 'shared'].some(d => file.startsWith(join(ROOT, d) + sep));
        if (path === '/tv') return send(200, (await readFile(file, 'utf8')).replace('BUILD', BUILD), TYPES['.html']);
        if (path === '/') {
          const own = store.brand(), name = html(own.name ?? BASE_NAME), v = own.revision ?? 0;
          const mark = own.name && !own.logo ? `<img src="/brand/icon?${v}" alt="" class="mark"><span>${name}</span>` : `<img src="/brand/logo?${v}" alt="${name}">`;
          return send(200, (await readFile(file, 'utf8')).replaceAll('BRAND_MARK', () => mark).replaceAll('BRAND_NAME', () => name), TYPES['.html']);
        }
        if (allowed && TYPES[extname(file)]) return send(200, await readFile(file), TYPES[extname(file)]);
      }
      throw new Refused(404, { error: 'Not found.' });
    } catch (e) {
      if (e instanceof Refused) return send(e.status, e.body);
      if (e.code === 'ENOENT') return send(404, { error: 'Not found.' });
      console.error(e);
      if (res.headersSent) return res.destroy();
      send(500, { error: 'Something went wrong on the server.' });
    }
  });
  server.on('close', () => clearInterval(beat));
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.env.DATA_DIR ?? join(ROOT, 'data'), port = Number(process.env.PORT ?? 8090);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '.write-test'), ''); rmSync(join(dir, '.write-test'));
  } catch (e) {
    console.error(`Cannot write to the data folder ${dir} (${e.code}). On TrueNAS: give the user "apps" (number 568) the right to change the folder from the install text, then start the app again.`);
    process.exit(1);
  }
  // What a backup or restore left behind when the power failed. On the NAS temporary files lie in the data folder.
  for (const f of readdirSync(dir)) if (/^ratovista-[A-Za-z0-9]{6}$/.test(f)) rmSync(join(dir, f), { recursive: true, force: true });
  // Before the update touches anything. A failed copy alone must not keep the TV dark, so the start goes on and the log and the Test page say it.
  let copy = null, copyFailed = false;
  if (!process.argv.includes('--reset-login')) try { copy = backupBeforeUpdate(dir, VERSION); } catch (e) { copyFailed = true; console.error('No backup could be saved before the update.', e); }
  const store = openStore(join(dir, 'app.db'));
  if (process.argv.includes('--reset-login')) {
    store.resetLogin();
    store.close();
    console.log('The password is removed. Rates and settings are kept. Restart the app to get a new first-start code.');
  } else {
    const setupCode = newSetupCode();
    // Reachable on the local network, so TVs can connect. HOST=127.0.0.1 keeps it to this PC.
    // An end without this entry shows in the log as well.
    const last = store.audit({ kind: 'system' }).find(e => e.action.startsWith('app.'));
    if (copy || copyFailed) store.log({ who: 'server', action: 'backup.update', text: copy ? `Saved before the update as ${copy}.` : 'No usable copy could be saved before the update. Is the disk full?', data: { version: VERSION, saved: !!copy } });
    store.log({ who: 'server', action: 'app.start', text: last?.action === 'app.start' ? 'App started. It was not stopped properly before.' : 'App started.', data: { version: VERSION } });
    const stop = () => { store.log({ who: 'server', action: 'app.stop', text: 'App stopped.' }); store.close(); process.exit(); };
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(s, stop); // SIGHUP: the window was closed on Windows
    createApp(store, { setupCode, copyFile: join(dir, 'before-change.backup') }).on('error', e => {
      console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already used by another program. Close that program, then start Ratovista again.` : e);
      process.exitCode = 1;
      stop();
    }).listen(port, process.env.HOST ?? '0.0.0.0', () => {
      console.log(`Rates: http://localhost:${port}   TV: http://localhost:${port}/tv`);
      if (!store.user()) console.log(`First start. Your code: ${setupCode}`);
    });
  }
}
