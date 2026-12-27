// The Test page: runs the checks of the server, asks what only a person can see, and saves both as one text file.
import { $, make, api, select } from './ui.js';
import { QUESTIONS, RESULTS, browserName, reportText } from '/shared/selftest.js';

const answers = {}, comments = {}; // kept while the portal is open, so another page can be looked at in between
let result = null, device = null;

function drawResult() {
  const name = c => { const i = /^tv-(\d+)$/.exec(c.id)?.[1]; return i ? `${c.name} (${result.names[i - 1]})` : c.name; };
  const off = Math.abs(device.clock) > 60;
  $('test-result').replaceChildren(make('ul', { className: 'checks' }, ...result.checks.map(c => make('li', { className: c.result }, make('strong', { textContent: RESULTS[c.result] }), make('span', {}, make('b', { textContent: name(c) }), ` ${c.detail}`)))),
    ...(off ? [make('p', { className: 'error', textContent: `The clock of the server and of this device are ${Math.abs(device.clock)} seconds apart. Correct the wrong one, special days and day and night depend on it.` })] : []));
  $('test-save').disabled = false;
}
async function run() {
  const go = $('test-go'), msg = $('test-msg');
  go.disabled = true; msg.className = ''; msg.textContent = 'Testing. This can take a minute, longer with a lot of data.';
  const r = await api('/api/test', {});
  go.disabled = false;
  if (!r.ok) { msg.className = 'error'; msg.textContent = r.data.error; return; }
  result = r.data; go.textContent = 'Test again';
  device = { browser: browserName(navigator.userAgent), screen: `${innerWidth} x ${innerHeight}`, touch: navigator.maxTouchPoints > 0, clock: Math.round((Date.parse(result.at) - Date.now()) / 1000) };
  const bad = result.checks.filter(c => c.result === 'fail').length;
  msg.textContent = bad ? `Done. ${bad} ${bad === 1 ? 'problem' : 'problems'} found.` : 'Done. No problem found.';
  drawResult();
}
function save() {
  const url = URL.createObjectURL(new Blob([reportText(result, answers, device, comments)], { type: 'text/plain' }));
  make('a', { href: url, download: `ratovista-test-${result.at.slice(0, 10)}.txt` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
// Stays with the question, for what is neither a clear yes nor a clear no.
const comment = (id, label, rows) => { const t = make('textarea', { rows, maxLength: 2000, placeholder: 'Comment, if you like', oninput: () => { comments[id] = t.value; } }); t.setAttribute('aria-label', label); return t; };
export function drawTest() {
  const p = (textContent, className = '') => make('p', { textContent, className }), msg = make('p', { id: 'test-msg' }); msg.setAttribute('role', 'status');
  $('test-view').replaceChildren(
    make('div', { className: 'card' }, make('h2', { textContent: '1. Let the server check itself' }), p('Checks the database, the log, the published rates, a backup, the free space and every connected TV. Your rates, designs and settings stay as they are, and the TVs go on as before. With a lot of data the portal may answer slowly during the test.'),
      make('button', { id: 'test-go', type: 'button', className: 'go', textContent: 'Run the test', onclick: run }), msg, make('div', { id: 'test-result' })),
    make('div', { className: 'card' }, make('h2', { textContent: '2. Answer what only you can see' }), p('Leave "Not tried" where you did not look. You can open other pages in between, your answers and comments stay until you reload.'),
      make('div', { className: 'questions' }, ...QUESTIONS.map(([id, text]) => make('div', {}, make('label', {}, make('span', { textContent: text }), select([['', 'Not tried'], ['yes', 'Yes'], ['no', 'No']], '', v => { answers[id] = v; })), comment(id, `Comment on: ${text}`, 2))))),
    make('div', { className: 'card' }, make('h2', { textContent: '3. Save the report' }), p('How did it go overall? What was good, what was annoying, what is missing?'), comment('overall', 'Your overall review of this test', 5),
      p('The report is a text file you can read before you pass it on. The app puts no rates, names, network addresses or passwords in it, so leave them out of your comments too. It does name your browser and your system. Nothing is sent anywhere.'),
      make('button', { id: 'test-save', type: 'button', className: 'go', textContent: 'Save the report', disabled: true, onclick: save })));
}
