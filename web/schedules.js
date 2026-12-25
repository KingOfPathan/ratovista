// When each design is on the TV: day and night, and a calendar for the year. A draft until it is published.
import { $, make, field, iconButton, select } from './ui.js';
import { OCCASIONS } from '/shared/occasions.js';
import { assign, expected, local, slot, usedIn } from '/shared/schedule.js';

const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }), full = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }), at = d => new Date(`${d}T00:00:00Z`);
export const span = (a, b) => (a === b ? day.format(at(a)) : `${day.format(at(a))} to ${day.format(at(b))}`);
let shownMonth, year, chosen, first = null; // first: one end of a range is clicked, the other is awaited

export function drawSchedules(all) {
  const { plan, designs, timeZone, changed, look, occasion } = all, now = local(new Date(), timeZone);
  year ??= Number(now.date.slice(0, 4)); chosen ??= { from: now.date, to: now.date, day: plan.everyday.day, night: null };
  const of = id => designs.find(d => d.id === id)?.design, name = id => of(id)?.name ?? 'Deleted design';
  const redraw = () => drawSchedules(all), edit = () => { changed(); redraw(); };
  const list = designs.map(d => [d.id, d.design.name]);
  const dayDesign = x => select(list, x.day, v => { x.day = Number(v); look(x.day); if (x !== chosen) edit(); });
  const nightDesign = x => select([['', 'Same as by day'], ...list], x.night ?? '', v => { x.night = v ? Number(v) : null; look(x.night ?? x.day); if (x !== chosen) edit(); });
  const time = key => { const i = make('input', { type: 'time', required: true, value: plan[key], onchange: () => { if (i.value) plan[key] = i.value; edit(); } }); return i; };

  // The day drawn as a line of 24 hours.
  const part = t => { const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 14.4; };
  const cuts = plan.everyday.night === null ? ['00:00'] : [...new Set(['00:00', ...[plan.nightFrom, plan.nightTo].sort()])], today = make('div', { className: 'dayline' });
  cuts.forEach((t, i) => {
    const s = slot({ ...plan, dates: [] }, now.date, t), d = of(s.id), x = make('span', { textContent: plan.everyday.night === null ? name(s.id) : `${s.night ? 'Night' : 'Day'}: ${name(s.id)}` });
    x.style.cssText = `width:${(cuts[i + 1] ? part(cuts[i + 1]) : 100) - part(t)}%;background:${d?.theme.accent};color:${d?.theme.onAccent}`;
    x.title = x.textContent; today.append(x);
  });
  const hand = make('i', { title: `Now ${now.time}` }); hand.style.left = `${part(now.time)}%`; today.append(hand);

  const choose = date => {
    if (first && date !== first) { const [a, b] = [first, date].sort(); chosen = { ...chosen, from: a, to: b }; first = null; }
    else {
      first = first ? null : date;
      const has = plan.dates.find(d => date >= d.from && date <= d.to);
      chosen = { from: date, to: date, day: has?.day ?? chosen.day, night: has ? has.night : chosen.night };
    }
    redraw(); document.querySelector(`[data-date="${date}"]`)?.focus();
  };
  const months = Array.from({ length: 12 }, (_, m) => {
    const start = new Date(Date.UTC(year, m, 1)), days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const cells = Array.from({ length: days }, (_, i) => {
      const date = `${year}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`, has = plan.dates.find(d => date >= d.from && date <= d.to), d = has && of(has.day);
      const b = make('button', { type: 'button', textContent: i + 1, tabIndex: date === chosen.from ? 0 : -1, onclick: () => choose(date) });
      b.dataset.date = date;
      b.className = [date < now.date && 'past', date === now.date && 'today', date >= chosen.from && date <= chosen.to && 'chosen'].filter(Boolean).join(' ');
      if (d) b.style.cssText = `background:${d.theme.accent};color:${d.theme.onAccent}`;
      b.title = has ? `${name(has.day)}${has.night !== null ? `, at night ${name(has.night)}` : ''}` : '';
      b.setAttribute('aria-label', `${full.format(at(date))}, ${has ? b.title : 'main design'}`);
      if (!i) b.style.gridColumnStart = (start.getUTCDay() + 6) % 7 + 1;
      return b;
    });
    return make('div', { className: 'month' }, make('h3', { textContent: month.format(start) }), ...['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(textContent => make('small', { textContent })), ...cells);
  });
  const calendar = make('div', { className: 'year' }, ...months);
  calendar.onkeydown = e => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by || !e.target.dataset.date) return;
    e.preventDefault(); calendar.querySelector(`[data-date="${new Date(at(e.target.dataset.date).getTime() + by * 864e5).toISOString().slice(0, 10)}"]`)?.focus();
  };
  const go = by => { year += by; first = null; chosen = { ...chosen, from: `${year}-01-01`, to: `${year}-01-01` }; if (year === Number(now.date.slice(0, 4))) chosen.from = chosen.to = now.date; redraw(); };

  const date = key => { const i = make('input', { type: 'date', required: true, value: chosen[key], onchange: () => {
    if (!i.value) return redraw();
    chosen[key] = i.value; if (chosen.to < chosen.from) chosen.from = chosen.to = i.value;
    first = null; year = Number(i.value.slice(0, 4)); redraw();
  } }); return i; };
  const put = use => { plan.dates = assign(plan.dates, chosen.from, chosen.to, use); first = null; edit(); };
  const days = make('div', { className: 'days' }, make('div', { className: 'fields pairs' }, field('First day', date('from')), field('Last day', date('to')), field('By day', dayDesign(chosen)), field('At night', nightDesign(chosen))),
    make('div', { className: 'group' }, make('button', { type: 'button', id: 'set-days', className: 'go', textContent: `Use on ${span(chosen.from, chosen.to)} ${chosen.to.slice(0, 4)}`, onclick: () => put(chosen) }),
      make('button', { type: 'button', id: 'clear-days', textContent: 'Back to the main design', disabled: !plan.dates.some(d => d.from <= chosen.to && d.to >= chosen.from), onclick: () => put(null) }),
      make('span', { className: 'note', textContent: first ? 'Choose the last day, or the same day again for one day.' : '' })));

  const dates = expected(year);
  const rows = Object.entries(dates).flatMap(([key, spans]) => spans.map(s => ({ key, ...s }))).sort((a, b) => (a.from < b.from ? -1 : 1)).map(o => {
    const done = plan.dates.some(d => d.from <= o.from && d.to >= o.to && of(d.day)?.occasion === o.key);
    return make('tr', {}, make('td', { textContent: OCCASIONS[o.key].name }), make('td', { textContent: span(o.from, o.to) }), make('td', { className: 'last', textContent: /moon/.test(OCCASIONS[o.key].when) ? 'Expected, the moon sighting decides' : 'Fixed' }),
      make('td', {}, done ? make('span', { textContent: 'In the calendar' }) : make('button', { type: 'button', textContent: 'Add', onclick: async () => {
        const id = await occasion(o.key);
        if (id) { chosen = { from: o.from, to: o.to, day: id, night: null }; first = null; all.place(chosen); look(id); }
      } })));
  });
  const legend = usedIn({ everyday: { day: null, night: null }, dates: plan.dates }).map(id => { const i = make('i'); i.style.background = of(id)?.theme.accent; return make('span', {}, i, name(id)); });

  const left = document.querySelector('.year')?.scrollLeft;
  $('schedules-view').replaceChildren(
    make('div', { className: 'card' }, make('h2', { textContent: 'Main design, all year' }), make('p', { className: 'note', textContent: 'On the TV every day, unless a special day below says otherwise.' }), today, make('div', { className: 'hours' }, ...['00:00', '06:00', '12:00', '18:00', '24:00'].map(textContent => make('span', { textContent }))),
      make('div', { className: 'fields pairs' }, field('Day starts', time('nightTo')), field('Design by day', dayDesign(plan.everyday)), field('Night starts', time('nightFrom')), field('Design at night', nightDesign(plan.everyday)))),
    make('div', { className: 'card' }, make('div', { className: 'bar' }, make('h2', { textContent: 'Special days' }), make('span', { className: 'group' }, iconButton('left', 'Year before', { onclick: () => go(-1) }), make('strong', { id: 'year', textContent: year }), iconButton('right', 'Next year', { onclick: () => go(1) }))),
      make('p', { className: 'note', textContent: 'Choose a day, or the first and last day of a period, then choose the designs. They replace the main design from midnight to midnight, then it comes back by itself.' }),
      days, calendar, make('div', { className: 'legend' }, ...legend)),
    make('div', { className: 'card' }, make('h2', { textContent: `UAE occasions in ${year}` }), make('p', { className: 'note', textContent: 'Add makes the design as well, if you do not have one for it yet. Change the days above when the official date is announced.' }),
      make('div', { className: 'wide' }, make('table', { className: 'occasions' }, make('tbody', {}, ...rows)))));
  // On a phone the months lie side by side. Stay where it was, unless another month was chosen.
  const want = chosen.from.slice(0, 4) === String(year) ? chosen.from.slice(0, 7) : `${year}-01`;
  calendar.scrollLeft = left === undefined || want !== shownMonth ? months[Number(want.slice(5)) - 1].offsetLeft - calendar.offsetLeft : left;
  shownMonth = want;
}
