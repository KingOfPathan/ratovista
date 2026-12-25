// Which design is on the TV at a moment. The TV decides this by itself, so it also switches when the server is off.
// A date in the list counts from midnight to midnight and wins over "every day". Without a night design the day design stays.
export const simple = day => ({ nightFrom: '19:00', nightTo: '07:00', everyday: { day, night: null }, dates: [] });

export function local(at, timeZone) {
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(at).forEach(x => { p[x.type] = x.value; });
  return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute };
}
export function slot(schedule, date, time) {
  const { nightFrom: a, nightTo: b } = schedule, night = a < b ? time >= a && time < b : time >= a || time < b;
  const dated = schedule.dates.filter(d => date >= d.from && date <= d.to)[0], use = dated || schedule.everyday;
  return { id: night && use.night !== null ? use.night : use.day, night, dated: !!dated };
}
export function showing(schedule, at, timeZone) { const l = local(at, timeZone); return slot(schedule, l.date, l.time); }

const later = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * 864e5).toISOString().slice(0, 10);
// The next moment another design comes on, within a year, or null.
export function nextChange(schedule, at, timeZone) {
  const now = local(at, timeZone), id = slot(schedule, now.date, now.time).id;
  const times = ['00:00', schedule.nightFrom, schedule.nightTo].sort();
  for (let d = 0; d <= 370; d++) {
    const date = later(now.date, d);
    for (const time of times) {
      if (!d && time <= now.time) continue;
      const next = slot(schedule, date, time).id;
      if (next !== id) return { date, time, id: next };
    }
  }
  return null;
}
export const usedIn = s => [s.everyday, ...s.dates].flatMap(x => [x.day, x.night]).filter((x, i, all) => x !== null && all.indexOf(x) === i);

const isTime = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const isDate = d => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && later(d, 0) === d;
export function cleanSchedule(sent, ids) {
  const wrong = error => ({ error });
  if (!sent || typeof sent !== 'object') return wrong('The schedule is missing.');
  const { nightFrom, nightTo, everyday, dates } = sent;
  if (!isTime(nightFrom) || !isTime(nightTo)) return wrong('Choose when day and night start.');
  if (nightFrom === nightTo) return wrong('Day and night cannot start at the same time.');
  const pair = x => x && typeof x === 'object' && ids.includes(x.day) && (x.night === null || ids.includes(x.night));
  if (!pair(everyday)) return wrong('Choose the main design.');
  if (!Array.isArray(dates) || dates.length > 40) return wrong('Use at most 40 special dates.');
  for (const d of dates) {
    if (!pair(d)) return wrong('Choose a design for every special date.');
    if (!isDate(d.from) || !isDate(d.to)) return wrong('Choose the first and last day of every special date.');
    if (d.to < d.from) return wrong(`The last day is before the first day: ${d.from} to ${d.to}.`);
  }
  const list = dates.map(({ from, to, day, night }) => ({ from, to, day, night })).sort((a, b) => (a.from < b.from ? -1 : 1));
  const clash = list.find((d, i) => i && d.from <= list[i - 1].to);
  if (clash) return wrong(`Two special dates overlap on ${clash.from}. Change one of them.`);
  return { schedule: { nightFrom, nightTo, everyday: { day: everyday.day, night: everyday.night }, dates: list } };
}

// Gives the days from-to another design, or none. Entries they cut into keep their other days.
export function assign(dates, from, to, use) {
  const out = [];
  dates.forEach(d => {
    if (d.to < from || d.from > to) { out.push(d); return; }
    if (d.from < from) out.push(Object.assign({}, d, { to: later(from, -1) }));
    if (d.to > to) out.push(Object.assign({}, d, { from: later(to, 1) }));
  });
  if (use) out.push({ from, to, day: use.day, night: use.night });
  return out.sort((a, b) => (a.from < b.from ? -1 : 1));
}

// First and last day of each occasion in a year. The Islamic ones follow the Umm al-Qura calendar, the moon sighting can move them by a day.
const LUNAR = { ramadan: [9, 1, 30], fitr: [10, 1, 3], adha: [12, 10, 12], hijri: [1, 1, 1] }; // month, first and last day
export function expected(year) {
  const calendar = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', month: 'numeric', day: 'numeric' });
  const out = { ramadan: [], fitr: [], adha: [], newyear: [{ from: year + '-01-01', to: year + '-01-01' }], hijri: [], national: [{ from: year + '-12-02', to: year + '-12-03' }] };
  for (let date = year + '-01-01'; date <= year + '-12-31'; date = later(date, 1)) {
    const p = {};
    calendar.formatToParts(new Date(date + 'T00:00:00Z')).forEach(x => { p[x.type] = Number(x.value); });
    for (const key of Object.keys(LUNAR)) {
      const [month, a, b] = LUNAR[key], list = out[key], last = list[list.length - 1];
      if (p.month !== month || p.day < a || p.day > b) continue;
      if (last && last.to === later(date, -1)) last.to = date; else list.push({ from: date, to: date });
    }
  }
  return out;
}
