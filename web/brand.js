// Name, logo and icon of the portal and the TV app. The page draws the pictures in the sizes Android wants, the server packs them.
import { $, make, api, field } from './ui.js';

const canvas = (width, height, title) => { const c = make('canvas', { width, height, title }); c.setAttribute('role', 'img'); c.setAttribute('aria-label', title); return c; };
const base64 = c => c.toDataURL('image/png').split(',')[1];
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const size = p => [p.naturalWidth ?? p.width, p.naturalHeight ?? p.height];
// As large as it fits into the box, in the middle.
function fit(g, p, x, y, w, h) {
  const [pw, ph] = size(p), k = Math.min(w / pw, h / ph);
  g.imageSmoothingQuality = 'high'; g.drawImage(p, x + (w - pw * k) / 2, y + (h - ph * k) / 2, pw * k, ph * k);
}
const dark = colour => { const [r, g, b] = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16)); return r * 299 + g * 587 + b * 114 < 140000; };

export async function drawBrand(brand) {
  const msg = make('p', { id: 'brand-msg' }); msg.setAttribute('role', 'status');
  const say = (text, bad) => { msg.textContent = text; msg.className = bad ? 'error' : ''; };
  const name = make('input', { id: 'brand-name', maxLength: 30, value: brand.name, autocomplete: 'off', required: true });
  const colour = make('input', { id: 'brand-colour', type: 'color', value: brand.colour });
  const logoFile = make('input', { id: 'brand-logo', type: 'file', accept: 'image/png,image/jpeg,image/webp' }), iconFile = make('input', { id: 'brand-icon', type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  const icon = canvas(192, 192, 'Icon'), banner = canvas(640, 360, 'Tile on the TV'), menu = make('div', { className: 'brand' });
  const [first, logo] = await Promise.all([load(brand.ownIcon ? '/brand/icon' : '/web/icon.svg'), brand.logo ? load('/brand/logo') : null]);
  const pics = { icon: first, logo };
  let ownIcon = brand.ownIcon;

  const draw = () => {
    const text = name.value.trim() || 'Name', back = colour.value;
    let g = icon.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, 192, 192);
    // Without an icon of its own the logo becomes the icon, and without a logo the first letter of the name.
    if (!ownIcon && pics.logo) fit(g, pics.logo, 10, 10, 172, 172);
    else if (ownIcon || text === 'Ratovista') fit(g, pics.icon, 0, 0, 192, 192);
    else { g.fillStyle = dark(back) ? '#fff' : '#111'; g.font = '700 124px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText([...text][0].toUpperCase(), 96, 102); }
    g = banner.getContext('2d'); g.fillStyle = back; g.fillRect(0, 0, 640, 360);
    if (pics.logo) fit(g, pics.logo, 60, 60, 520, 240);
    else {
      fit(g, icon, 50, 110, 140, 140);
      g.fillStyle = dark(back) ? '#fff' : '#111'; g.textBaseline = 'middle';
      let px = 76; do g.font = `600 ${px}px "Segoe UI", system-ui, sans-serif`; while (g.measureText(text).width > 380 && --px > 16);
      g.fillText(text, 214, 180);
    }
    menu.replaceChildren(...(pics.logo ? [make('img', { src: logoUrl, alt: text })] : [make('img', { src: icon.toDataURL(), alt: '', className: 'mark' }), make('span', { textContent: text })]));
  };
  let logoUrl = '/brand/logo';
  const choose = (input, then) => { input.onchange = async () => {
    const file = input.files[0]; if (!file) return;
    try { then(await createImageBitmap(file)); say(''); draw(); } catch { input.value = ''; say('That file is not a picture. Choose a PNG, JPEG or WebP file.', true); }
  }; };
  // Small enough for the login page, and drawn anew so nothing hidden in the file is kept.
  const small = p => { const [w, h] = size(p), k = Math.min(1, 800 / w, 400 / h), c = canvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), ''); fit(c.getContext('2d'), p, 0, 0, c.width, c.height); return c; };
  choose(logoFile, p => { pics.logo = small(p); logoUrl = pics.logo.toDataURL(); noLogo.hidden = false; });
  choose(iconFile, p => { pics.icon = p; ownIcon = true; });
  const noLogo = make('button', { type: 'button', textContent: 'Remove logo', hidden: !pics.logo, onclick: () => { pics.logo = null; logoFile.value = ''; noLogo.hidden = true; draw(); } });
  name.oninput = colour.oninput = draw;

  const apply = async (path, body) => {
    say('Applying');
    const r = await api(path, body);
    if (!r.ok) return say(r.data.error, true);
    location.reload(); // the new name and icon are part of the page itself
  };
  const form = make('form', { className: 'card', id: 'brand-form', onsubmit: e => { e.preventDefault(); draw(); apply('/api/brand', { name: name.value, colour: colour.value, ownIcon, icon: base64(icon), banner: base64(banner), logo: pics.logo ? base64(small(pics.logo)) : null }); } },
    make('h2', { textContent: 'Your brand' }), make('p', { className: 'note', textContent: 'For this portal and the app on the TV. The rates themselves show the company name and logo from Settings.' }),
    make('div', { className: 'fields' }, field('Name', name, 'At most 30 characters. The TV shows it below the icon.'), field('Background', colour, 'Behind the icon and the logo in the TV app.'),
      field('Logo', logoFile, 'Wide works best. Without one, the name is written beside the icon.'), field('Icon', iconFile, 'Square works best. Without one, the logo or the first letter is used.')),
    make('div', { className: 'group' }, make('button', { className: 'go', textContent: 'Apply brand' }), noLogo,
      ...(brand.own ? [make('button', { type: 'button', className: 'danger', textContent: 'Back to the original', onclick: e => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to remove your brand'; return; } apply('/api/brand/reset', {}); } })] : [])), msg);
  const show = (title, ...what) => make('div', {}, make('h3', { textContent: title }), ...what);
  $('brand-view').replaceChildren(form, make('div', { className: 'card', id: 'brand-look' }, make('h2', { textContent: 'How it looks' }), show('Menu and login', menu), show('Browser tab and app icon', icon), show('On the home screen of the TV', banner)),
    make('div', { className: 'card' }, make('h2', { textContent: 'On the TVs' }), make('p', { textContent: 'New TVs get the app with your brand. TVs that already have it show an Update button on the TVs page. On Android 11 and older someone has to press Install on the TV.' })));
  draw();
}
