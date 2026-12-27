import { $, make, api, field } from './ui.js';

// Sends the file as it is. Answers { ok, data }.
export async function restore(path, file, headers = {}) {
  try {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', ...headers }, body: file });
    return { ok: r.ok, data: await r.json() };
  } catch { return { ok: false, data: { error: 'The server did not answer. Look at the page again before you retry.' } }; }
}
export function drawBackup(undo, saved = []) {
  const p = (textContent, className = '') => make('p', { textContent, className });
  // Each of these replaces everything, so each asks for the password again. work answers { ok, data }.
  const action = (id, name, busy, work, done, extra = []) => {
    const msg = p(''); msg.setAttribute('role', 'status');
    const password = make('input', { type: 'password', id, autocomplete: 'current-password', maxLength: 200, required: true }), go = make('button', { className: 'danger', textContent: name });
    return make('form', { onsubmit: async e => {
      e.preventDefault(); go.disabled = true; msg.className = ''; msg.textContent = busy;
      const r = await work(password.value);
      if (r.ok) { alert(done); location.reload(); return; }
      password.value = ''; msg.className = 'error'; msg.textContent = r.data.error; go.disabled = false; password.focus();
    } }, make('input', { type: 'text', value: 'admin', autocomplete: 'username', hidden: true }), make('div', { className: 'fields' }, ...extra, field('Your password', password)), go, msg);
  };
  const file = make('input', { type: 'file', id: 'backup-file', accept: '.backup', required: true });
  $('backup-view').replaceChildren(
    make('div', { className: 'card' }, make('h2', { textContent: 'Save a backup' }), p('One file with everything: designs, posters, colour sets, schedule, settings, your brand, all published rates, the audit log and your TVs.'),
      p('Keep it on another device, and keep it private. It holds your password in scrambled form and the key that signs your TV app.', 'note'), make('button', { type: 'button', className: 'go', textContent: 'Download backup', onclick: () => { location.href = '/api/backup'; } })),
    ...(saved.length ? [make('div', { className: 'card' }, make('h2', { textContent: 'Saved by itself before an update' }), p('The server keeps the last three. They are on the same disk as the rest, so they do not replace a backup on another device.'),
      make('ul', { className: 'saved' }, ...saved.map(b => make('li', {}, make('span', { textContent: `${new Date(b.at).toLocaleString()}, ${b.name.replace(/^before-update-(.+)-to-(.+)\.backup$/, (_, a, z) => `from ${a === 'older' ? 'an older version' : a} to ${z}`)}, ${(b.size / 1e6).toFixed(1)} MB` }),
        make('a', { href: `/api/backup/saved?name=${encodeURIComponent(b.name)}`, textContent: 'Download' })))))] : []),
    ...(undo ? [make('div', { className: 'card' }, make('h2', { textContent: 'Undo the last restore or reset' }), p(`A copy was saved by itself on ${new Date(undo).toLocaleString()}, just before everything was replaced. This brings it back. What you changed since then is lost.`),
      action('undo-password', 'Undo', 'Bringing it back', password => api('/api/backup/undo', { password }), 'Everything is as it was before. Check the rates before you publish them.'))] : []),
    make('div', { className: 'card' }, make('h2', { textContent: 'Bring a backup back' }), p('Replaces designs, colour sets, schedule, settings, your brand and the lists of currencies. The look goes to the TV at once. Rates come back as a draft, so no old rate reaches the TV. Use only backups you made yourself.'),
      p('The audit log, the published rates, your TVs and your password stay as they are now.', 'note'),
      action('restore-password', 'Restore', 'Checking the file and restoring', password => restore('/api/backup/restore', file.files[0], { 'X-Password': encodeURIComponent(password) }), 'Restored. Check the rates before you publish them.', [field('Backup file', file)])),
    make('div', { className: 'card' }, make('h2', { textContent: 'Start again with the original' }), p('Removes your designs, posters, colour sets, schedule, settings, brand and lists of currencies, and puts the original ones there. The original look goes to the TV at once.'),
      p('The TV keeps showing the last published rates. The audit log, your TVs and your password stay. On the Rates page the fields are empty, so nothing wrong can be published.', 'note'),
      action('reset-password', 'Reset everything', 'Resetting', password => api('/api/backup/reset', { password }), 'Everything is the original again. If this was a mistake, the Backup page can undo it.')),
    make('div', { className: 'card' }, make('h2', { textContent: 'Moving to another computer or a NAS' }), p('On the new server choose "Restore a backup instead" on its first page. Then everything moves, including the audit log and your password. TVs have to be added again if the address changes.')));
}
