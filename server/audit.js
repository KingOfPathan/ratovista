// Turns "before and after" into a list a person can read, and the log into a file for Excel.
import { local } from '../shared/schedule.js';
import { ACTIONS } from '../shared/audit.js';

const word = names => names?.en || Object.values(names ?? {}).find(Boolean) || '';
const spoken = key => (/^\d+$/.test(key) ? String(Number(key) + 1) : key.replace(/([A-Z])/g, ' $1').toLowerCase());
const leaves = (v, path = [], out = {}) => {
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) leaves(x, [...path, spoken(k)], out);
  else { const name = path.join(', '); out[name.charAt(0).toUpperCase() + name.slice(1)] = v === null || v === undefined ? '' : String(v); }
  return out;
};
export function diff(before, after) {
  const a = leaves(before), b = leaves(after), show = v => (/^[0-9a-f]{64}$/.test(v) ? `picture ${v.slice(0, 12)}` : v ?? '');
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => (a[k] ?? '') !== (b[k] ?? '')).map(item => ({ item, from: show(a[item]), to: show(b[item]) }));
}
// The lists below already have readable names, so they are compared as they are.
const compare = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => (a[k] ?? '') !== (b[k] ?? '')).map(item => ({ item, from: a[item] ?? '', to: b[item] ?? '' }));
const rowName = r => word(r.names) + (r.code ? ` (${r.code})` : '');
const each = (boards, make) => {
  const out = {};
  for (const b of boards ?? []) b.rows.forEach((r, n) => make(b, r, n, (name, v) => { let k = name, i = 2; while (k in out) k = `${name} ${i++}`; out[k] = v; }));
  return out;
};
const rates = boards => each(boards, (b, r, n, put) => b.columns.forEach(c => put(`${word(b.title)}: ${rowName(r)}, ${word(c.label)}`, r.values[c.key] ?? '')));
export const rateChanges = (before, after) => compare(rates(before), rates(after));
const rows = board => ({ Heading: JSON.stringify([board.title, board.columns.map(c => c.label)]), ...each([board], (b, r, n, put) => put(rowName(r), `place ${n + 1}, flag ${r.flag || 'none'}, ${Object.entries(r.names).map(x => x.join(': ')).join(', ')}`)) });
export const listChanges = (before, after) => compare(rows(before), rows(after));
const plan = (s, name) => ({ 'Day starts': s.nightTo, 'Night starts': s.nightFrom, 'Main design by day': name(s.everyday.day), 'Main design at night': s.everyday.night === null ? 'same as by day' : name(s.everyday.night),
  ...Object.fromEntries(s.dates.map(d => [d.from === d.to ? d.from : `${d.from} to ${d.to}`, name(d.day) + (d.night === null ? '' : `, at night ${name(d.night)}`)])) });
export const scheduleChanges = (before, after, name) => compare(plan(before, name), plan(after, name));

// The moment a day starts, or a time on it, in the time zone of the shop.
export function moment(date, time, timeZone) {
  const utc = Date.parse(`${date}T${time?.length === 5 ? `${time}:00` : time}Z`);
  if (Number.isNaN(utc)) return null;
  const l = local(new Date(utc), timeZone);
  return new Date(utc + Math.floor(utc / 6e4) * 6e4 - Date.parse(`${l.date}T${l.time}:00Z`)).toISOString();
}

// One line per change. Excel runs cells that start with these signs as formulas, so they get an apostrophe.
const cell = v => { const s = String(v ?? ''), safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function csv(entries, timeZone) {
  const lines = [['No', 'Date', 'Time', 'Who', 'Address', 'Action', 'What', 'Item', 'Before', 'After', 'Time (UTC)', 'Fingerprint']];
  for (const e of entries) {
    const l = local(new Date(e.at), timeZone);
    for (const c of e.data.changes?.length ? e.data.changes : [{}]) lines.push([e.id, l.date, `${l.time}:${e.at.slice(17, 19)}`, e.who, e.address, ACTIONS[e.action] ?? e.action, e.text, c.item, c.from, c.to, e.at, e.hash]);
  }
  return `\ufeff${lines.map(l => l.map(cell).join(',')).join('\r\n')}\r\n`;
}
