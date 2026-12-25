// Draws the Ratovista logo files from one source. All shapes are our own, letters included, so no font or icon licence applies (D-052).
//   node brand/make.mjs
import { writeFileSync } from 'node:fs';
const INK = '#0B3B4A', LIGHT = '#F4F1E8', AMBER = '#F2A33A', DEEP_AMBER = '#C9720B';

// An R whose bowl is a screen with two rates on it. Drawn on 48 x 48: [path, width of the line, colour name]
const MARK = [['M12 38V11H36V28H12M25 28L35 38', 5, 'line'], ['M19 16.8H29.5M19 22.4H29.5', 3.2, 'rows']];
// Lowercase letters as lines between y 22 and 58: [width, path, room to the next letter]
const LETTERS = {
  r: [17, 'M0 22V58M0 40A18 18 0 0 1 17 22', 10], a: [36, 'M36 40A18 18 0 1 0 0 40A18 18 0 1 0 36 40M36 22V58', 14],
  t: [21, 'M8 8V47A11 11 0 0 0 19 58H21M0 22H21', 11], o: [36, 'M36 40A18 18 0 1 0 0 40A18 18 0 1 0 36 40', 10],
  v: [34, 'M0 22L17 58L34 22', 13], i: [0, 'M0 22V58M0 7V7.1', 14],
  s: [25, 'M24 28C21.5 23.5 17.5 22 13 22C6 22 2 25.5 2 31C2 37 7 39 13 40C20 41 25 43.5 25 49C25 55 19.5 58 13 58C7 58 3 56 1 51.5', 11],
};
const letters = []; let x = 4;
for (const c of 'ratovista') { const [w, d, room] = LETTERS[c]; letters.push([x, d]); x += w + room; }
const WORD = x - LETTERS.a[2] + 4;

const stroke = (d, w, c, more = '') => `<path d="${d}" stroke="${c}" stroke-width="${w}"${more}/>`;
const lines = body => `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
const mark = (tile, c) => `<rect width="48" height="48" rx="10" fill="${tile}"/>${lines(MARK.map(([d, w, n]) => stroke(d, w, c[n])).join(''))}`;
const word = c => lines(letters.map(([at, d]) => stroke(d, 8, c, ` transform="translate(${at})"`)).join(''));
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 4}" height="${h * 4}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Ratovista">${body}</svg>\n`;
const logo = (tile, c, text) => svg(100 + WORD, 80, `<g transform="translate(4 4) scale(1.5)">${mark(tile, c)}</g><g transform="translate(94)">${word(text)}</g>`);
const save = (path, text) => writeFileSync(new URL(`../${path}`, import.meta.url), text);

const onInk = { line: LIGHT, rows: AMBER }, onLight = { line: INK, rows: DEEP_AMBER };
save('web/icon.svg', svg(48, 48, mark(INK, onInk)));
save('web/logo.svg', logo(INK, onInk, INK));
save('brand/logo-on-dark.svg', logo(LIGHT, onLight, LIGHT));

// Icon and banner of the TV app. Android wants PNG: open them in a browser, draw them on a canvas of 192 x 192 and 640 x 360,
// and save that as android/res/drawable-xxxhdpi/icon.png and banner.png. The Brand page of the portal does the same for other brands.
const plain = c => lines(MARK.map(([d, w, n]) => stroke(d, w, c[n])).join(''));
const s = 0.66, left = (320 - (WORD * s + 53)) / 2; // 36 of mark, 17 between
save('brand/app-icon.svg', svg(48, 48, `<rect width="48" height="48" fill="${INK}"/>${plain(onInk)}`));
save('brand/app-banner.svg', svg(320, 180, `<rect width="320" height="180" fill="${INK}"/><g transform="translate(${left - 9.5 * 1.25} ${90 - 24.5 * 1.25}) scale(1.25)">${plain(onInk)}</g><g transform="translate(${left + 53} ${90 - 40 * s}) scale(${s})">${word(LIGHT)}</g>`));
