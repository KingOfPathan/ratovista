import test from 'node:test';
import assert from 'node:assert/strict';
import { pick, direction } from '../shared/languages.js';

test('a missing translation shows another language instead of a gap', () => {
  assert.deepEqual(pick({ en: 'Euro', ar: 'اليورو' }, 'ar'), { text: 'اليورو', dir: 'rtl' });
  assert.deepEqual(pick({ en: 'Euro', ur: '' }, 'ur'), { text: 'Euro', dir: 'auto' });
  assert.deepEqual(pick(undefined, 'ur'), { text: '', dir: 'auto' });
  assert.equal(direction('fr'), 'ltr');
  assert.equal(pick({ en: 'Euro' }, 'en', 'rtl').dir, 'rtl', 'the chosen direction wins');
});
