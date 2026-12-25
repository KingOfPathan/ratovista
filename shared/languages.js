// Every language that can be shown, and how a text is chosen. Used by server, TV and PC pages.
const RTL = ['ar', 'fa', 'he', 'ku', 'ps', 'sd', 'ug', 'ur', 'dv'];
export const LANGUAGES = {
  am: 'Amharic', ar: 'Arabic', az: 'Azerbaijani', bn: 'Bengali', zh: 'Chinese', nl: 'Dutch', dv: 'Dhivehi', en: 'English', fil: 'Filipino', fr: 'French',
  ka: 'Georgian', de: 'German', el: 'Greek', gu: 'Gujarati', he: 'Hebrew', hi: 'Hindi', id: 'Indonesian', it: 'Italian', ja: 'Japanese',
  kn: 'Kannada', kk: 'Kazakh', ko: 'Korean', ku: 'Kurdish (Arabic script)', ms: 'Malay', ml: 'Malayalam', mr: 'Marathi', ne: 'Nepali', ps: 'Pashto', fa: 'Persian',
  pl: 'Polish', pt: 'Portuguese', pa: 'Punjabi', ro: 'Romanian', ru: 'Russian', sd: 'Sindhi', si: 'Sinhala', so: 'Somali', es: 'Spanish', sw: 'Swahili',
  ta: 'Tamil', te: 'Telugu', th: 'Thai', tr: 'Turkish', uk: 'Ukrainian', ur: 'Urdu', ug: 'Uyghur', uz: 'Uzbek', vi: 'Vietnamese',
};
export const direction = lang => (RTL.indexOf(lang) >= 0 ? 'rtl' : 'ltr');

// Settings saved by an older version lack these.
export const complete = settings => Object.assign({ logo: null, languages: ['en', 'ar'], directions: ['auto', 'auto'], updated: { en: 'Rates updated' } }, settings);

// The text in this language, or in any other one, because a gap beside a rate is worse.
// A direction chosen in Settings wins over the usual one of the language.
export function pick(texts, lang, chosen) {
  const fixed = chosen && chosen !== 'auto' ? chosen : '';
  if (texts && texts[lang]) return { text: texts[lang], dir: fixed || direction(lang) };
  const other = Object.keys(texts || {}).filter(k => texts[k])[0];
  return { text: other ? texts[other] : '', dir: fixed || 'auto' };
}

// Texts sent by a browser: known languages only, tidy spaces. Returns null when something is wrong.
export function cleanTexts(sent, max) {
  if (!sent || typeof sent !== 'object') return null;
  const out = {};
  for (const lang of Object.keys(sent)) {
    if (!Object.prototype.hasOwnProperty.call(LANGUAGES, lang)) continue;
    if (typeof sent[lang] !== 'string') return null;
    const text = sent[lang].trim().replace(/\s+/g, ' ');
    if (Array.from(text).length > max) return null;
    out[lang] = text;
  }
  return out;
}
export const hasText = texts => !!texts && Object.values(texts).some(Boolean);
