// The list of TVs, and adding one with the code it shows.
import { $, make, api, field, stack } from './ui.js';

const shown = (tv, latest) => !tv.online ? (tv.seen ? `Offline since ${new Date(tv.seen).toLocaleString()}` : 'Not connected yet')
  : !tv.showing ? 'Connected' : tv.showing.rates === latest.rates && tv.showing.design === latest.design ? 'Showing the latest' : 'Still showing an older version';

const STEPS = { sent: 'Update sent to the TV', download: 'The TV is downloading the update', allow: 'On the TV, allow this app to install updates', confirm: 'Press Install on the TV', cancelled: 'The update was cancelled on the TV', failed: 'The update did not work. Try again' };
const step = tv => tv.updating ? STEPS[tv.updating] : tv.canUpdate ? 'Update available' : '';

export function drawTvs({ tvs, latest, app, addresses }, refresh) {
  if (!$('tv-form')) {
    const input = (id, max, extra) => make('input', { id, maxLength: max, autocomplete: 'off', ...extra });
    const wrong = make('p', { id: 'tv-wrong', className: 'error' }); wrong.setAttribute('role', 'alert');
    const add = make('button', { className: 'go', textContent: 'Add TV' });
    const form = make('form', { id: 'tv-form' }, make('h2', { textContent: 'Add a TV' }),
      make('p', { textContent: 'Open the app on the TV. It shows an address and a code.' }),
      make('fieldset', {}, field('Address on the TV', input('tv-address', 20, { required: true, placeholder: '192.168.1.20' })),
        field('Code on the TV', input('tv-code', 10, { required: true, inputMode: 'numeric' })),
        field('Name', input('tv-name', 40, { required: true, placeholder: 'Front counter' })), field('Room (optional)', input('tv-room', 40)),
        field('Location or branch (optional)', input('tv-location', 40))), wrong, add);
    form.onsubmit = async e => {
      e.preventDefault(); wrong.textContent = ''; add.disabled = true; add.textContent = 'Asking the TV';
      const v = id => $(id).value;
      const r = await api('/api/tvs/add', { address: v('tv-address').trim(), code: v('tv-code').replace(/\s/g, ''), name: v('tv-name'), room: v('tv-room'), location: v('tv-location') });
      add.disabled = false; add.textContent = 'Add TV';
      if (!r.ok) { wrong.textContent = r.data.error; return; }
      form.reset(); refresh();
    };
    // The address a TV can reach. This PC calls itself localhost, which means something else on the TV.
    const here = /^(localhost|127\.)/.test(location.hostname) ? addresses : [location.hostname], port = location.port ? `:${location.port}` : '';
    const get = make('div', { id: 'tv-app' }, make('h2', { textContent: 'TV app' }), ...(app ? [
      make('p', { textContent: `Version ${app.version}, ${Math.ceil(app.size / 1024)} KB, for Android TV.` }), make('a', { href: '/app.apk', className: 'button', textContent: 'Download the TV app' }),
      make('h3', { textContent: 'On a new TV' }), make('ol', {}, make('li', {}, 'Open a browser or downloader app on the TV and type: ', ...here.flatMap((a, n) => [n ? ' or ' : '', make('strong', { textContent: `http://${a}${port}/app.apk` })])),
        make('li', { textContent: 'Open the downloaded file. Android asks once whether that app may install others. Allow it.' }), make('li', { textContent: `Open ${app.name} on the TV and add the TV above.` })),
      make('p', { className: 'note', textContent: 'Later versions are sent from the list above. On Android 11 and older, someone has to press Install on the TV with the remote. From Android 12 on it can work without that.' })] : [make('p', { textContent: 'This copy of the portal has no TV app in it.' })]));
    $('tvs-view').replaceChildren(make('div', { id: 'tv-list' }), form, get);
  }
  const text = JSON.stringify([tvs, latest, app]);
  if ($('tv-list').dataset.is === text) return; // unchanged, so a half-clicked button stays as it is
  $('tv-list').dataset.is = text;
  const row = tv => {
    const act = (label, path) => make('button', { textContent: label, onclick: async () => { const r = await api(path, { id: tv.id }); if (!r.ok) $('tv-wrong').textContent = r.data.error; refresh(); } });
    const identify = act('Identify', '/api/tvs/identify'), remove = act('Click again to remove', '/api/tvs/remove');
    const update = act('Update', '/api/tvs/update'); update.className = 'go';
    identify.disabled = update.disabled = !tv.online;
    const ask = make('button', { className: 'danger', textContent: 'Remove', onclick: () => ask.replaceWith(remove) });
    return make('tr', {}, make('td', { textContent: tv.name }), make('td', { textContent: [tv.location, tv.room].filter(Boolean).join(', ') }),
      make('td', {}, shown(tv, latest), ...(tv.online ? [] : [make('div', { className: 'last', textContent: 'Is the TV on and on this network? A VPN on the TV must allow the local network.' })])),
      make('td', {}, tv.app || 'Unknown', make('div', { className: 'last', textContent: step(tv) })), make('td', { className: 'tools' }, ...(tv.canUpdate ? [update] : []), identify, ask));
  };
  $('tv-list').replaceChildren(make('h2', { textContent: 'TVs' }), tvs.length
    ? make('div', { className: 'wide' }, stack(make('table', {}, make('tr', {}, ...['Name', 'Place', 'Now', 'App', 'Actions'].map(t => make('th', { textContent: t }))), ...tvs.map(row))))
    : make('p', { textContent: 'No TV added yet.' }));
}
export function tvSummary({ tvs, latest }) {
  if (!tvs.length) return 'No TV added yet';
  const online = tvs.filter(t => t.online), good = online.filter(t => t.showing?.rates === latest.rates && t.showing?.design === latest.design);
  if (tvs.length === 1) return `${tvs[0].name}: ${shown(tvs[0], latest).toLowerCase()}`;
  return `${good.length} of ${tvs.length} TVs show the latest`;
}
