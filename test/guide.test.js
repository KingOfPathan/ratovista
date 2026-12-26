// The guides in docs/ are shown in the portal as they are, so the reader there must understand everything they use.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { GUIDES, parse } from '../web/markdown.js';
import { start } from './helpers.js';

const root = new URL('../', import.meta.url), read = f => readFileSync(new URL(f, root), 'utf8');
const all = (kids, found = []) => { for (const k of kids) { found.push(k); if (k.kids) all(k.kids, found); } return found; };
const words = k => (typeof k === 'string' ? k : k.kids.map(words).join(''));

test('every guide is on the page, and nothing in it stays as raw signs', () => {
  assert.deepEqual(GUIDES.map(([f]) => `${f}.md`).sort(), readdirSync(new URL('docs', root)).filter(f => f.endsWith('.md')).sort());
  for (const [f] of GUIDES) {
    const parts = all(parse(read(`docs/${f}.md`)));
    assert.equal(parts[0].tag, 'h1', f);
    const plain = all(parse(read(`docs/${f}.md`)).filter(k => k.tag !== 'pre')).filter(k => k.kids && !/^(code|h\d)$/.test(k.tag)).flatMap(k => k.kids.filter(x => typeof x === 'string'));
    for (const t of plain) assert.doesNotMatch(t, /\*\*|`|\]\(|<\w|^\s*(#|\||- |\d+\. )/, `${f}: ${t}`);
  }
});

test('links between guides lead to a guide and a heading that exist', () => {
  const ids = Object.fromEntries(GUIDES.map(([f]) => [f, all(parse(read(`docs/${f}.md`))).filter(k => k.id).map(k => k.id)]));
  let seen = 0;
  for (const [f] of GUIDES) for (const a of all(parse(read(`docs/${f}.md`))).filter(k => k.tag === 'a')) {
    const m = /^([a-z-]+)\.md(?:#(.+))?$/.exec(a.href);
    if (!m) { assert.match(a.href, /^(https:\/\/|\.\.\/)/); continue; }
    seen++; assert.ok(ids[m[1]], a.href); if (m[2]) assert.ok(ids[m[1]].includes(m[2]), a.href);
  }
  assert.ok(seen > 10);
});

test('lists, tables, tick boxes, code and pictures', () => {
  const [ol, pre, more, table, ul, p] = parse('1. One **bold**\n2. Two\n\n```\n# not a heading\n```\n\n3. Three\n\n| A | B |\n|---|---|\n| `x` | [y](tv.md) |\n\n- [ ] Tick\n\n<img src="images/a.png" alt="A" width="260">');
  assert.equal(ol.kids.length, 2); assert.equal(ol.kids[0].kids[1].tag, 'b'); assert.equal(words(pre), '# not a heading'); assert.equal(more.start, 3);
  assert.equal(table.kids[0].kids[0].kids[0].tag, 'th'); assert.equal(table.kids[1].kids[0].kids[1].kids[0].href, 'tv.md');
  assert.equal(ul.kids[0].kids[0].kids[0].type, 'checkbox');
  assert.deepEqual({ ...p.kids[0], kids: 0 }, { tag: 'img', src: 'images/a.png', alt: 'A', width: 260, kids: 0 });
});

test('the server hands out guides and their pictures, and nothing else from there', async t => {
  const { base } = await start(t, { login: false }), get = p => fetch(base + p);
  const r = await get('/docs/first-setup.md');
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /^text\/plain/); assert.equal(await r.text(), read('docs/first-setup.md'));
  assert.equal((await get('/docs/images/rates.png')).headers.get('content-type'), 'image/png');
  for (const p of ['/docs/', '/docs/no.md', '/docs/diagrams/add-a-tv.html', '/docs/..%2FSTATUS.md', '/docs/%2e%2e/package.json', '/STATUS.md', '/docs/images/..%5Ctv.md']) assert.equal((await get(p)).status, 404, p);
});

test('the guides are in the image and in the ZIP file for Windows', () => {
  assert.match(read('Dockerfile'), /^COPY docs \.\/docs$/m);
  assert.match(read('.dockerignore'), /^!docs$/m);
  assert.match(read('deploy/windows/build.mjs'), /'docs'/);
});
