// First-start content. Made-up rates and a placeholder company, never real ones.
// Arabic names still need confirming by an Arabic speaker (T-011).
import { isZone } from './settings.js';

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone; // some systems name one that does not exist
const fc = `US Dollar|USD|us|الدولار الأمريكي
Euro|EUR|eu|اليورو
British Pound|GBP|gb|الجنيه الإسترليني
Japanese Yen|JPY|jp|الين الياباني
Australian Dollar|AUD|au|الدولار الأسترالي
Canadian Dollar|CAD|ca|الدولار الكندي
Swiss Franc|CHF|ch|الفرنك السويسري
Chinese Yuan|CNY|cn|اليوان الصيني
Qatari Riyal|QAR|qa|الريال القطري
Malaysian Ringgit|MYR|my|الرينغيت الماليزي
Singapore Dollar|SGD|sg|الدولار السنغافوري
New Zealand Dollar|NZD|nz|الدولار النيوزيلندي
Pakistani Rupee|PKR|pk|الروبية الباكستانية
Indian Rupee|INR|in|الروبية الهندية
Philippine Peso|PHP|ph|البيزو الفلبيني
Kuwaiti Dinar|KWD|kw|الدينار الكويتي
Saudi Riyal|SAR|sa|الريال السعودي
Omani Rial|OMR|om|الريال العماني
Hong Kong Dollar|HKD|hk|الدولار الهونغ كونغي
Thai Baht|THB|th|البات التايلاندي`;
const remit = `India|INR|in|الهند
Pakistan|PKR|pk|باكستان
Philippines|PHP|ph|الفلبين`;

const rows = (text, value) => text.split('\n').map((line, i) => {
  const [en, code, flag, ar] = line.split('|');
  return { id: code, code, flag, name: en, names: { en, ar }, values: value(i) };
});

// Names offered when a currency is added.
export const known = Object.fromEntries(fc.split('\n').map(l => l.split('|')).map(([en, code, flag, ar]) => [code, { en, flag, ar }]));

export const example = {
  settings: {
    company: { en: 'Your Company', ar: 'شركتكم' },
    welcome: { en: 'Your licence or slogan', ar: 'الترخيص أو الشعار' },
    notice: { en: 'All rates are subject to change without prior notice', ar: 'جميع الأسعار عرضة للتغيير دون إشعار مسبق' },
    updated: { en: 'Rates updated', ar: 'آخر تحديث' },
    languages: ['en', 'ar'],
    directions: ['auto', 'auto'],
    timeZone: isZone(zone) ? zone : 'UTC',
    changeLimit: 10,
    logo: null,
  },
  boards: [
    { id: 'fc', title: { en: 'Foreign currency', ar: 'العملات الأجنبية' },
      columns: [{ key: 'buy', role: 'buy', decimals: 4, label: { en: 'We buy', ar: 'سعر الشراء' } },
        { key: 'sell', role: 'sell', decimals: 4, label: { en: 'We sell', ar: 'سعر البيع' } }],
      rows: rows(fc, i => ({ buy: `1.${10 + i}00`, sell: `1.${15 + i}00` })) },
    { id: 'remit', title: { en: 'Remittance', ar: 'الحوالات' },
      columns: [{ key: 'rate', role: 'plain', decimals: 4, label: { en: 'Rate', ar: 'السعر' } }],
      rows: rows(remit, i => ({ rate: `${20 + i}.0000` })) },
  ],
  design: {
    format: 1, name: 'Mirrored table', width: 1920, height: 1080, transition: 'fade',
    theme: { background: '#f7f5ef', text: '#14302c', accent: '#0d5c4d', onAccent: '#ffffff', band: '#e6ede6' },
    flagShape: 'rounded', occasion: 'none', greeting: {}, greetingSeconds: 0, watermark: null, slides: [],
    screens: [{ board: 'fc', rowsPerPage: 10, seconds: 5 }, { board: 'remit', rowsPerPage: 10, seconds: 5 }],
  },
};
