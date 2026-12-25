import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt), COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const sha256 = data => createHash('sha256').update(data).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');
export const newSetupCode = () => randomBytes(4).toString('hex').toUpperCase().replace(/(.{4})/, '$1-');
export const sameText = (a, b) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 32, COST)).toString('hex')}`;
}
export async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':').map(x => Buffer.from(x, 'hex'));
  return timingSafeEqual(await derive(password, salt, 32, COST), hash);
}

// Counted before the password is checked, so many tries at once do not slip through.
// ponytail: kept in memory, so a restart clears it. Store it if the server ever faces the internet.
export function createLimiter(max = 5, waitMs = 5 * 60 * 1000) {
  const tries = new Map();
  return {
    allow(who) {
      const now = Date.now();
      for (const [k, t] of tries) if (now - t.at > waitMs) tries.delete(k);
      const t = tries.get(who) ?? { count: 0, at: now };
      if (t.count >= max) return false;
      tries.set(who, { count: t.count + 1, at: now });
      return true;
    },
    left: who => max - (tries.get(who)?.count ?? 0),
    clear: who => tries.delete(who),
  };
}
