// Starts the real app on a free port with an empty database.
import { example } from '../server/example.js';
import { openStore } from '../server/db.js';
import { createApp } from '../server/index.js';

export const CODE = 'TEST-CODE', PASSWORD = 'example password 1'; // for tests only

export async function start(t, { login = true, tvPort, tvApp, copyFile, ...more } = {}) {
  const store = openStore(':memory:');
  store.saveBoards(example.boards); // a new installation has empty rates, the tests need some
  const app = createApp(store, { setupCode: CODE, tvPort, tvApp, copyFile, ...more });
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); store.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  let cookie = '';
  const get = p => fetch(base + p, { headers: { Cookie: cookie } });
  const post = async (p, body = {}, type = 'application/json') => {
    if (/^\/api\/rates\/(draft|publish|load)$/.test(p) && !('base' in body)) body = { ...body, base: store.mark() }; // like a page that was loaded just now
    const r = await fetch(base + p, { method: 'POST', headers: { 'Content-Type': type, Cookie: cookie }, body: JSON.stringify(body) });
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return r;
  };
  if (login) await post('/api/setup', { code: CODE, password: PASSWORD });
  return { store, base, get, post, cookie: () => cookie, setCookie: c => { cookie = c; } };
}
