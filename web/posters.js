// Ready-made posters and uploaded pictures. Each can be a slide of its own or a watermark behind the rates.
import { $, make, api, say, field, upload } from './ui.js';
import { OCCASIONS, artOf } from '/shared/occasions.js';
import { drawPage } from '/shared/render.js';

export const readyMade = Object.keys(OCCASIONS).map(k => `art:${k}`);
export const posterName = (id, pictures) => (artOf(id) ? OCCASIONS[artOf(id)].name : pictures.find(p => p.id === id)?.name ?? 'Picture');
export function thumb(id, live) {
  const box = make('span', { className: 'thumb' });
  if (!artOf(id)) { box.append(make('img', { src: `/media/${id}`, alt: '', loading: 'lazy' })); return box; }
  const page = drawPage(live, { poster: id });
  page.setAttribute('aria-hidden', 'true');
  new ResizeObserver(() => { page.style.transform = `scale(${box.clientWidth / 1920})`; }).observe(box);
  box.append(page); return box;
}
// options: [id or null, name]. The chosen one is marked.
export const picker = (options, value, live, choose) => make('div', { className: 'picker' }, ...options.map(([id, name, empty]) => {
  const b = make('button', { type: 'button', onclick: () => choose(id) }, id ? thumb(id, live) : make('span', { className: 'thumb empty', textContent: empty }), name);
  if (value !== undefined) b.setAttribute('aria-pressed', id === value);
  return b;
}));

export function drawPosters({ pictures, live, look, reload, asSlide, asWatermark }) {
  const card = (id, name, extra = []) => make('div', {}, make('button', { type: 'button', style: 'padding:0;border:0;width:100%;display:block', title: 'Show in the preview', onclick: () => look(id) }, thumb(id, live)),
    make('h3', { textContent: name }), make('div', { className: 'group' }, make('button', { type: 'button', textContent: 'As a slide', onclick: () => asSlide(id) }),
      make('button', { type: 'button', textContent: 'Behind rates', onclick: () => asWatermark(id) }), ...extra));
  const name = make('input', { id: 'poster-name', maxLength: 40, autocomplete: 'off', placeholder: 'For example Summer offer' });
  const file = make('input', { type: 'file', id: 'poster-file', accept: 'image/png,image/jpeg,image/webp' });
  file.onchange = async () => {
    if (!file.files[0]) return;
    const text = name.value.trim() || file.files[0].name.replace(/\.\w+$/, '').slice(0, 40) || 'Poster';
    const id = await upload(file, 1920, 1080, text);
    if (id) { await reload(); look(id); say(`"${text}" is added to your posters.`); }
  };
  const remove = p => {
    const b = make('button', { type: 'button', className: 'danger', textContent: 'Delete', onclick: async () => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to delete'; return; }
      const r = await api('/api/pictures/remove', { id: p.id });
      if (!r.ok) { b.textContent = 'Delete'; delete b.dataset.sure; return say(r.data.error, true); }
      await reload(); say('Poster deleted.');
    } });
    return b;
  };
  $('posters-view').replaceChildren(
    make('div', { className: 'card' }, make('h2', { textContent: 'Your own posters' }),
      make('p', { className: 'note', textContent: 'Best size is 1920 by 1080. A poster can be a slide between the rates, or faint behind them.' }),
      make('div', { className: 'fields' }, field('Name', name, 'Empty takes the name of the file.'), field('Add a picture', file, 'PNG, JPEG or WebP')),
      pictures.length ? make('div', { className: 'gallery' }, ...pictures.map(p => card(p.id, p.name, [remove(p)]))) : ''),
    make('div', { className: 'card' }, make('h2', { textContent: 'Ready-made posters' }),
      make('div', { className: 'gallery' }, ...readyMade.map(id => card(id, posterName(id, []))))));
}
