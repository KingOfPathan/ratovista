// All saved designs, and the one being changed: look, greeting, order and timing. Saved by itself, on the TV only after Publish.
import { $, make, api, say, field, iconButton, inLanguage, stack, swatch } from './ui.js';
import { picker, posterName, readyMade, thumb } from './posters.js';
import { LANGUAGES } from '/shared/languages.js';
import { usedIn } from '/shared/schedule.js';
import { OCCASIONS, artOf } from '/shared/occasions.js';
import { COLOURS, MAX_SLIDES, PLAIN, FLAG_SHAPES, PALETTES, ROWS, SECONDS, TRANSITIONS, WATERMARK, WATERMARK_COLOURS, WATERMARK_LIMITS, HARD, contrast, watermarkHard } from '/shared/design.js';

const PAIRS = [['text', 'background'], ['text', 'band'], ['accent', 'background'], ['accent', 'band'], ['onAccent', 'accent']];

const TABS = { look: 'Look', screens: 'Screens', extras: 'Greeting and posters', mark: 'Watermark' };
let timer = 0, unsaved = null, tab = 'look', ownSet = null;
// Saves what was changed. False when it could not be saved, with the reason on the page.
export async function saveDesign() {
  clearTimeout(timer);
  if (!unsaved) return true;
  const { current, saved } = unsaved, sent = structuredClone(current.design);
  const r = await api('/api/designs/save', { id: current.id, design: sent });
  if (!r.ok) { say(r.data.error, true); return false; }
  if (JSON.stringify(sent) === JSON.stringify(current.design)) unsaved = null;
  if ($('msg').className) say(''); // the reason it could not be saved is gone
  saved(sent); return true;
}
// Order of the fields does not matter, and older designs lack some.
const sorted = x => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x);
const alike = (a, b) => JSON.stringify(sorted({ ...PLAIN, ...a })) === JSON.stringify(sorted({ ...PLAIN, ...b }));

const free = (name, designs) => { let x = name.slice(0, 36), i = 2; while (designs.some(d => d.design.name === x)) x = `${name.slice(0, 36)} ${i++}`; return x; };
export const forOccasion = (base, key, designs) => { const o = OCCASIONS[key]; return { ...structuredClone(base), name: free(o.name, designs), occasion: key, theme: o.theme, greeting: o.greeting, greetingSeconds: 8 }; };

function drawList({ current, designs, live, showingId, open, reload }) {
  const create = async design => {
    if (!await saveDesign()) return;
    const r = await api('/api/designs/save', { design });
    if (!r.ok) return say(r.data.error, true);
    await reload(r.data.id); say(`"${design.name}" is saved. It reaches the TV when you publish it or put it in the schedule.`); $('design-name').focus();
  };
  const planned = usedIn(live.schedule);
  const cards = designs.map(d => {
    const mine = d.id === current.id, design = mine ? current.design : d.design;
    const notes = [d.id === showingId ? 'On the TV now' : planned.includes(d.id) ? 'In the schedule' : '', planned.includes(d.id) && !alike(design, live.designs[d.id]) ? 'changes not published' : ''].filter(Boolean).join(', ');
    const b = make('button', { type: 'button', onclick: async () => { if (!mine && await saveDesign()) { say(''); open(d.id); } } }, swatch(design.theme),
      make('span', {}, design.name, ...(notes ? [make('small', { textContent: notes, className: d.id === showingId ? 'on' : '' })] : [])));
    b.setAttribute('aria-pressed', mine); return b;
  });
  const used = planned.includes(current.id);
  const remove = make('button', { type: 'button', className: 'danger', textContent: 'Delete design', disabled: used });
  remove.onclick = async () => {
    if (!confirm(`Delete the design "${current.design.name}"? This cannot be undone.`)) return;
    clearTimeout(timer); unsaved = null;
    const r = await api('/api/designs/remove', { id: current.id });
    if (!r.ok) return say(r.data.error, true);
    await reload(live.schedule.everyday.day); say('Design deleted.');
  };
  const add = Object.entries(OCCASIONS).map(([key, o]) => make('button', { type: 'button', id: `add-${key}`, onclick: () => create(forOccasion(current.design, key, designs)) },
    swatch(o.theme), make('span', {}, o.name, make('small', { textContent: o.when }))));
  return [make('h2', { textContent: 'My designs' }), make('div', { className: 'sets' }, ...cards),
    make('details', { id: 'new-design' }, make('summary', { textContent: 'New design from a ready-made occasion' }), make('div', { className: 'sets' }, ...add)),
    make('div', { className: 'group' }, make('button', { type: 'button', textContent: 'Copy this design', onclick: () => create({ ...structuredClone(current.design), name: free(`${current.design.name.slice(0, 30)} copy`, designs) }) }), remove, ...(used ? [make('span', { className: 'note', textContent: 'To delete it, take it out of the published schedule first.' })] : []))];
}

// Changes the open design from another page, then shows it here.
export function changeDesign(all, where, edit) { tab = where; edit(all.current.design); drawDesign(all); all.touched(); }

export function drawDesign(all) {
  const { current, boards, title, languages, published, pictures, palettes } = all, { design } = current;
  const box = {}, t = design.theme, cardsBox = make('div');
  const drawCards = () => cardsBox.replaceChildren(...drawList(all));
  const preview = jump => {
    unsaved = { current, saved: sent => { all.saved(current.id, sent); drawCards(); } };
    clearTimeout(timer); timer = setTimeout(saveDesign, 800);
    all.preview(jump);
  };
  all.touched = preview;
  const redraw = focus => { drawDesign(all); preview(); if (focus) $(focus)?.focus(); };
  const same = p => Object.keys(COLOURS).every(k => p.theme[k] === t[k]);

  const everySet = [...PALETTES, ...palettes];
  const chip = (p, i) => {
    const b = make('button', { type: 'button', id: `set-${i}`, onclick: () => { Object.assign(t, p.theme); ownSet = p.id ?? null; redraw(b.id); } }, swatch(p.theme), p.name);
    b.setAttribute('aria-pressed', same(p)); return b;
  };
  const chips = everySet.map(chip), mine = palettes.find(p => p.id === ownSet) ?? palettes.find(same);
  const setName = make('input', { id: 'set-name', maxLength: 40, autocomplete: 'off', value: mine?.name ?? '', placeholder: 'For example Our brand' });
  setName.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); keep(mine && setName.value.trim() === mine.name ? mine.id : undefined); } };
  const keep = async id => {
    const r = await api('/api/palettes/save', { id, name: setName.value, theme: t });
    if (!r.ok) { say(r.data.error, true); return setName.focus(); }
    const name = setName.value.trim(); ownSet = r.data.id;
    if (await saveDesign()) { await all.reload(current.id); say(`The colour set "${name}" is saved. Every design can use it.`); }
  };
  const drop = make('button', { type: 'button', className: 'danger', textContent: 'Delete set', onclick: async () => {
    if (!drop.dataset.sure) { drop.dataset.sure = 1; drop.textContent = 'Click again to delete'; return; }
    const r = await api('/api/palettes/remove', { id: mine.id });
    if (!r.ok) return say(r.data.error, true);
    ownSet = null; if (await saveDesign()) { await all.reload(current.id); say('Colour set deleted. Designs keep their colours.'); }
  } });
  const sets = make('div', {}, make('h3', { textContent: 'Ready-made' }), make('div', { className: 'sets' }, ...chips.slice(0, PALETTES.length)),
    make('h3', { textContent: 'My colour sets' }), palettes.length ? make('div', { className: 'sets' }, ...chips.slice(PALETTES.length)) : make('p', { className: 'note', textContent: 'Choose your colours below, give them a name, and they are kept here for every design.' }));
  const own = make('div', {}, field('Name for these colours', setName), make('div', { className: 'group' }, make('button', { type: 'button', textContent: 'Save as new set', onclick: () => keep() }),
    ...(mine ? [make('button', { type: 'button', textContent: `Update "${mine.name}"`, onclick: () => keep(mine.id) }), drop] : [])));
  // Drawn further down, but its warning depends on the colours too.
  let faint = () => {};
  const hard = make('p', { className: 'error' }); hard.setAttribute('role', 'status');
  const check = () => {
    const bad = PAIRS.filter(([a, b]) => contrast(t[a], t[b]) < HARD);
    faint();
    hard.textContent = bad.map(([a, b]) => `Hard to read from far away: "${COLOURS[a]}" on "${COLOURS[b]}".`).join(' ');
  };
  const colours = Object.entries(COLOURS).map(([k, name]) => {
    const i = make('input', { type: 'color', value: t[k] });
    i.oninput = () => { t[k] = i.value; check(); everySet.forEach((p, n) => chips[n].setAttribute('aria-pressed', same(p))); preview(); };
    box.theme ??= i; return field(name, i);
  });
  check();

  const choose = (key, options) => {
    const s = make('select', { onchange: () => { design[key] = s.value; preview(); } }, ...Object.entries(options).map(([value, textContent]) => make('option', { value, textContent })));
    s.value = design[key]; return box[key] = s;
  };

  // Shown tables first, in their order, then the hidden ones.
  const list = design.screens, hidden = boards.filter(b => !list.some(s => s.board === b.id));
  const total = make('p');
  const round = () => {
    const sum0 = list.reduce((sum, s) => sum + Math.ceil(boards.find(b => b.id === s.board).rows.length / s.rowsPerPage) * s.seconds, 0);
    const whole = sum0 + (design.occasion === 'none' ? 0 : design.greetingSeconds) + (design.slides ?? []).reduce((sum, x) => sum + x.seconds, 0);
    total.textContent = Number.isFinite(whole) && whole > 0 ? `One full round takes ${whole} seconds, with greeting and posters.` : '';
  };
  const row = (b, s, n) => {
    const name = title(b), show = make('input', { type: 'checkbox', id: `show-${b.id}`, checked: !!s, disabled: !!s && list.length === 1 });
    show.setAttribute('aria-label', `Show ${name} on the TV`);
    show.onchange = () => { if (s) list.splice(n, 1); else list.push({ board: b.id, rowsPerPage: 10, seconds: 5 }); redraw(show.id); };
    if (!s) return make('tr', {}, make('td', {}, show), make('td', { textContent: name }), make('td', { colSpan: 4, className: 'last', textContent: 'Not shown on the TV' }));
    const result = make('td', { className: 'last' });
    const count = () => { const p = Math.ceil(b.rows.length / s.rowsPerPage); result.textContent = !b.rows.length ? 'No rates, so not shown' : Number.isFinite(p) ? `${b.rows.length} rows, ${p} ${p === 1 ? 'screen' : 'screens'}` : ''; round(); };
    const number = (key, limits, label) => {
      const i = make('input', { type: 'number', min: limits.min, max: limits.max, step: 1, required: true, value: s[key] });
      i.setAttribute('aria-label', `${name}, ${label}`);
      i.oninput = () => { s[key] = i.valueAsNumber; count(); if (i.validity.valid) preview(); };
      box[key] ??= i; return i;
    };
    const arrow = (by, sign, way) => {
      const x = iconButton(sign, `Show ${name} ${way}`, { id: `screen-${b.id}-${by}`, disabled: !list[n + by] });
      x.onclick = () => { list.splice(n + by, 0, ...list.splice(n, 1)); redraw($(`screen-${b.id}-${by}`)?.id); const now = $(x.id); if (now.disabled) $(`screen-${b.id}-${-by}`).focus(); };
      return x;
    };
    const cells = [make('td', {}, show), make('td', { textContent: name }), make('td', {}, number('rowsPerPage', ROWS, 'rows on a screen')),
      make('td', {}, number('seconds', SECONDS, 'seconds per screen')), result, make('td', { className: 'tools' }, arrow(-1, 'up', 'earlier'), arrow(1, 'down', 'later'))];
    count(); return make('tr', {}, ...cells);
  };
  const table = make('table', {}, make('thead', {}, make('tr', {}, ...['Show', 'Table', 'Rows on a screen', 'Seconds', 'Result', 'Order'].map(x => make('th', { textContent: x })))),
    make('tbody', {}, ...list.map((s, n) => row(boards.find(b => b.id === s.board), s, n)), ...hidden.map(b => row(b))));
  stack(table); table.classList.add('screens');
  box.screens = table.querySelector('input');

  const nameBox = make('input', { id: 'design-name', value: design.name, required: true, maxLength: 40, autocomplete: 'off' });
  nameBox.oninput = () => { design.name = nameBox.value; preview(); };
  box.name = nameBox;
  const occasion = choose('occasion', { none: 'None', ...Object.fromEntries(Object.entries(OCCASIONS).map(([k, o]) => [k, o.name])) });
  occasion.onchange = () => { design.occasion = occasion.value; redraw(occasion.id); };
  occasion.id = 'occasion';
  const wishes = design.occasion === 'none' ? [] : languages.map(l => {
    const i = inLanguage(make('input', { value: design.greeting[l] ?? '', maxLength: 60, autocomplete: 'off' }), l);
    i.oninput = () => { design.greeting = { ...design.greeting, [l]: i.value }; preview(); };
    box.greeting ??= i; return field(`Greeting in ${LANGUAGES[l]}`, i);
  });
  const seconds = make('input', { type: 'number', min: SECONDS.min, max: SECONDS.max, step: 1, required: true, value: design.greetingSeconds || 8 });
  seconds.oninput = () => { design.greetingSeconds = seconds.valueAsNumber; round(); if (seconds.validity.valid) preview('greeting'); };
  box.greetingSeconds = seconds;
  const full = make('input', { type: 'checkbox', id: 'greeting-on', checked: !!design.greetingSeconds });
  full.onchange = () => { design.greetingSeconds = full.checked ? 8 : 0; redraw(full.id); if (full.checked) all.preview('greeting'); };
  const extra = design.occasion === 'none' ? [] : [make('label', { className: 'tick' }, full, 'Full greeting screen, once per round'),
    ...(design.greetingSeconds ? [field('Seconds for the greeting screen', seconds)] : [])];

  // Posters that are slides of their own.
  const slides = design.slides ??= [];
  const slide = (x, n) => {
    const name = posterName(x.poster, pictures), i = make('input', { type: 'number', min: SECONDS.min, max: SECONDS.max, step: 1, value: x.seconds });
    i.setAttribute('aria-label', `${name}, seconds`); i.oninput = () => { x.seconds = i.valueAsNumber; round(); if (i.validity.valid) preview(); };
    const move = (by, sign, way) => iconButton(sign, `Show ${name} ${way}`, { disabled: !slides[n + by], onclick: () => { slides.splice(n + by, 0, ...slides.splice(n, 1)); redraw(); } });
    return make('tr', {}, make('td', {}, thumb(x.poster, all.live0)), make('td', { textContent: name }), make('td', {}, i),
      make('td', { className: 'tools' }, move(-1, 'up', 'earlier'), move(1, 'down', 'later'), iconButton('remove', `Take ${name} out`, { onclick: () => { slides.splice(n, 1); redraw('add-slide'); } })));
  };
  const options = [...pictures.map(p => [p.id, p.name]), ...readyMade.map(id => [id, posterName(id, [])])];
  const more = make('details', {}, make('summary', { id: 'add-slide', textContent: 'Add a poster' }), picker(options, undefined, all.live0, id => {
    if (slides.length >= MAX_SLIDES) return say(`A design holds at most ${MAX_SLIDES} posters.`, true);
    slides.push({ poster: id, seconds: 8 }); redraw(); all.preview('poster');
  }));
  box.slides = more.querySelector('summary');

  const mark = drawWatermark({ design, boards, title, options, live: all.live0, logo: all.logo, preview, redraw, box });
  faint = mark.check; faint();
  const panes = {
    look: [make('div', { className: 'fields' }, field('Name of this design', nameBox)), make('h2', { textContent: 'Colours' }), sets, make('div', { className: 'colours' }, ...colours), hard, own,
      make('fieldset', { style: 'margin-top:20px' }, field('Flag shape', choose('flagShape', FLAG_SHAPES)), field('When the screen changes', choose('transition', TRANSITIONS)))],
    screens: [make('div', { className: 'wide' }, table), total],
    extras: [make('h2', { textContent: 'Greeting' }), make('div', { className: 'fields' }, field('Occasion artwork', occasion), ...wishes, ...extra),
      make('h2', { textContent: 'Posters as slides' }), make('p', { className: 'note', textContent: 'Shown one after another when all rates have been shown.' }),
      ...(slides.length ? [make('div', { className: 'wide' }, make('table', { className: 'slides' }, make('tbody', {}, ...slides.map(slide))))] : []), more],
    mark: [mark.part],
  };
  const parts = Object.entries(panes).map(([key, inside]) => { const p = make('div', { hidden: key !== tab }, ...inside); p.dataset.pane = key; return p; });
  const tabs = make('div', { className: 'tabs' }, ...Object.entries(TABS).map(([key, textContent]) => {
    const b = make('button', { type: 'button', id: `tab-${key}`, textContent, onclick: () => open(key) }); b.setAttribute('aria-pressed', key === tab); return b;
  }));
  const open = key => { tab = key; for (const p of parts) p.hidden = p.dataset.pane !== key; for (const b of tabs.children) b.setAttribute('aria-pressed', b.id === `tab-${key}`); };
  all.publish = async () => {
    say('Publishing'); clearTimeout(timer);
    const r = await api('/api/design/publish', { id: current.id, design });
    if (r.ok) { unsaved = null; return published(); }
    say(r.data.error, true);
    let at = box[r.data.key]; if (at?.validity?.valid) at = at.closest('[data-pane]').querySelector('input:invalid') ?? at; // two tables have the same settings
    if (at) { open(at.closest('[data-pane]').dataset.pane); at.focus(); }
  };
  round(); drawCards();
  $('design-view').replaceChildren(make('div', { className: 'card' }, cardsBox), make('div', { className: 'card' }, make('div', { className: 'bar' }, tabs), ...parts));
}

const SLIDERS = { strength: ['Strength', '%'], size: ['Size, 100 fits the screen', '%'], x: ['Left to right', '%'], y: ['Top to bottom', '%'], angle: ['Turn', '°'], rows: ['See-through rows', '%'] };
function drawWatermark({ design, boards, title, options, live, logo, preview, redraw, box }) {
  const m = design.watermark, warn = make('p', { className: 'error' }); warn.setAttribute('role', 'status');
  const screens = [...boards.map(b => [b.id, title(b)]), ['greeting', 'Greeting screen']];
  const on = make('input', { type: 'checkbox', id: 'mark-on', checked: !!m });
  on.onchange = () => { design.watermark = on.checked ? { ...WATERMARK, on: screens.map(s => s[0]) } : null; redraw(on.id); };
  box.watermark = on;
  const part = make('fieldset', { className: 'mark' }, make('label', { className: 'tick full' }, on, 'Show a picture behind the rates'));
  const check = () => {
    warn.textContent = !m ? '' : !m.picture && !logo ? 'There is no company logo yet. Add one in Settings, or choose a poster here.' :
      watermarkHard(design.theme, m.strength) ? 'This strength can make rates hard to read from far away. Lower it, or look at the TV before you keep it.' : '';
  };
  if (!m) return { part, check };

  const art = !!artOf(m.picture), pick = [[null, 'Company logo', 'No logo yet'], ...options];
  const cards = picker(pick, m.picture, live, id => { m.picture = id; if (!artOf(id) && m.colour === 'theme') m.colour = 'original'; redraw('mark-on'); });
  if (logo) cards.firstChild.replaceChild(thumb(logo, live), cards.firstChild.firstChild);
  if (m.picture && !pick.some(([id]) => id === m.picture)) cards.prepend(...picker([[m.picture, 'Your picture']], m.picture, live, () => {}).children);
  const sliders = Object.entries(SLIDERS).map(([key, [name, unit]]) => {
    const value = make('output'), i = make('input', { type: 'range', ...WATERMARK_LIMITS[key], step: 1 });
    const tell = () => { value.textContent = ` ${m[key]}${unit}`; };
    i.value = m[key]; tell();
    i.oninput = () => { m[key] = i.valueAsNumber; tell(); check(); preview(); };
    return make('label', {}, name, value, i);
  });
  const colour = make('select', { onchange: () => { m.colour = colour.value; preview(); } }, ...Object.entries(WATERMARK_COLOURS).filter(([k]) => art || k !== 'theme').map(([value, textContent]) => make('option', { value, textContent })));
  colour.value = m.colour;
  const repeat = make('input', { type: 'checkbox', checked: m.repeat, onchange: () => { m.repeat = repeat.checked; preview(); } });
  const where = screens.map(([id, name]) => {
    const i = make('input', { type: 'checkbox', checked: m.on.includes(id) });
    i.onchange = () => { m.on = i.checked ? [...m.on, id] : m.on.filter(x => x !== id); preview(id === 'greeting' && i.checked); };
    return make('label', { className: 'tick' }, i, name);
  });
  const words = make('input', { type: 'checkbox', checked: !!m.words, onchange: () => { m.words = words.checked; preview(); } });
  part.append(make('div', { className: 'full' }, cards), field('Colours', colour), ...sliders,
    make('label', { className: 'tick full' }, ...(art ? [words, 'With the greeting and company name'] : [repeat, 'Repeat over the whole screen'])), make('div', { className: 'full where' }, make('span', { textContent: 'Show on' }), ...where), warn);
  return { part, check };
}
