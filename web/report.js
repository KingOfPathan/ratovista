import { make } from './ui.js';
import { changeTable, clock, seal, wrongAt } from './audit.js';
import { ACTIONS, KINDS } from '/shared/audit.js';

const q = new URLSearchParams(location.search), r = await fetch(`/api/audit/report${location.search}`), d = await r.json(), text = (tag, textContent, className = '') => make(tag, { textContent, className });
if (!r.ok) document.body.replaceChildren(text('p', d.error, 'error'));
else {
  const { entries, check, settings } = d, say = clock(settings.timeZone), company = Object.values(settings.company ?? {}).find(Boolean) ?? '';
  const facts = { Company: company, Period: q.get('from') || q.get('to') ? `${q.get('from') || 'the start'} until ${q.get('to') || 'now'}` : 'Everything', Contents: [q.get('kind') ? `only ${KINDS[q.get('kind')]}` : 'all kinds', q.get('q') && `containing "${q.get('q')}"`].filter(Boolean).join(', '),
    Entries: `${entries.length} of ${check.count}`, Made: `${say(d.now)} by ${d.user}`, 'Time zone': settings.timeZone };
  document.title = `Audit report ${say(d.now).replace(/:/g, '.')}`;
  document.body.replaceChildren(make('button', { textContent: 'Print or save as PDF', onclick: () => print() }), text('h1', `Audit report, ${d.name}`),
    make('dl', {}, ...Object.entries(facts).flatMap(([k, v]) => [text('dt', k), text('dd', v)])), text('h2', 'Does the log fit together?'),
    ...(check.ok ? [text('p', `Yes. All ${check.count} entries and everything published match their fingerprints.`), make('p', {}, `Fingerprint of entry ${check.last.id}: `, text('strong', seal(check.last.hash), 'seal')),
      text('p', 'Keep this page outside the server. Only that shows later whether the whole log was rewritten. The fingerprint can be looked up in the app later, under Audit log. If it is not found, the log was rewritten after this report.')] : [text('p', wrongAt(check), 'error')]),
    text('h2', 'Entries, oldest first'),
    make('table', {}, make('thead', {}, make('tr', {}, ...['No', 'When', 'Who', 'What'].map(x => text('th', x)))), make('tbody', {}, ...entries.map(e => make('tr', {}, text('td', e.id), text('td', say(e.at), 'nowrap'), make('td', {}, e.who || 'not logged in', text('div', e.address)),
      make('td', {}, text('strong', ACTIONS[e.action] ?? e.action), text('div', e.text), ...(e.data.confirmed ? [text('div', `Confirmed: ${e.data.confirmed.join('; ')}`)] : []), ...(e.data.changes?.length ? [changeTable(e.data.changes)] : [])))))),
    make('div', { className: 'sign' }, text('p', 'Name, date and signature'), text('p', 'Checked by, date and signature')));
}
