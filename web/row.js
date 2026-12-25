// The window for adding or changing one currency.
import { $, make, api, field, inLanguage } from './ui.js';
import { LANGUAGES, pick } from '/shared/languages.js';

const sendable = ({ id, code, flag, names }) => ({ id, code, flag, names });
export const saveRows = (board, rows, headings) => api('/api/rows', { board: board.id, rows: rows.map(sendable), headings });

export function editRow({ board, index, catalog, languages, done }) {
  const row = board.rows[index], win = $('row');
  const input = (value, max) => make('input', { value: value ?? '', required: true, maxLength: max, autocomplete: 'off' });
  const find = input(row ? row.code : '', 60);
  find.setAttribute('list', 'codes');
  const list = make('datalist', { id: 'codes' }, ...catalog.currencies.map(c => make('option', { value: c.code, label: c.names.en })));
  const names = languages.map(l => inLanguage(input(row?.names[l], 60), l));
  const flag = make('select', {}, make('option', { value: '', textContent: 'No flag' }), ...catalog.flags.map(f => make('option', { value: f.id, textContent: f.name })));
  flag.value = row?.flag ?? '';
  const picture = make('img', { alt: '' });
  const showFlag = () => { picture.hidden = !flag.value; if (flag.value) picture.src = `/web/flags/${flag.value}.svg`; };
  flag.onchange = showFlag; showFlag();
  const count = board.rows.length + (row ? 0 : 1);
  const place = make('input', { type: 'number', min: 1, max: count, value: (row ? index : board.rows.length) + 1, required: true });
  const wrong = make('p', { className: 'error' }); wrong.setAttribute('role', 'alert');

  // Picking a code, or typing an exact English name, fills in the rest.
  let filled = row?.code;
  const fill = () => {
    const text = find.value.trim().toLowerCase();
    const c = catalog.currencies.find(x => x.code.toLowerCase() === text || x.names.en.toLowerCase() === text);
    if (!c || c.code === filled) return;
    filled = find.value = c.code; languages.forEach((l, i) => { names[i].value = c.names[l] ?? ''; }); flag.value = c.flag; showFlag();
  };
  find.oninput = fill; find.onchange = fill;

  async function save(rows) {
    const r = await saveRows(board, rows);
    if (!r.ok) {
      wrong.textContent = r.data.error;
      ({ code: find, names: names[0], flag })[r.data.errors?.[0].key]?.focus();
      return;
    }
    win.close(); done();
  }
  const remove = make('button', { type: 'button', textContent: 'Remove from list', className: 'danger' });
  remove.onclick = () => {
    if (!remove.dataset.sure) { remove.dataset.sure = 1; remove.textContent = `Click again to remove ${row.code}`; return; }
    save(board.rows.filter(r => r !== row));
  };
  const form = make('form', {}, make('h2', { textContent: row ? `Change ${row.code}` : 'Add currency' }),
    field('Currency code or name', find, row ? 'A different code clears the rates of this row.' : 'For example USD or US Dollar'), list,
    ...languages.map((l, i) => field(`${LANGUAGES[l]} name`, names[i])),
    field('Flag', make('span', { className: 'pick' }, flag, picture)), field('Position in the list', place), wrong,
    make('div', { className: 'bar' }, make('button', { className: 'go', textContent: row ? 'Save' : 'Add' }),
      make('button', { type: 'button', textContent: 'Cancel', onclick: () => win.close() }), ...(row ? [remove] : [])));
  form.onsubmit = e => {
    e.preventDefault();
    const rows = board.rows.filter(r => r !== row);
    rows.splice(place.valueAsNumber - 1, 0, { id: row?.id, code: find.value, flag: flag.value, names: { ...(find.value === row?.code ? row.names : {}), ...Object.fromEntries(languages.map((l, i) => [l, names[i].value])) } });
    save(rows);
  };
  win.replaceChildren(form); win.showModal(); find.focus();
}

// One window with every name and heading of a board, side by side in both languages.
export function editNames({ board, languages, done }) {
  const win = $('row'), wrong = make('p', { className: 'error' }); wrong.setAttribute('role', 'alert');
  const title = { ...board.title }, labels = Object.fromEntries(board.columns.map(c => [c.key, { ...c.label }]));
  const rows = board.rows.map(r => ({ ...r, names: { ...r.names } }));
  const line = (what, texts) => make('tr', {}, make('th', { textContent: what }), ...languages.map(l => {
    const i = inLanguage(make('input', { value: texts[l] ?? '', maxLength: 60, autocomplete: 'off' }), l);
    i.placeholder = texts[l] ? '' : 'missing';
    i.setAttribute('aria-label', `${what}, ${LANGUAGES[l]}`);
    i.oninput = () => { texts[l] = i.value; };
    return make('td', {}, i);
  }));
  const form = make('form', {}, make('h2', { textContent: 'Names and headings' }),
    make('p', { textContent: 'An empty box shows the other language on the TV.' }),
    make('table', {}, make('tr', {}, make('th', { textContent: 'Text' }), ...languages.map(l => make('th', { textContent: LANGUAGES[l] }))),
      line('Heading', title), ...board.columns.map(c => line(pick(c.label, 'en').text, labels[c.key])), ...rows.map(r => line(r.code, r.names))),
    wrong, make('div', { className: 'bar' }, make('button', { className: 'go', textContent: 'Save' }),
      make('button', { type: 'button', textContent: 'Cancel', onclick: () => win.close() })));
  form.onsubmit = async e => {
    e.preventDefault();
    const r = await saveRows(board, rows, { title, labels });
    if (!r.ok) { wrong.textContent = r.data.error; return; }
    win.close(); done();
  };
  win.replaceChildren(form); win.showModal();
}
