// The questions of the Test page, and the report made from its results. It may be passed on, so it names nobody and holds no rate.
export const QUESTIONS = [
  ['tv-name', 'On the TVs page press Identify. Does the name appear on the right TV?'],
  ['tv-rates', 'Compare the TV with the Rates page. Are all rates on the TV the same?'],
  ['tv-look', 'Watch every screen on the TV once. Is everything readable, with nothing cut off or missing?'],
  ['tv-publish', 'When you last published, did the TV follow within a few seconds?'],
  ['tv-power', 'Switch the TV off at the plug and on again. Do the rates come back by themselves?'],
  ['update', 'After the last update, was everything still there: rates, designs, settings?'],
  ['backup', 'Is a downloaded backup kept on another device?'],
];
export const RESULTS = { ok: 'OK', fail: 'PROBLEM', skip: 'NOT TESTED' };
const ANSWERS = { yes: 'YES', no: 'NO' };

// Only the family and first number. What a browser says about itself in full can hold the name of a device.
export function browserName(agent) {
  const pick = list => list.map(([name, sign]) => [name, sign.exec(agent)]).find(x => x[1]);
  const b = pick([['Edge', /Edg\w*\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)/]]);
  const s = pick([['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['Linux', /Linux/]]);
  return `${b ? `${b[0]} ${b[1][1]}` : 'unknown'}, ${s?.[0] ?? 'unknown system'}`;
}

// Every line of a comment is set in, so nothing typed there looks like a line of the report.
const typed = (text = '', first = '') => (text.trim() ? [`    ${first}${text.trim().split(/\r\n|\r|\n/).join('\n    ')}`] : []);

export function reportText({ version, at, system, checks }, answers, device, comments = {}) {
  const line = (mark, text) => `[${mark}] ${text}`, overall = typed(comments.overall), any = Object.values(comments).some(c => c.trim());
  return ['Ratovista test report', any ? 'The app put no rates, names, network addresses or passwords in here. Comments are as they were typed.' : 'Holds no rates, names, network addresses or passwords.', '',
    `Version: ${version}`, `Time: ${at}`, ...Object.entries(system).map(([k, v]) => `${k}: ${v}`), '',
    'CHECKED BY THE SERVER', ...checks.map(c => line(RESULTS[c.result], `${c.name}: ${c.detail}`)), '',
    'ANSWERED BY A PERSON', ...QUESTIONS.flatMap(([id, q]) => [line(ANSWERS[answers[id]] ?? 'NOT TRIED', q), ...typed(comments[id], 'Comment: ')]), '',
    ...(overall.length ? ['OVERALL', ...overall, ''] : []),
    'THIS BROWSER', `Browser: ${device.browser}`, `Window: ${device.screen}, ${device.touch ? 'touch' : 'no touch'}`, `Clock: ${device.clock} seconds apart from the server`, ''].join('\n');
}
