import { listPages, drawPage } from '/shared/render.js';
import { showing } from '/shared/schedule.js';

const stage = document.getElementById('stage'), wait = document.getElementById('wait');
const preview = location.search === '?preview';
let live = null, view = null, shownId = null, pages = [], at = 0, timer = 0, ahead = 0, kept = [];

// The design for this moment. The clock follows the server while there is one. A TV that starts without a network may think it is years ago,
// so the time never goes behind the last content it received.
function choose() {
  const d = live.design;
  view = live; shownId = null;
  if (!d.schedule) return;
  shownId = showing(d.schedule, new Date(Math.max(Date.now() + ahead, Date.parse(live.now))), d.settings.timeZone).id;
  view = Object.assign({}, live, { design: Object.assign({}, d, { design: d.designs[shownId] }) });
}
function turn() {
  if (!live) return;
  const before = shownId;
  choose();
  if (shownId === before) return;
  pages = listPages(view); at = 0; show();
}

function fit() {
  if (!live) return;
  // Measured once, before the stage grows: the web engine of a TV zooms out for wide content, and innerWidth changes with it (T-016).
  const w = innerWidth, h = innerHeight;
  const d = view.design.design, k = Math.min(w / d.width, h / d.height);
  stage.style.width = d.width + 'px'; stage.style.height = d.height + 'px';
  stage.style.transform = 'translate(' + (w - d.width * k) / 2 + 'px,' + (h - d.height * k) / 2 + 'px) scale(' + k + ')';
}
function show(atOnce) {
  clearTimeout(timer);
  wait.hidden = pages.length > 0;
  if (!pages.length) { stage.textContent = ''; return; }
  const page = pages[at], next = drawPage(view, page);
  if (atOnce) stage.textContent = ''; // the preview follows every change without a fade
  const old = stage.lastElementChild;
  if (old && view.design.design.transition === 'fade') next.className += ' fade';
  stage.appendChild(next);
  // Removed after the fade, so there is never a black gap.
  if (old) setTimeout(() => { while (stage.firstElementChild !== next && next.parentNode) stage.firstElementChild.remove(); }, 700);
  if (pages.length > 1) timer = setTimeout(() => { at = (at + 1) % pages.length; show(); }, page.seconds * 1000);
}
// Loads every picture first, so the screen never changes to a half-loaded one. A missing picture does not hold up the rates.
function pictures(next) {
  const urls = {}; kept = [];
  if (next.rates) next.rates.boards.forEach(b => b.rows.forEach(r => { if (r.flag) urls['/web/flags/' + r.flag + '.svg'] = 1; }));
  if (next.design.settings.logo) urls['/media/' + next.design.settings.logo] = 1;
  (JSON.stringify([next.design.designs, next.design.design]).match(/[0-9a-f]{64}/g) || []).forEach(id => { urls['/media/' + id] = 1; }); // posters and watermarks of every design in the schedule
  // Held on to, because a browser forgets pictures that are not on screen, and cannot fetch them again without the server.
  const all = Object.keys(urls).map(u => new Promise(done => { const i = new Image(); kept.push(i); i.onload = i.onerror = done; i.src = u; }));
  return Promise.race([Promise.all(all), new Promise(done => setTimeout(done, 5000))]);
}
function receive(next) {
  const same = live && live.design.id === next.design.id && (live.rates && live.rates.id) === (next.rates && next.rates.id);
  if (same && !preview) return; // a reconnect with nothing new must not restart the rotation
  live = next; choose(); pages = listPages(view);
  if (at >= pages.length) at = 0;
  if (next.jump) at = Math.max(0, pages.findIndex(p => p[next.jump])); // the preview was asked to show it
  fit(); show(preview);
}

// --- Connection to the server. The last content is kept on the TV and shown at once after a restart.
const inApp = navigator.userAgent.indexOf('RatovistaTV') >= 0;
let newest = 0, told = true, reloading = false;
function read() { try { return JSON.parse(localStorage.getItem('live')); } catch (e) { return null; } }
function keep(next) { try { localStorage.setItem('live', JSON.stringify(next)); } catch (e) { /* full or blocked: only the offline start is lost */ } }

async function arrived(next) {
  // The server has newer page files. The content is shown first, and the pause prevents a loop if they cannot be fetched yet.
  if (next.build !== document.documentElement.getAttribute('data-build') && !reloading) {
    reloading = true; setTimeout(() => location.reload(), 20000);
  }
  ahead = Date.parse(next.now) - Date.now();
  const mine = ++newest;
  await pictures(next);
  if (mine !== newest) return; // something newer came in meanwhile
  receive(next); keep(next);
  tell();
}
// Repeated by watch() until the server has it.
async function tell() {
  if (!inApp || !live || !live.rates) return;
  told = false;
  const rates = live.rates.id, design = live.design.id;
  try {
    const r = await fetch('/api/tv/showing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rates, design }) });
    if (r.ok && live.rates.id === rates && live.design.id === design) told = true;
  } catch (e) { /* tried again later */ }
}
let source, heard = 0;
function connect() {
  if (source) source.close();
  heard = Date.now();
  source = new EventSource('/api/live');
  source.onmessage = e => { heard = Date.now(); arrived(JSON.parse(e.data)); };
  source.addEventListener('alive', () => { heard = Date.now(); });
  // The app takes this as the order to fetch and install its new version.
  source.addEventListener('update', () => { if (inApp) location.href = 'ratovista://update'; });
  source.addEventListener('test', tell); // the Test page asks what is on the screen now
  source.addEventListener('identify', e => {
    const box = document.createElement('div'); box.id = 'identify'; box.textContent = JSON.parse(e.data);
    document.body.appendChild(box); setTimeout(() => box.remove(), 8000);
  });
}
// A browser gives up for good after some errors, and does not notice a connection that died silently. So we check ourselves.
async function watch() {
  if (source.readyState === 1 && Math.abs(Date.now() - heard) < 40000) { if (!told) tell(); return; }
  // Given up before the next try. A VPN that swallows everything would otherwise leave them all open, and a browser allows only six (T-029).
  const stop = new AbortController(), late = setTimeout(() => stop.abort(), 4000);
  try {
    const r = await fetch('/api/tv/me', { cache: 'no-store', signal: stop.signal });
    if (r.status === 401) {
      if (inApp) location.href = 'ratovista://unpaired';
      else if (!live) wait.textContent = 'Log in on the PC page first, then reload this page.';
      return;
    }
  } catch (e) { return; } // server away: keep showing, try again later
  finally { clearTimeout(late); }
  connect();
}

addEventListener('resize', fit);
if (preview) {
  addEventListener('message', e => { if (e.origin === location.origin && e.source === parent) receive(e.data); });
  parent.postMessage('preview-ready', location.origin);
} else {
  const last = read();
  if (last && inApp) receive(last);
  connect();
  setInterval(watch, 5000);
  setInterval(turn, 2000);
}
