import { $, make, api, say, icon, iconButton, stack } from './ui.js';
import { LANGUAGES, pick } from '/shared/languages.js';
import { editNames, editRow, saveRows } from './row.js';
import { drawSettings } from './settings.js';
import { changeDesign, drawDesign, forOccasion, saveDesign } from './design.js';
import { drawAudit } from './audit.js';
import { drawBrand } from './brand.js';
import { drawBackup, restore } from './backup.js';
import { drawGuide } from './guide.js';
import { drawTest } from './selftest.js';
import { drawPosters } from './posters.js';
import { drawSchedules } from './schedules.js';
import { assign, local, nextChange, showing, usedIn } from '/shared/schedule.js';
import { changes, forTv, unused } from '/shared/checks.js';
import { WATERMARK } from '/shared/design.js';
import { drawTvs, tvSummary } from './tvs.js';

const PAGES = { rates: ['Rates', 'Publish rates'], design: ['Design', 'Publish this design'], schedules: ['Schedules', 'Publish schedule'], posters: ['Posters'], tvs: ['TVs'], brand: ['Brand'], settings: ['Settings', 'Publish settings'], audit: ['Audit log'], backup: ['Backup'], test: ['Test'], guide: ['Guide'] };
const START = location.hash.slice(1), NAME = document.title;
let plan, peek = null, poster = null, page = {};
let state, settings, current, view = Object.hasOwn(PAGES, START.split('/')[0]) ? START.split('/')[0] : 'rates', tab = 0, ready = false, saveTimer, saving = null, edits = 0, saved = 0, wrong = new Set(), loaded, publishing = null;

const word = texts => pick(texts, settings.languages[0]).text;
const values = () => Object.fromEntries(state.boards.map(b => [b.id, Object.fromEntries(b.rows.map(r => [r.id, r.values]))]));
const lastRow = (b, r) => state.live.rates?.boards.find(x => x.id === b.id)?.rows.find(x => x.id === r.id);

const zone = () => state.live.design.settings.timeZone;
const showingNow = () => showing(state.live.design.schedule, new Date(), zone()).id;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const nameOf = id => state.designs.find(d => d.id === id)?.design.name ?? state.live.design.designs[id]?.name ?? '';

function preview(jump) {
  hint();
  if (!ready) return;
  // Only the open page shows its changes, because its button publishes only those. The rest is as on the TV.
  const { live } = state, typed = view === 'rates' || !live.rates, published = live.design.designs, now = published[showingNow()];
  const chosen = view === 'design' ? current.design : view === 'schedules' && peek ? published[peek] ?? state.designs.find(d => d.id === peek)?.design ?? now
    : view === 'posters' && poster ? { ...now, slides: [{ poster, seconds: 600 }] } : now;
  $('preview-title').textContent = view === 'schedules' && peek ? `Preview: ${chosen.name}` : view === 'design' ? `Preview: ${chosen.name}` : 'Preview';
  $('preview').contentWindow.postMessage({ ...live, jump: typeof jump === 'string' ? jump : '',
    design: { ...live.design, ...(view === 'settings' && { settings }), design: chosen, schedule: null },
    rates: typed ? { id: 0, at: new Date().toISOString(), boards: forTv(state.boards) } : live.rates }, location.origin);
}
// What the button on this page will do, and what the TV shows meanwhile.
function hint() {
  const { schedule } = state.live.design, next = nextChange(schedule, new Date(), zone()), today = local(new Date(), zone()).date;
  $('now').textContent = `By the schedule now: ${nameOf(showingNow())}.` + (next ? ` From ${next.date === today ? '' : `${new Date(next.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })}, `}${next.time}: ${nameOf(next.id)}.` : '');
  $('unused').hidden = !unused(state.boards[tab]);
  $('from-tv').hidden = view !== 'rates' || !state.boards.some(b => b.rows.some(r => { const tv = lastRow(b, r); return tv && b.columns.some(c => tv.values[c.key] !== r.values[c.key]); }));
  const changed = changes(state.boards, state.live.rates?.boards);
  $('hint').textContent = {
    rates: () => (changed ? `${changed} ${changed === 1 ? 'change is' : 'changes are'} not on the TV yet.` : 'The TV has these rates.'),
    design: () => (usedIn(schedule).includes(current.id) ? 'Updates this design wherever the schedule uses it.' : `Becomes the main design, in place of "${nameOf(schedule.everyday.day)}". For certain days only, use Schedules.`),
    schedules: () => (same(plan, schedule) ? 'The TV has this schedule.' : 'You have changes that are not on the TV yet.'),
  }[view]?.() ?? '';
}
function edited() {
  $('confirm').hidden = true; // the warnings no longer match what is typed
  preview();
  edits++;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveDraft, 600);
}
// Only what was typed here. A page that was merely open must not bring back older rates.
// Edits are counted, so one made while saving is saved too, and everybody waits for the same save.
function saveDraft() {
  clearTimeout(saveTimer);
  if (!saving && edits === saved) return true;
  return saving ??= (async () => {
    try {
      while (edits !== saved) {
        await publishing; // it changes the mark
        const now = edits, r = await api('/api/rates/draft', { values: values(), base: state.mark });
        if (!r.ok) { say(r.data.error, true); return false; }
        saved = now; state.mark = r.data.mark;
      }
      return true;
    } finally { saving = null; }
  })();
}
// Typed rates are saved first, because changing the list reloads the page's data.
const listChanged = async () => { await load(); say('List saved. It reaches the TV when you publish the rates.'); };
async function openRow(index) {
  if (await saveDraft()) editRow({ board: state.boards[tab], index, catalog: state.catalog, languages: settings.languages, done: listChanged });
}
async function openNames() {
  if (await saveDraft()) editNames({ board: state.boards[tab], languages: settings.languages, done: listChanged });
}
async function move(index, by) {
  if (!await saveDraft()) return;
  const b = state.boards[tab], rows = [...b.rows], [r] = rows.splice(index, 1);
  rows.splice(index + by, 0, r);
  const saved = await saveRows(b, rows);
  if (!saved.ok) return say(saved.data.error, true);
  await listChanged();
  const now = $(`move-${r.id}-${by}`); (now.disabled ? $(`move-${r.id}-${-by}`) : now).focus();
}
function drawTable() {
  $('tabs').replaceChildren(...state.boards.map((b, i) => {
    const t = make('button', { textContent: word(b.title), onclick: () => { tab = i; drawTable(); hint(); } });
    t.setAttribute('aria-pressed', i === tab); return t;
  }));
  const b = state.boards[tab];
  $('names').textContent = 'Names and headings' + settings.languages.map(l => {
    const n = [b.title, ...b.columns.map(c => c.label), ...b.rows.map(r => r.names)].filter(t => !t[l]).length;
    return n ? ` (${n} without ${LANGUAGES[l]})` : '';
  }).join('');
  const head = make('tr', {}, make('th', { textContent: 'Flag' }), make('th', { textContent: 'Name' }), make('th', { textContent: 'Code' }),
    ...b.columns.map(c => make('th', { textContent: word(c.label) })), make('th', { textContent: 'On the TV now' }), make('th', { textContent: 'List' }));
  const rows = b.rows.map((r, n) => {
    const arrow = (by, sign, way) => {
      const x = iconButton(sign, `Move ${word(r.names)} ${way}`, { id: `move-${r.id}-${by}`, disabled: !b.rows[n + by], onclick: () => move(n, by) }); return x;
    };
    const change = make('button', { textContent: 'Edit', onclick: () => openRow(n) });
    change.setAttribute('aria-label', `Edit ${word(r.names)}`);
    const last = lastRow(b, r);
    return make('tr', {}, make('td', {}, ...(r.flag ? [make('img', { src: `/web/flags/${r.flag}.svg`, alt: '' })] : [])),
      make('td', { textContent: word(r.names) }), make('td', { className: 'code', textContent: r.code }),
      ...b.columns.map(c => {
        const mark = i => i.classList.toggle('changed', !!last && last.values[c.key] !== i.value);
        const i = make('input', { value: r.values[c.key], inputMode: 'decimal', enterKeyHint: 'next', autocomplete: 'off' });
        i.id = `v-${b.id}-${r.id}-${c.key}`;
        i.setAttribute('aria-label', `${word(r.names)}, ${word(c.label)}`);
        if (wrong.has(i.id)) i.setAttribute('aria-invalid', 'true');
        i.oninput = () => { r.values[c.key] = i.value; i.removeAttribute('aria-invalid'); wrong.delete(i.id); mark(i); edited(); };
        i.onkeydown = e => {
          if (e.key !== 'Enter') return;
          const all = [...$('table').querySelectorAll('input')]; all[all.indexOf(i) + 1]?.focus();
        };
        i.onfocus = () => i.select();
        mark(i); return make('td', {}, i);
      }), make('td', { className: 'last', textContent: last ? b.columns.map(c => last.values[c.key]).join('   ') : 'not yet' }),
      make('td', { className: 'tools' }, arrow(-1, 'up', 'up'), arrow(1, 'down', 'down'), change));
  });
  $('table').replaceChildren(stack(make('table', { className: 'rates' }, make('thead', {}, head), make('tbody', {}, ...rows))));
}
function drawHistory() {
  $('history').replaceChildren(...state.history.map((h, i) => make('li', {},
    make('span', { textContent: new Date(h.at).toLocaleString() }),
    make('span', {}, ...(i ? [] : ['On the TV ']), make('button', { textContent: 'Fill in', onclick: () => fillIn(h) })))));
}
// No typing meanwhile, it would be replaced.
async function fillIn(h) {
  $('table').inert = true;
  try { await fillNow(h); } finally { $('table').inert = false; }
}
async function fillNow(h) {
  if (!await saveDraft()) return;
  const r = await api('/api/rates/load', { id: h.id, base: state.mark });
  if (!r.ok) return say(r.data.error, true);
  await load();
  say(`${h.id === 'tv' ? 'The rates on the TV' : `Rates from ${new Date(h.at).toLocaleString()}`} are filled in. Check them, then publish.` +
    (r.data.missing.length ? ` Not in that version, so left as they were: ${r.data.missing.join(', ')}.` : ''));
}
const pickDesign = id => structuredClone(state.designs.find(d => d.id === id) ?? state.designs.find(d => d.id === state.onTv));
// The schedule being changed is kept. What was published elsewhere meanwhile is taken over, and deleted designs are dropped.
function refreshPlan(before) {
  const published = state.live.design.schedule, there = id => state.designs.some(d => d.id === id);
  if (!plan || same(plan, before)) { plan = structuredClone(published); return; }
  if (published.everyday.day !== before?.everyday.day) plan.everyday.day = published.everyday.day;
  plan.dates = plan.dates.filter(d => there(d.day));
  for (const x of [plan.everyday, ...plan.dates]) if (!there(x.night)) x.night = null;
  if (!there(plan.everyday.day)) plan.everyday.day = published.everyday.day;
}
async function fetchState() {
  let r, at;
  // What was typed is saved first, or the answer would replace it. Typed meanwhile: ask again, even if that is saved by now.
  do { if (!await saveDraft()) return false; at = edits; r = await api('/api/state'); } while (r.ok && edits !== at);
  const before = state?.live.design.schedule;
  if (r.ok) { state = r.data; loaded ??= state.version; refreshPlan(before); if (settings) drawTable(); } else say(r.data.error, true);
  return r.ok;
}
async function load() {
  if (!await fetchState()) return;
  $('confirm').hidden = true;
  settings ??= state.settings; current ??= pickDesign(state.onTv);
  $('app').hidden = false; $('login-page').hidden = true; show(view); drawTable(); drawHistory(); preview(); status();
}
async function published() {
  await load();
  say(state.tvs.some(t => t.online) ? 'Published and sent to the TV. The top of the page says when the TV shows it.' : 'Published. No TV is connected, it will show when one connects.');
  if (view === 'design' && showingNow() !== current.id) say(`Published. The schedule has "${nameOf(showingNow())}" on the TV now, so this design comes on at its own time.`);
  setTimeout(status, 1500);
}
async function send(path, body) {
  // Exactly what was there at the click goes to the TV. Whatever is typed after it needs another click.
  const at = edits, typedOn = () => edits !== at && (say('You typed something meanwhile, so nothing was published. Look at the rates and press Publish rates again.', true), true);
  $('confirm').hidden = true; say('Publishing');
  if (!await saveDraft() || typedOn()) return; // saved first, or the last typing is lost when publishing is refused
  // At the question below, the mark stays the one the question was about.
  const base = body.base ?? state.mark, r = await (publishing = api(path, { ...body, base }).then(x => { if (x.ok) state.mark = x.data.mark; return x; })); publishing = null;
  if (r.ok) { wrong.clear(); return published(); }
  if (r.data.confirm) {
    if (typedOn()) return;
    say('');
    $('confirm').replaceChildren(make('strong', { textContent: 'Please check before publishing' }),
      make('ul', {}, ...r.data.warnings.map(w => make('li', { textContent: w.message }))),
      make('button', { textContent: 'These are correct, publish', onclick: () => send(path, { ...body, base, confirmed: r.data.confirm }) }),
      make('button', { textContent: 'Go back', onclick: () => { $('confirm').hidden = true; } }));
    $('confirm').hidden = false; $('confirm').querySelector('button:last-child').focus();
    return;
  }
  const errors = r.data.errors ?? [], more = errors.length - 3; // the fields are marked, and a long list would cover a phone
  say([r.data.error, ...errors.slice(0, 3).map(e => e.message), ...(more > 0 ? [`And ${more} more, all marked.`] : [])].join(' '), true);
  const first = r.data.errors?.[0];
  if (first) {
    wrong = new Set(errors.map(e => `v-${e.boardId}-${e.rowId}-${e.key}`));
    tab = Math.max(0, state.boards.findIndex(b => b.id === first.boardId)); drawTable(); hint();
    $(`v-${first.boardId}-${first.rowId}-${first.key}`)?.focus();
  }
}
async function status() {
  if ($('app').hidden) return;
  const mark = state?.mark, r = await api('/api/status');
  $('tv').textContent = r.ok ? tvSummary(r.data) : 'Server not answering';
  if (r.ok) drawTvs(r.data, status);
  if (!r.ok || !state) return;
  // Changed on another page or by an update: show that, instead of old rates. Never while something is typed or open here.
  if (view === 'rates' && !saving && !publishing && edits === saved && state.mark === mark && !$('row').open) {
    if (r.data.version !== loaded) return location.reload();
    if (r.data.mark !== mark) { await load(); return say('The rates were changed on another page. These are the newest.'); }
  }
  hint();
}
const designPage = () => page = { current, designs: state.designs, live: state.live.design, live0: { ...state.live, design: { ...state.live.design, design: current.design } }, showingId: showingNow(), pictures: state.pictures, palettes: state.palettes,
  boards: state.live.rates?.boards ?? forTv(state.boards), title: b => word(b.title), languages: settings.languages, logo: state.live.design.settings.logo, preview, published,
  saved: (id, design) => { state.designs.find(d => d.id === id).design = design; },
  open: id => { current = pickDesign(id); show(view); preview('greeting'); },
  reload: async id => { if (await fetchState()) { current = pickDesign(id); show(view); preview('greeting'); } } };
// A poster is put into the design that is open under Design.
const usePoster = (where, edit, done) => { show('design'); changeDesign(page, where, edit); preview(where === 'extras' ? 'poster' : ''); say(`${done} the design "${current.design.name}". It reaches the TV when you publish.`); };
const schedulesPage = () => drawSchedules({ plan, designs: state.designs, timeZone: zone(), changed: hint, look: id => { peek = id; preview('greeting'); }, redraw: schedulesPage,
  occasion: async key => {
    const has = state.designs.find(d => d.design.occasion === key);
    if (has) return has.id;
    const base = state.designs.find(d => d.id === plan.everyday.day).design, r = await api('/api/designs/save', { design: forOccasion(base, key, state.designs) });
    if (!r.ok) return say(r.data.error, true);
    return await fetchState() ? r.data.id : undefined;
  },
  // By now the plan may be another object, so it is looked up here.
  place: x => { plan.dates = assign(plan.dates, x.from, x.to, x); hint(); schedulesPage(); } });
const VIEWS = {
  audit: () => drawAudit(zone()),
  backup: () => drawBackup(state.undo, state.saved),
  brand: () => { if (!$('brand-view').firstChild) drawBrand(state.brand); },
  design: () => drawDesign(designPage()),
  guide: () => { if (!$('guide-view').firstChild) drawGuide(...START.split('/').slice(1)); },
  schedules: schedulesPage,
  test: () => { if (!$('test-view').firstChild) drawTest(); },
  posters: () => drawPosters({ pictures: state.pictures, live: { ...state.live, design: { ...state.live.design, design: state.live.design.designs[showingNow()] } },
    look: id => { poster = id; preview('poster'); }, reload: async () => { if (await fetchState()) show('posters'); },
    asSlide: id => usePoster('extras', d => { (d.slides ??= []).unshift({ poster: id, seconds: 8 }); }, 'Added as a slide to'),
    asWatermark: id => usePoster('mark', d => { d.watermark = { ...WATERMARK, on: [...state.boards.map(b => b.id), 'greeting'], ...d.watermark, picture: id, colour: 'original' }; }, 'Put behind the rates of') }),
  settings: () => { if (!$('settings-view').firstChild) drawSettings({ version: state.version, settings, preview, published, languageChanged: drawTable }); },
};
// On a phone the pages are behind one button.
const openMenu = on => $('menu').setAttribute('aria-expanded', on);
function show(name) {
  if (name !== view) { peek = poster = null; scrollTo(0, 0); }
  openMenu(false);
  view = name;
  for (const b of $('views').children) if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  for (const p of Object.keys(PAGES)) $(`${p}-view`).hidden = p !== view;
  $('title').textContent = PAGES[view][0]; document.title = `${PAGES[view][0]}, ${NAME}`; $('rates-side').hidden = view !== 'rates'; if (view !== 'rates') $('confirm').hidden = true;
  document.querySelector('main').dataset.view = view;
  document.querySelector('main').classList.toggle('alone', ['audit', 'backup', 'brand', 'test', 'guide'].includes(view)); // no preview there
  $('publish').hidden = !PAGES[view][1]; $('publish').textContent = PAGES[view][1] ?? '';
  history.replaceState(null, '', `#${view}`);
  VIEWS[view]?.();
}
async function publishSchedule() {
  say('Publishing');
  const r = await api('/api/schedule/publish', { schedule: plan });
  if (!r.ok) return say(r.data.error, true);
  plan = null; await published();
}

async function askLogin() {
  const r = await api('/api/session');
  if (r.ok && r.data.loggedIn) return load();
  const first = r.ok && r.data.needsSetup;
  $('app').hidden = true; $('login-page').hidden = false; document.title = `Log in, ${NAME}`; $('row').close();
  $('code-field').hidden = $('again-field').hidden = !first;
  $('password').autocomplete = first ? 'new-password' : 'current-password';
  $('login-help').textContent = !r.ok ? r.data.error : first ? 'Type the code from the server window, then choose a password of at least 10 characters.' : 'Log in to change the rates.';
  $('login').querySelector('button').textContent = first ? 'Set password' : 'Log in';
  $('login').onsubmit = async e => {
    e.preventDefault();
    if (first && $('password').value !== $('again').value) return $('login-msg').textContent = 'The two passwords are not the same.';
    const done = await api(first ? '/api/setup' : '/api/login', { code: $('code').value, password: $('password').value, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    $('login-msg').textContent = done.ok ? '' : done.data.error;
    if (!done.ok) return;
    $('login').reset(); say(''); load();
  };
  $('move').hidden = !first;
  $('move-go').onclick = async () => {
    const file = $('move-file').files[0], msg = $('login-msg');
    if (!file || !$('code').value) return msg.textContent = 'Type the first-start code and choose the backup file.';
    $('move-go').disabled = true; msg.textContent = 'Restoring';
    const done = await restore('/api/setup/restore', file, { 'X-Setup-Code': $('code').value.replace(/[^\w-]/g, '') });
    $('move-go').disabled = false;
    if (done.ok) { await askLogin(); msg.textContent = ''; $('login-help').textContent = 'Everything is restored. Log in with your old password.'; } else msg.textContent = done.data.error;
  };
  $(first ? 'code' : 'password').focus();
}
addEventListener('logged-out', askLogin);
$('logout').onclick = async () => { if (await saveDraft() && await saveDesign() && (await api('/api/logout', {})).ok) location.reload(); };
$('views').replaceChildren(...Object.entries(PAGES).map(([key, [name]]) => { const b = make('button', { type: 'button', onclick: async () => { if (view === 'design' && !await saveDesign()) return; say(''); show(key); preview(); } }, icon(key), name); b.dataset.view = key; return b; }));
$('menu').append(icon('menu'), 'Menu'); $('menu').onclick = () => openMenu($('menu').getAttribute('aria-expanded') !== 'true');
addEventListener('click', e => { if (!$('side').contains(e.target)) openMenu(false); });
addEventListener('keydown', e => { if (e.key === 'Escape') openMenu(false); });
$('names').onclick = openNames;
$('from-tv').onclick = () => { if (confirm('Replace what is typed here with the rates that are on the TV now? Nothing is published by this.')) fillIn({ ...state.live.rates, id: 'tv' }); };
$('add').append(icon('plus'), 'Add currency'); $('add').onclick = () => openRow(-1);
$('publish').onclick = () => ({ rates: () => send('/api/rates/publish', { values: values() }), design: () => page.publish(), schedules: publishSchedule, settings: () => $('settings').requestSubmit() })[view]();
addEventListener('message', e => {
  if (e.origin === location.origin && e.source === $('preview').contentWindow && e.data === 'preview-ready') { ready = true; if (state) preview(); }
});
$('preview').src = '/tv?preview'; // only now, because it says once that it is ready
setInterval(status, 5000);
askLogin();
