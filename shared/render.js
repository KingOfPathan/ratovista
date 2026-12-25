// Draws a published show. Used by the TV and by the PC preview, so both look the same.
// Kept to older browser features on purpose: the TV stick may have an old web engine.
import { splitPages } from './pages.js';
import { textScale } from './design.js';
import { OCCASIONS, art, artOf, isOccasion } from './occasions.js';
import { complete, direction, pick } from './languages.js';

export function listPages(live) {
  const out = [];
  const d = live.design.design;
  if (!live.rates) return out;
  d.screens.forEach(screen => {
    const board = live.rates.boards.find(b => b.id === screen.board);
    if (!board) return;
    splitPages(board.rows, screen.rowsPerPage).forEach(rows =>
      out.push({ board, rows, rowsPerPage: screen.rowsPerPage, seconds: screen.seconds }));
  });
  if (out.length && d.greetingSeconds && isOccasion(d.occasion)) out.push({ greeting: true, seconds: d.greetingSeconds });
  if (out.length) (d.slides || []).forEach(s => out.push({ poster: s.poster, seconds: s.seconds }));
  return out;
}

function el(tag, cls, text, dir) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text; // always as text, never as HTML
  if (dir) e.dir = dir;
  return e;
}
function flag(row) {
  const cell = el('div', 'flag');
  if (/^[a-z]{2}$/.test(row.flag || '')) {
    const i = el('img'); i.alt = ''; i.src = '/web/flags/' + row.flag + '.svg'; cell.appendChild(i);
  }
  return cell;
}

const FILTERS = { grey: 'grayscale(1)', washed: 'contrast(.45) brightness(1.5)', white: 'brightness(0) invert(1)', black: 'brightness(0)' };
// A ready-made poster, in its own colours and with its own greeting. The design's version when the design is for that occasion.
function posterLive(live, key) {
  const d = live.design.design, o = OCCASIONS[key];
  const own = d.occasion === key ? { watermark: null } : { watermark: null, occasion: key, theme: o.theme, greeting: o.greeting };
  return Object.assign({}, live, { design: Object.assign({}, live.design, { design: Object.assign({}, d, own) }) });
}
function posterMark(live, m, key) {
  const d = live.design.design, box = el('div', 'watermark'), own = posterLive(live, key), t = m.colour === 'theme' ? d.theme : OCCASIONS[key].theme;
  own.design.design.theme = Object.assign({}, t, { background: d.theme.background });
  own.design.settings = Object.assign({}, live.design.settings, { logo: null });
  const p = drawPage(own, { greeting: true, bare: !m.words });
  p.style.left = d.width * (m.x - 50) / 100 + 'px'; p.style.top = d.height * (m.y - 50) / 100 + 'px';
  p.style.background = 'none'; p.style.transform = 'rotate(' + m.angle + 'deg) scale(' + m.size / 100 + ')';
  box.style.opacity = m.strength / 100;
  if (FILTERS[m.colour]) box.style.filter = FILTERS[m.colour];
  box.appendChild(p); return box;
}
function watermark(m, id, design) {
  const box = el('div', 'watermark'), w = design.width * m.size / 100, h = design.height * m.size / 100;
  box.style.opacity = m.strength / 100;
  if (FILTERS[m.colour]) box.style.filter = FILTERS[m.colour];
  const add = (x, y, width, height) => {
    const i = el('img'); i.alt = ''; i.src = '/media/' + id;
    i.style.cssText = 'left:' + (x - width / 2) + 'px;top:' + (y - height / 2) + 'px;width:' + width + 'px;height:' + height + 'px;transform:rotate(' + m.angle + 'deg)';
    box.appendChild(i);
  };
  const x = design.width * m.x / 100, y = design.height * m.y / 100;
  if (!m.repeat) { add(x, y, w, h); return box; }
  // Every second line is moved by half, starting from the chosen middle. Only what touches the screen is made.
  const dx = w * 1.2, dy = h * 0.8, reach = Math.max(w, h) / 2;
  for (let r = Math.floor((-reach - y) / dy); y + r * dy < design.height + reach; r++) {
    const from = x + (r % 2 ? dx / 2 : 0);
    for (let c = Math.ceil((-reach - from) / dx); from + c * dx < design.width + reach; c++) add(from + c * dx, y + r * dy, w, h);
  }
  return box;
}

export function drawPage(live, page) {
  if (page.poster && artOf(page.poster)) return drawPage(posterLive(live, artOf(page.poster)), { greeting: true });
  const design = live.design.design, settings = complete(live.design.settings), t = design.theme;
  const first = settings.languages[0], second = settings.languages[1];
  const way = lang => settings.directions[lang === first ? 0 : 1];
  // Falls back to another language when a translation is missing.
  const words = (cls, texts, lang) => { const w = pick(texts, lang, way(lang)); return el('div', cls, w.text, w.dir); };
  // Empty on purpose stays empty.
  const exact = (cls, texts, lang) => el('div', cls, (texts || {})[lang] || '', way(lang) === 'auto' ? direction(lang) : way(lang));
  const dressed = isOccasion(design.occasion);
  const s = el('div', 'screen flags-' + design.flagShape + (dressed ? ' dressed' : ''));
  s.style.width = design.width + 'px';
  s.style.height = design.height + 'px';
  for (const k in t) s.style.setProperty('--' + k, t[k]);

  const logo = cls => { const i = el('img', cls); i.alt = ''; i.src = '/media/' + settings.logo; return i; };
  const hasLogo = /^[0-9a-f]{64}$/.test(settings.logo || '');
  const mark = design.watermark, shown = mark && (mark.picture || settings.logo);
  const key = shown ? artOf(shown) : '';
  if (shown && !page.poster && (key || /^[0-9a-f]{64}$/.test(shown)) && mark.on.indexOf(page.greeting ? 'greeting' : page.board.id) >= 0) {
    s.insertBefore(key ? posterMark(live, mark, key) : watermark(mark, shown, design), s.firstChild);
    const c = [1, 3, 5].map(i => parseInt(t.band.slice(i, i + 2), 16));
    s.style.setProperty('--band', 'rgba(' + c.join(',') + ',' + (1 - mark.rows / 100) + ')');
  }
  const both = (parent, cls, texts) => {
    const a = words(cls, texts, first), b = words(cls + ' end', texts, second);
    parent.appendChild(a); if (b.textContent !== a.textContent) parent.appendChild(b); // not twice when a translation is missing
  };
  // The only HTML put in as such. It comes from our own file, never from what someone typed.
  const picture = (cls, big) => { const p = el('div', cls); p.innerHTML = art(design.occasion, big); s.appendChild(p); return p; };

  if (page.poster) {
    const i = el('img', 'slide'); i.alt = ''; i.src = '/media/' + page.poster;
    s.appendChild(i); return s;
  }
  if (page.greeting) {
    s.className += ' greeting';
    picture('scene', true);
    if (page.bare) return s;
    if (hasLogo) s.appendChild(logo('logo-big'));
    const wish = el('div', 'wish'), name = el('div', 'ground');
    both(wish, 'wish-text', design.greeting); both(name, 'ground-text', settings.company);
    s.appendChild(wish); s.appendChild(name);
    return s;
  }
  // The strip with the artwork takes some height from the rows.
  s.style.setProperty('--k', textScale(page.rowsPerPage) * (dressed ? 0.89 : 1));

  const top = el('div', 'top');
  settings.languages.forEach((l, i) => {
    const side = el('div', i ? 'side end' : 'side');
    side.appendChild(words('company', settings.company, l));
    side.appendChild(exact('tagline', settings.welcome, l)); // stored as "welcome" since the first version
    top.appendChild(side);
  });
  if (hasLogo) top.insertBefore(logo('logo-top'), top.lastChild);
  s.appendChild(top);

  // Flag, first language, half the rates, code, other half, second language, flag.
  const cols = page.board.columns, half = Math.floor(cols.length / 2);
  const grid = '110px minmax(0,1fr) ' + (half ? 'repeat(' + half + ',300px) ' : '') + '170px repeat(' +
    (cols.length - half) + ',300px) minmax(0,1fr) 110px';
  const line = (cls, cells) => {
    const r = el('div', 'line ' + cls); r.style.gridTemplateColumns = grid;
    cells.forEach(c => r.appendChild(c)); s.appendChild(r); return r;
  };
  const head = c => {
    const h = el('div', 'num');
    const a = words('', c.label, first), b = words('', c.label, second);
    h.appendChild(a); if (b.textContent !== a.textContent) h.appendChild(b); // not twice when a translation is missing
    return h;
  };
  line('head', [el('div'), words('name', page.board.title, first)]
    .concat(cols.slice(0, half).map(head), [el('div')], cols.slice(half).map(head),
      [words('name end', page.board.title, second), el('div')]));
  for (let i = 0; i < page.rowsPerPage; i++) {
    const row = page.rows[i];
    if (!row) { line('row empty', []); continue; }
    const num = c => el('div', 'num', row.values[c.key], 'ltr');
    line('row', [flag(row), words('name', row.names, first)]
      .concat(cols.slice(0, half).map(num), [el('div', 'code', row.code, 'ltr')], cols.slice(half).map(num),
        [words('name end', row.names, second), flag(row)]));
  }

  if (dressed) both(picture('strip', false), 'strip-text', design.greeting);
  const foot = el('div', 'foot');
  foot.appendChild(exact('', settings.notice, first));
  const time = new Date(live.rates.at).toLocaleString((first === 'en' ? 'en-GB' : first) + '-u-ca-gregory-nu-latn',
    { hourCycle: 'h23', timeZone: settings.timeZone, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  foot.appendChild(el('div', 'when', ((settings.updated[first] || '') + ' ' + time).trim(), way(first) === 'auto' ? direction(first) : way(first)));
  foot.appendChild(exact('end', settings.notice, second));
  s.appendChild(foot);
  return s;
}
