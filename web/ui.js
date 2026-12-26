// Small helpers shared by the PC pages.
import { direction } from '/shared/languages.js';

export const $ = id => document.getElementById(id);
export const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
export const say = (text, bad) => { $('msg').textContent = text; $('msg').className = bad ? 'error' : ''; };
export async function api(path, body) {
  let r;
  try {
    r = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json();
    if (r.status === 401 && !/\/(login|setup)$/.test(path)) dispatchEvent(new Event('logged-out'));
    return { ok: r.ok, data };
  } catch { return { ok: false, data: { error: 'No answer from the server, so it is not certain whether this was done. Check the connection, then look at the page again before you repeat it.' } }; }
}
export const field = (text, input, hint) => make('label', {}, text, input, ...(hint ? [make('small', { textContent: hint })] : []));
// On a narrow screen each row becomes a block, so every cell carries the heading of its column.
export function stack(table) {
  const [head, ...rows] = table.rows; table.classList.add('stack');
  for (const r of rows) [...r.cells].forEach((c, i) => { if (c.colSpan === 1) c.dataset.label = head.cells[i]?.textContent ?? ''; });
  return table;
}
export const inLanguage = (input, lang) => { input.lang = lang; input.dir = direction(lang); return input; };

// One set of icons, drawn as lines on 24 x 24.
const ICONS = {
  rates: 'M3 5h18v14H3zM3 10h18M12 10v9M3 14.5h18', design: 'M12 3a9 9 0 0 0 0 18c1.6 0 2-1.1 1.5-2.2-.6-1.3.3-2.6 1.8-2.6H17a4 4 0 0 0 4-4C21 6.800 17 3 12 3zM7.500 11h.01M10 7.500h.01M14.500 7.500h.01M17 11h.01',
  schedules: 'M4 6h16v14H4zM4 10.500h16M8 3.500v4M16 3.500v4M8 14.500h3M13.500 14.500h3', posters: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.500 9h.01', tvs: 'M3 5h18v12H3zM8 20.500h8',
  test: 'M4 4h16v16H4zM8 12l3 3 5-6', menu: 'M4 7h16M4 12h16M4 17h16', brand: 'M4 4h8l8 8-8 8-8-8zM8 8h.01', guide: 'M12 6.500C10 5 7 4.500 3 4.500v14c4 0 7 .5 9 2 2-1.500 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.500v14',
  settings: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4', audit: 'M6 3h9l4 4v14H6zM14.500 3v5H19M9 12h7M9 16h7', backup: 'M12 4v11M7.500 10.500L12 15l4.500-4.500M4 16v4h16v-4', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', remove: 'M6 6l12 12M18 6L6 18',
};
export function icon(name) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'icon'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', ICONS[name]); s.append(p); return s;
}
export const iconButton = (name, label, props = {}) => { const b = make('button', { type: 'button', title: label, ...props }, icon(name)); b.setAttribute('aria-label', label); return b; };
// A list to choose from. Options are [value, text].
export function select(options, value, change, props = {}) {
  const s = make('select', { onchange: () => change(s.value), ...props }, ...options.map(([v, textContent]) => make('option', { value: v, textContent })));
  s.value = value; return s;
}
export const swatch = theme => make('span', { className: 'swatch' }, ...['background', 'accent', 'text'].map(k => { const x = make('i'); x.style.background = theme[k]; return x; }));

const LIMIT = 2.6e6;
async function shrink(file, w, h, photo) {
  const pic = await createImageBitmap(file);
  for (let k = Math.min(1, w / pic.width, h / pic.height); ; k *= 0.8) {
    const c = make('canvas', { width: Math.max(1, Math.round(pic.width * k)), height: Math.max(1, Math.round(pic.height * k)) });
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, c.width, c.height);
    let data = c.toDataURL('image/png').split(',')[1];
    if (data.length > LIMIT && photo) {
      // JPEG has no see-through parts, they become white.
      g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      data = c.toDataURL('image/jpeg', 0.88).split(',')[1];
    }
    if (data.length <= LIMIT) return data;
  }
}
// Uploads the chosen file, made as small as the TV needs. Returns its id, or nothing after saying what is wrong. With a name it becomes a poster.
export async function upload(input, w, h, name) {
  const file = input.files[0];
  if (!file) return;
  let data;
  try { data = await shrink(file, w, h, !!name); } catch { return say('That file is not a picture. Choose a PNG, JPEG or WebP file.', true); }
  input.value = '';
  const r = await api(name ? '/api/pictures/add' : '/api/logo', { data, name });
  return r.ok ? r.data.id : say(r.data.error, true);
}
