import { cleanTexts } from './languages.js';
import { artOf, isOccasion } from './occasions.js';

// What a design may contain, and the ready-made colour sets. Used by the server, the TV and the Design page.
export const COLOURS = { background: 'Background', text: 'Text and rates', accent: 'Name, codes and heading bar', onAccent: 'Text in the heading bar', band: 'Every second row' };
export const PLAIN = { occasion: 'none', greeting: {}, greetingSeconds: 0, watermark: null, slides: [] };
export const MAX_SLIDES = 20; // what designs from before the occasions lack
// A picture behind everything. Without its own picture it is the company logo. A ready-made poster can come with its greeting (words). Size 100 fits the whole screen, x and y are its middle, rows is how see-through every second row gets.
export const WATERMARK = { picture: null, strength: 10, size: 80, angle: 0, x: 50, y: 50, rows: 70, colour: 'original', repeat: false, words: false };
export const WATERMARK_LIMITS = { strength: { min: 1, max: 60 }, size: { min: 15, max: 200 }, angle: { min: -90, max: 90 }, x: { min: 0, max: 100 }, y: { min: 0, max: 100 }, rows: { min: 0, max: 100 } };
export const WATERMARK_COLOURS = { original: 'As in the picture', grey: 'Grey', washed: 'Washed out', white: 'All white', black: 'All black', theme: 'Colours of this design' }; // the last one is for ready-made posters
export const FLAG_SHAPES = { rounded: 'Rounded', square: 'Square', circle: 'Circle' };
export const TRANSITIONS = { fade: 'Fade', none: 'No effect' };
export const ROWS = { min: 3, max: 16 }, SECONDS = { min: 2, max: 600 };

const set = (name, background, text, accent, onAccent, band) => ({ name, theme: { background, text, accent, onAccent, band } });
export const PALETTES = [
  set('Green', '#f7f5ef', '#14302c', '#0d5c4d', '#ffffff', '#e6ede6'),
  set('Blue', '#ffffff', '#14233a', '#12508f', '#ffffff', '#e8eff7'),
  set('Burgundy', '#fbf6f3', '#33191d', '#7d1f33', '#ffffff', '#f3e6e4'),
  set('Night', '#0e1621', '#f4f7fa', '#ffc845', '#14202e', '#1a2635'),
  set('Night green', '#0b1f1a', '#f2f7f4', '#5fe0b0', '#0b1f1a', '#143029'),
  set('Black and white', '#ffffff', '#000000', '#1a1a1a', '#ffffff', '#ececec'),
];

// WCAG contrast, 1 to 21. Below 4.5 is hard to read.
export function contrast(a, b) {
  const light = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export const HARD = 4.5;
const mix = (under, over, part) => '#' + [1, 3, 5].map(i => Math.round(parseInt(under.slice(i, i + 2), 16) * (1 - part) + parseInt(over.slice(i, i + 2), 16) * part).toString(16).padStart(2, '0')).join('');
// The worst case: a part of the picture with exactly the colour of the letters on top of it.
export const watermarkHard = (theme, strength) => [theme.text, theme.accent].some(c => contrast(c, mix(theme.background, c, strength / 100)) < HARD);

// Sizes are drawn for 10 rows. Above 1.3 long names no longer fit.
export const textScale = rowsPerPage => Math.min(1.3, 10 / rowsPerPage);

export function cleanTheme(sent) {
  const theme = {};
  for (const k of Object.keys(COLOURS)) {
    if (typeof sent?.[k] !== 'string' || !/^#[0-9a-f]{6}$/i.test(sent[k])) return null;
    theme[k] = sent[k].toLowerCase();
  }
  return theme;
}
function cleanWatermark(sent, screens, known) {
  const wrong = error => ({ key: 'watermark', error });
  if (sent === null) return { watermark: null };
  const w = { ...WATERMARK, ...sent };
  if (typeof sent !== 'object') return wrong('The watermark is not valid.');
  if (w.picture !== null && !(known(w.picture))) return wrong('Upload the watermark picture again.');
  for (const [k, r] of Object.entries(WATERMARK_LIMITS)) if (!Number.isInteger(w[k]) || w[k] < r.min || w[k] > r.max) return wrong('Check the numbers of the watermark.');
  if (!Object.hasOwn(WATERMARK_COLOURS, w.colour) || typeof w.repeat !== 'boolean' || typeof w.words !== 'boolean') return wrong('Choose the watermark colours from the list.');
  if (!Array.isArray(w.on) || !w.on.length || new Set(w.on).size !== w.on.length || !w.on.every(x => screens.includes(x))) return wrong('Choose at least one screen for the watermark, or switch it off.');
  return { watermark: Object.fromEntries([...Object.keys(WATERMARK).map(k => [k, w[k]]), ['on', [...w.on]]]) };
}

// Only known fields are kept. The size stays as stored.
export function cleanDesign(sent, stored, boards, hasMedia) {
  const wrong = (key, error) => ({ key, error }), whole = (n, r) => Number.isInteger(n) && n >= r.min && n <= r.max;
  if (!sent || typeof sent !== 'object') return wrong(null, 'The design is missing.');
  const { name, occasion, greeting, greetingSeconds, watermark, slides } = { ...PLAIN, name: stored.name, ...sent };
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) return wrong('name', 'Give the design a name of at most 40 characters.');
  if (occasion !== 'none' && !isOccasion(occasion)) return wrong('occasion', 'Choose an occasion from the list.');
  const texts = cleanTexts(greeting, 60);
  if (!texts) return wrong('greeting', 'Keep the greeting to at most 60 characters.');
  if (greetingSeconds !== 0 && !whole(greetingSeconds, SECONDS)) return wrong('greetingSeconds', `Use ${SECONDS.min} to ${SECONDS.max} whole seconds.`);
  const known = id => typeof id === 'string' && (!!artOf(id) || hasMedia(id));
  if (!Array.isArray(slides) || slides.length > MAX_SLIDES || !slides.every(s => known(s?.poster))) return wrong('slides', `Choose a poster for every slide, at most ${MAX_SLIDES}.`);
  if (!slides.every(s => whole(s.seconds, SECONDS))) return wrong('slides', `Use ${SECONDS.min} to ${SECONDS.max} whole seconds for every slide.`);
  const mark = cleanWatermark(watermark, [...boards, 'greeting'], known);
  if (mark.error) return mark;
  const theme = cleanTheme(sent.theme);
  if (!theme) return wrong('theme', 'Choose every colour.');
  if (!Object.hasOwn(FLAG_SHAPES, sent.flagShape)) return wrong('flagShape', 'Choose a flag shape.');
  if (!Object.hasOwn(TRANSITIONS, sent.transition)) return wrong('transition', 'Choose how screens change.');
  const list = sent.screens;
  if (!Array.isArray(list) || !list.length || new Set(list.map(s => s?.board)).size !== list.length || !list.every(s => boards.includes(s?.board))) {
    return wrong('screens', 'Show at least one table on the TV.');
  }
  for (const s of list) {
    if (!whole(s.seconds, SECONDS)) return wrong('seconds', `Use ${SECONDS.min} to ${SECONDS.max} whole seconds.`);
    if (!whole(s.rowsPerPage, ROWS)) return wrong('rowsPerPage', `Use ${ROWS.min} to ${ROWS.max} rows on a screen.`);
  }
  return { design: { ...stored, name: name.trim(), occasion, greeting: texts, greetingSeconds, watermark: mark.watermark, slides: slides.map(({ poster, seconds }) => ({ poster, seconds })), theme, flagShape: sent.flagShape, transition: sent.transition,
    screens: list.map(({ board, rowsPerPage, seconds }) => ({ board, rowsPerPage, seconds })) } };
}
