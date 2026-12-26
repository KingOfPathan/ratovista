import { $, make, stack } from './ui.js';
import { GUIDES, parse } from './markdown.js';

let wanted = 0;
const draw = k => {
  if (typeof k === 'string') return k;
  const { tag, kids, ...more } = k, inner = kids.map(draw);
  if (/^h\d$/.test(tag)) return make(`h${Math.min(6, Number(tag[1]) + 1)}`, { ...more, id: `guide-${more.id}`, tabIndex: -1 }, ...inner); // the page itself has the h1
  if (tag === 'table') return stack(make('table', {}, ...inner));
  if (tag === 'img') { const src = `/docs/${more.src}`; return make('a', { href: src, target: '_blank', title: 'Open the picture' }, make('img', { ...more, src })); }
  if (tag === 'a') {
    const m = /^([a-z-]+)\.md(?:#(.+))?$/.exec(more.href);
    if (m) return make('a', { href: `#guide/${m[1]}${m[2] ? `/${m[2]}` : ''}`, onclick: e => { e.preventDefault(); open(m[1], m[2]); } }, ...inner);
    if (more.href.startsWith('https://')) return make('a', { ...more, target: '_blank', rel: 'noopener noreferrer' }, ...inner);
    return make('span', {}, ...inner, ' (on the GitHub page of the project)'); // the portal does not know that address
  }
  return make(tag, more, ...inner);
};
async function open(name, part) {
  const mine = ++wanted, text = $('guide-text');
  for (const b of $('guide-list').children) b.setAttribute('aria-pressed', b.dataset.guide === name);
  let kids;
  try {
    const r = await fetch(`/docs/${name}.md`);
    if (!r.ok) throw new Error();
    kids = parse(await r.text()).map(draw);
  } catch { kids = [make('p', { className: 'error', textContent: 'The guide could not be loaded. Check the connection to the server and choose it again.' })]; }
  if (mine !== wanted) return; // another one was chosen meanwhile
  text.replaceChildren(...kids);
  if ($('guide-view').hidden) return; // another page is open by now, leave it where it is
  const to = part && $(`guide-${part}`);
  // Pictures above the heading would push it away when they arrive.
  if (to) await Promise.all([...text.querySelectorAll('img')].map(i => i.complete || new Promise(done => { i.onload = i.onerror = done; })));
  if (mine !== wanted || $('guide-view').hidden) return;
  if (to) { to.scrollIntoView(); to.focus({ preventScroll: true }); } else scrollTo(0, 0);
}
// name and part come from the address, when a link was opened in a new tab.
export function drawGuide(name, part) {
  $('guide-view').replaceChildren(
    make('div', { id: 'guide-list', className: 'tabs' }, ...GUIDES.map(([name, textContent]) => { const b = make('button', { type: 'button', textContent, onclick: () => open(name) }); b.dataset.guide = name; return b; })),
    make('article', { id: 'guide-text', className: 'card' }));
  if (GUIDES.some(([g]) => g === name)) open(name, part); else open(GUIDES[0][0]);
}
