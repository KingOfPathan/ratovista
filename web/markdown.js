// Reads the guides in docs/ for the Guide page. Knows only the signs those files use, test/guide.test.js checks that none is left over.
export const GUIDES = [['daily-use', 'Everyday use'], ['first-setup', 'First setup'], ['tv', 'Connect a TV'], ['troubleshooting', 'Troubleshooting'],
  ['install-truenas', 'TrueNAS'], ['install-windows', 'Windows'], ['install-docker', 'Docker'], ['technical', 'Technical']];

const node = (tag, kids = [], more = {}) => ({ tag, kids, ...more });
const text = kids => kids.map(k => (typeof k === 'string' ? k : text(k.kids))).join('');
// The same names for headings as on GitHub, so links work in both places.
const slug = t => t.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/ /g, '-');

function inline(s) {
  const out = [], sign = /`([^`]+)`|\*\*(.+?)\*\*|!\[([^\]]*)\]\(([^)]+)\)|<img ([^>]+)>|\[([^\]]+)\]\(([^)]+)\)/g;
  let at = 0;
  for (const m of s.matchAll(sign)) {
    if (m.index > at) out.push(s.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1]) out.push(node('code', [m[1]]));
    else if (m[2]) out.push(node('b', inline(m[2])));
    else if (m[4]) out.push(node('img', [], { src: m[4], alt: m[3] }));
    else if (m[5]) { const a = Object.fromEntries([...m[5].matchAll(/(\w+)="([^"]*)"/g)].map(x => [x[1], x[2]])); out.push(node('img', [], { src: a.src, alt: a.alt ?? '', width: Number(a.width) })); }
    else out.push(node('a', inline(m[6]), { href: m[7] }));
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}
const item = s => (s.startsWith('[ ] ') ? node('li', [node('label', [node('input', [], { type: 'checkbox' }), ...inline(s.slice(4))])]) : node('li', inline(s)));
const row = (line, tag) => node('tr', line.trim().slice(1, -1).split('|').map(c => node(tag, inline(c.trim()))));

export function parse(source) {
  const lines = source.split(/\r?\n/), out = [], LIST = /^(?:-|(\d+)\.) (.*)/, OTHER = /^(#|\||```|- |\d+\. |$)/;
  for (let i = 0; i < lines.length;) {
    const l = lines[i], list = LIST.exec(l), take = ok => { const from = i; while (i < lines.length && ok(lines[i])) i++; return lines.slice(from, i); };
    if (l.startsWith('```')) { i++; out.push(node('pre', [node('code', [take(x => !x.startsWith('```')).join('\n')])])); i++; }
    else if (l.startsWith('#')) { const [, signs, t] = /^(#+) (.*)/.exec(l), kids = inline(t); out.push(node(`h${signs.length}`, kids, { id: slug(text(kids)) })); i++; }
    else if (l.startsWith('|')) { const [head, , ...rows] = take(x => x.startsWith('|')); out.push(node('table', [node('thead', [row(head, 'th')]), node('tbody', rows.map(r => row(r, 'td')))])); }
    else if (list) { const ordered = !!list[1]; out.push(node(ordered ? 'ol' : 'ul', take(x => !!LIST.exec(x) && !!LIST.exec(x)[1] === ordered).map(x => item(LIST.exec(x)[2])), ordered ? { start: Number(list[1]) } : {})); }
    else if (!l.trim()) i++;
    else out.push(node('p', inline(take(x => !OTHER.test(x)).join(' '))));
  }
  return out;
}
