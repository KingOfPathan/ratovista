// The audit log: search it, check it, hand it over, and see what the TV had at a moment.
import { $, make, api, field, select } from './ui.js';
import { ACTIONS, KINDS } from '/shared/audit.js';
import { local } from '/shared/schedule.js';

export const clock = timeZone => { const f = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }); return at => f.format(new Date(at)); };
export const seal = hash => hash.slice(0, 16).toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
export const changeTable = changes => make('table', { className: 'changes' }, make('thead', {}, make('tr', {}, ...['Item', 'Before', 'After'].map(textContent => make('th', { textContent })))),
  make('tbody', {}, ...changes.map(c => make('tr', {}, ...[c.item, c.from || 'nothing', c.to || 'nothing'].map(textContent => make('td', { textContent }))))));
export const wrongAt = check => `Something was changed outside the app${check.broken ? `, first seen at entry ${check.broken}` : ''}. Keep this file as it is and compare it with an earlier backup or report.`;

export function drawAudit(timeZone) {
  const say = clock(timeZone), now = local(new Date(), timeZone), text = (tag, textContent, className = '') => make(tag, { textContent, className });
  const result = make('div', { id: 'log-check' }), found = make('p', { id: 'seal-found' });
  const seen = make('input', { id: 'seal', autocomplete: 'off', placeholder: 'ABCD 1234 ABCD 1234' });
  const check = async () => {
    const r = await api('/api/audit/check'); if (!r.ok) return result.replaceChildren(text('p', r.data.error, 'error'));
    const { ok, count, last } = r.data;
    result.replaceChildren(text('p', ok ? `All ${count} entries fit together.` : wrongAt(r.data), ok ? 'good' : 'error'),
      ...(ok ? [make('p', {}, 'Fingerprint of the last entry: ', text('strong', seal(last.hash), 'seal'))] : []));
  };
  const look = make('form', { className: 'group' }, field('A fingerprint from an earlier report', seen), make('button', { textContent: 'Look it up' }));
  look.onsubmit = async e => {
    e.preventDefault();
    const r = await api(`/api/audit/check?seal=${encodeURIComponent(seen.value)}`), hit = r.ok && r.data.found;
    found.className = hit && r.data.ok ? 'good' : 'error';
    found.textContent = !r.ok ? r.data.error : !r.data.ok ? wrongAt(r.data) : hit ? `This is entry ${hit.id} of ${say(hit.at)}. The log up to there is the same as when the report was made.` : 'This log has no such fingerprint. Check the typing. If it is right, the log is not the one the report came from.';
  };

  const from = make('input', { type: 'date', id: 'log-from' }), to = make('input', { type: 'date', id: 'log-to' }), q = make('input', { type: 'search', id: 'log-q', placeholder: 'For example US Dollar' });
  let kind = '', entries = [];
  const query = more => new URLSearchParams(Object.entries({ from: from.value, to: to.value, kind, q: q.value.trim(), ...more }).filter(([, v]) => v)).toString();
  const list = make('tbody'), older = make('button', { type: 'button', textContent: 'Show older entries', hidden: true }), none = text('p', '', 'note'), problem = text('p', '', 'error');
  const row = e => {
    const what = make('td', {}, text('strong', ACTIONS[e.action] ?? e.action), text('div', e.text));
    if (e.data.changes?.length) what.append(make('details', {}, text('summary', `${e.data.changes.length} ${e.data.changes.length === 1 ? 'change' : 'changes'}`), changeTable(e.data.changes)));
    if (e.data.confirmed) what.append(make('details', {}, text('summary', 'Confirmed warnings'), make('ul', {}, ...e.data.confirmed.map(x => text('li', x)))));
    return make('tr', {}, text('td', e.id, 'last'), text('td', say(e.at), 'when'), make('td', {}, e.who || 'not logged in', text('div', e.address, 'last')), what);
  };
  const load = async before => {
    const r = await api(`/api/audit?${query({ before })}`);
    problem.textContent = r.ok ? '' : r.data.error; if (!r.ok) return;
    entries = before ? [...entries, ...r.data.entries] : r.data.entries;
    list.replaceChildren(...entries.map(row)); older.hidden = !r.data.more; none.textContent = entries.length ? '' : 'Nothing found. Change the days or the words.';
  };
  older.onclick = () => load(entries[entries.length - 1].id);
  const search = make('form', { className: 'fields' }, field('From', from), field('Until', to), field('Kind', select([['', 'Everything'], ...Object.entries(KINDS)], '', v => { kind = v; load(); })), field('Search', q));
  search.onsubmit = e => { e.preventDefault(); load(); };
  from.onchange = to.onchange = q.onsearch = () => load();
  const reopen = () => { check(); load(); };

  const day = make('input', { type: 'date', required: true, value: now.date }), time = make('input', { type: 'time', step: 1, required: true, value: say(new Date()).slice(-8) }), then = make('div', { id: 'then' });
  const moment = make('form', { className: 'group' }, field('Day', day), field('Time, with seconds', time), make('button', { textContent: 'Show' }));
  moment.onsubmit = async e => {
    e.preventDefault();
    const r = await api(`/api/audit/at?date=${day.value}&time=${time.value}`); if (!r.ok) return then.replaceChildren(text('p', r.data.error, 'error'));
    const { rates, design, tvs } = r.data, word = n => n.en || Object.values(n).find(Boolean);
    then.replaceChildren(text('p', design ? `Design by the schedule: ${design.name}. Published ${say(design.at)} by ${design.user}.` : 'No design was published yet.'),
      text('p', rates ? `Rates no. ${rates.id}, published ${say(rates.at)} by ${rates.user}.` : 'No rates were published yet, so the TV showed none.'),
      ...tvs.map(t => text('p', `TV "${t.name}": ${t.online ? 'connected' : 'not connected'}. ${!t.confirmed ? 'It had not confirmed anything yet.' : t.confirmed.rates === rates?.id ? `It confirmed these rates on ${say(t.confirmed.at)}.` : `It last confirmed rates no. ${t.confirmed.rates}, on ${say(t.confirmed.at)}.`}`)),
      ...(rates?.boards ?? []).filter(b => b.rows.length).map(b => make('div', { className: 'wide', tabIndex: 0, role: 'region', ariaLabel: word(b.title) }, make('h3', { textContent: word(b.title) }), make('table', { className: 'changes' }, make('thead', {}, make('tr', {}, ...['Name', 'Code', ...b.columns.map(c => word(c.label))].map(x => text('th', x)))),
        make('tbody', {}, ...b.rows.map(x => make('tr', {}, ...[word(x.names), x.code, ...b.columns.map(c => x.values[c.key])].map(v => text('td', v)))))))));
  };
  const open = path => { window.open(`${path}?${query()}`, '_blank'); setTimeout(reopen, 1500); };
  $('audit-view').replaceChildren(
    make('div', { className: 'card' }, make('div', { className: 'bar' }, text('h2', 'Entries'), make('span', { className: 'group' }, make('button', { type: 'button', textContent: 'Report to print or save as PDF', onclick: () => open('/web/report.html') }),
      make('button', { type: 'button', textContent: 'Excel file', onclick: () => { location.href = `/api/audit/csv?${query()}`; setTimeout(reopen, 1500); } }))),
      text('p', 'Both contain what the search below finds. Nobody can change or delete entries in this app.', 'note'), search, problem,
      make('div', { className: 'wide', tabIndex: 0, role: 'region', ariaLabel: 'Audit log' }, make('table', { id: 'log' }, make('thead', {}, make('tr', {}, ...['No', 'When', 'Who', 'What'].map(x => text('th', x)))), list)), none, older),
    make('div', { className: 'card' }, text('h2', 'What was on the TV at a moment'), moment, then),
    make('div', { className: 'card' }, text('h2', 'Does the log fit together?'), result, text('p', 'Every report shows this fingerprint. Give reports to someone outside, such as your auditor. Looking up their fingerprint later shows that the log was not rewritten since. The check above cannot show that by itself, because someone with access to the server\'s files could rewrite the whole log.', 'note'), look, found));
  reopen();
}
