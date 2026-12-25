// Company details and logo. Shown in the preview while typing, on the TV only after Publish.
import { $, make, api, say, field, inLanguage, upload } from './ui.js';
import { LANGUAGES, direction } from '/shared/languages.js';

export function drawSettings({ version, settings, preview, published, languageChanged }) {
  const [first] = settings.languages;
  const box = {};
  const text = (key, lang) => {
    const i = make('input', { value: settings[key][lang] ?? '', maxLength: 200, autocomplete: 'off' });
    inLanguage(i, lang);
    i.oninput = () => { settings[key][lang] = i.value; preview(); };
    box[key] ??= i; return i;
  };
  const pair = (title, key) => make('fieldset', {}, make('legend', { textContent: title }),
    ...settings.languages.map(l => field(LANGUAGES[l], text(key, l))));

  const choose = (options, value, change) => {
    const s = make('select', { onchange: () => change(s.value) }, ...options.map(([v, t]) => make('option', { value: v, textContent: t })));
    s.value = value; return s;
  };
  const side = (i, name) => {
    const lang = choose(Object.entries(LANGUAGES).sort((a, b) => a[1].localeCompare(b[1])), settings.languages[i], v => {
      // Picking the language of the other side swaps the two.
      if (settings.languages[1 - i] === v) { settings.languages.reverse(); settings.directions.reverse(); }
      else { settings.languages[i] = v; settings.directions[i] = 'auto'; }
      drawSettings({ version, settings, preview, published, languageChanged }); preview(); languageChanged();
    });
    const words = { ltr: 'left to right', rtl: 'right to left' };
    const way = choose([['auto', `Automatic (${words[direction(settings.languages[i])]})`], ['ltr', 'Left to right'], ['rtl', 'Right to left']],
      settings.directions[i], v => { settings.directions[i] = v; preview(); });
    if (!i) { box.languages = lang; box.directions = way; }
    return make('div', {}, field(`${name} side`, lang), field(`${name} side, text direction`, way));
  };

  const logo = make('div', { className: 'logo' });
  const file = make('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
  box.logo = file;
  const showLogo = () => logo.replaceChildren(...(settings.logo ? [make('img', { src: `/media/${settings.logo}`, alt: 'Current logo' }),
    make('button', { type: 'button', textContent: 'Remove logo', onclick: () => { settings.logo = null; showLogo(); preview(); } })] : []));
  file.onchange = async () => {
    const id = await upload(file, 800, 300);
    if (id) { settings.logo = id; showLogo(); preview(); say('Logo added to the preview. Not on the TV yet.'); }
  };
  showLogo();

  const zones = Intl.supportedValuesOf('timeZone');
  if (!zones.includes(settings.timeZone)) zones.unshift(settings.timeZone);
  const zone = box.timeZone = make('select', { onchange: () => { settings.timeZone = zone.value; preview(); } },
    ...zones.map(z => make('option', { value: z, textContent: z.replaceAll('_', ' ') })));
  zone.value = settings.timeZone;
  const limit = box.changeLimit = make('input', { type: 'number', min: 0.1, max: 100, step: 'any', required: true, value: settings.changeLimit });
  limit.oninput = () => { settings.changeLimit = limit.valueAsNumber; };

  const form = make('form', { id: 'settings' },
    make('fieldset', {}, make('legend', { textContent: 'Languages on the TV' }), side(0, 'Left'), side(1, 'Right')),
    pair('Company name', 'company'), pair('Line below the name', 'welcome'), pair('Notice at the bottom', 'notice'),
    make('fieldset', {}, make('legend', { textContent: 'Logo' }), logo, field('Choose a picture', file, 'Shown in the middle at the top. A PNG with a see-through background looks best.')),
    make('fieldset', {}, make('legend', { textContent: 'Rates' }), field('Time zone', zone), field(`Text before the update time (${LANGUAGES[first]})`, text('updated', first)),
      field('Ask me to confirm changes above (%)', limit)));
  form.onsubmit = async e => {
    e.preventDefault(); say('Publishing');
    const r = await api('/api/settings/publish', { settings });
    if (!r.ok) { say(r.data.error, true); return box[r.data.key]?.focus(); }
    published();
  };
  $('settings-view').replaceChildren(form, passwordForm(), make('p', { className: 'note', textContent: `Version ${version}` }));
}

function passwordForm() {
  const input = (id, autocomplete, more) => make('input', { type: 'password', id, autocomplete, maxLength: 200, required: true, ...more });
  const old = input('old-password', 'current-password'), next = input('new-password', 'new-password', { minLength: 10 }), again = input('new-password-again', 'new-password');
  const msg = make('p'), go = make('button', { textContent: 'Change password' }); msg.setAttribute('role', 'status');
  const tell = (text, bad) => { msg.textContent = text; msg.className = bad ? 'error' : ''; };
  const form = make('form', { id: 'change-password' }, make('h2', { textContent: 'Password' }),
    make('p', { className: 'note', textContent: 'Changing it logs out every other browser. TVs stay connected.' }),
    make('input', { type: 'text', value: 'admin', autocomplete: 'username', hidden: true }),
    make('div', { className: 'fields' }, field('Your password now', old), field('New password', next, 'At least 10 characters.'), field('New password again', again)), go, msg);
  form.onsubmit = async e => {
    e.preventDefault();
    if (next.value !== again.value) { tell('The two new passwords are not the same.', true); return again.focus(); }
    go.disabled = true; tell('Changing');
    const r = await api('/api/password', { password: old.value, next: next.value });
    go.disabled = false;
    if (r.ok) { form.reset(); return tell('Password changed. All other browsers are logged out.'); }
    tell(r.data.error, true); old.focus();
  };
  return form;
}
