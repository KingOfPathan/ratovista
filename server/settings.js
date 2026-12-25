// Checks what the Settings page sends. Only known fields are kept.
import { LANGUAGES, cleanTexts, hasText } from '../shared/languages.js';

const TEXTS = ['company', 'welcome', 'notice', 'updated'];
export const isZone = z => { if (typeof z !== 'string') return false; try { new Intl.DateTimeFormat('en', { timeZone: z }); return true; } catch { return false; } };

export function cleanSettings(sent, hasMedia) {
  const out = {}, wrong = (key, error) => ({ key, error });
  if (!sent || typeof sent !== 'object') return wrong(null, 'Settings are missing.');
  for (const k of TEXTS) {
    out[k] = cleanTexts(sent[k], 200);
    if (!out[k]) return wrong(k, 'Use at most 200 characters.');
  }
  if (!hasText(out.company)) return wrong('company', 'Type the company name in at least one language.');
  const l = sent.languages;
  if (!Array.isArray(l) || l.length !== 2 || l[0] === l[1] || !l.every(x => typeof x === 'string' && Object.hasOwn(LANGUAGES, x))) {
    return wrong('languages', 'Choose two different languages.');
  }
  const d = sent.directions;
  if (!Array.isArray(d) || d.length !== 2 || !d.every(x => ['auto', 'ltr', 'rtl'].includes(x))) return wrong('directions', 'Choose a text direction.');
  if (typeof sent.timeZone !== 'string' || !isZone(sent.timeZone)) return wrong('timeZone', 'Choose a time zone from the list.');
  if (typeof sent.changeLimit !== 'number' || !(sent.changeLimit >= 0.1 && sent.changeLimit <= 100)) return wrong('changeLimit', 'Use a number from 0.1 to 100.');
  // Exact to two decimals, because the rate check reads it as plain digits.
  const changeLimit = Math.round(sent.changeLimit * 100) / 100;
  if (sent.logo !== null && !(typeof sent.logo === 'string' && hasMedia(sent.logo))) return wrong('logo', 'Upload the logo again.');
  return { settings: { ...out, languages: [...l], directions: [...d], timeZone: sent.timeZone, changeLimit, logo: sent.logo } };
}

// The page turns every picture into a PNG first. Size in pixels matters: the TV stick has little memory.
export function readLogo(base64) {
  const data = Buffer.from(typeof base64 === 'string' ? base64 : '', 'base64');
  if (data.length < 33 || data.length > 2e6 || data.toString('hex', 0, 16) !== '89504e470d0a1a0a0000000d49484452') return null;
  const w = data.readUInt32BE(16), h = data.readUInt32BE(20);
  return w > 0 && h > 0 && w <= 1200 && h <= 1200 ? data : null;
}

// The brand of the portal and the TV app. The page draws icon and banner in exactly the size Android wants.
export function cleanBrand(sent) {
  const wrong = error => ({ error }), name = typeof sent.name === 'string' ? sent.name.replace(/[\p{C}\s]+/gu, ' ').trim() : '';
  if (!name || name.length > 30) return wrong('Type a name of at most 30 characters.');
  if (!/^#[0-9a-f]{6}$/i.test(sent.colour)) return wrong('Choose a background colour.');
  const icon = readLogo(sent.icon), banner = readLogo(sent.banner), logo = sent.logo === null ? null : readLogo(sent.logo);
  const is = (p, w, h) => p?.readUInt32BE(16) === w && p.readUInt32BE(20) === h;
  if (!is(icon, 192, 192) || !is(banner, 640, 360) || sent.logo !== null && !logo) return wrong('Choose the picture again.');
  return { brand: { name, colour: sent.colour, ownIcon: sent.ownIcon ? 1 : 0, icon, banner, logo } };
}

// A poster, up to the size of a TV. Photos come as JPEG, because a PNG of them is too large.
export function readPicture(base64) {
  const data = Buffer.from(typeof base64 === 'string' ? base64 : '', 'base64');
  if (data.length < 33 || data.length > 2e6) return null;
  const png = data.toString('hex', 0, 16) === '89504e470d0a1a0a0000000d49484452';
  const [w, h] = png ? [data.readUInt32BE(16), data.readUInt32BE(20)] : jpegSize(data);
  return w > 0 && h > 0 && w <= 1920 && h <= 1920 ? { data, type: png ? 'image/png' : 'image/jpeg' } : null;
}
function jpegSize(d) {
  if (d.readUInt16BE(0) !== 0xffd8) return [0, 0];
  for (let i = 2; i + 9 < d.length && d[i] === 0xff; i += 2 + d.readUInt16BE(i + 2)) {
    const m = d[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [d.readUInt16BE(i + 7), d.readUInt16BE(i + 5)];
  }
  return [0, 0];
}
