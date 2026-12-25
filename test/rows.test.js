import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanRows } from '../shared/rows.js'

const names = { en: 'US Dollar', ar: 'دولار أمريكي' }
const row = { id: 'a', code: 'USD', flag: 'us', names }
const stored = [{ ...row, name: names.en, values: { x: 0, extra: 9 } }]
function run(sent) {
  let n = 0
  return cleanRows(sent, stored, {
    columns: [{ key: 'x' }, { key: 'y' }],
    codes: new Set(['USD', 'EUR']), flags: new Set(['us']), newId: () => String(++n)
  })
}
const err = (index, key, message) => ({ index, key, message })
const bad = (sent, ...errors) => assert.deepEqual(run(sent), { rows: [], errors })

test('list limits', () => {
  for (const input of [null, {}, 'x', Array(201)])
    bad(input, err(null, null, 'The list is not valid.'))
  assert.deepEqual(run([]), { rows: [], errors: [] })
  assert.equal(run(Array(200).fill({ ...row, id: null })).rows.length, 200)
})

test('invalid entries and unreadable input', () => {
  for (const item of [null, 1, [], new Date(), Object.create(row)])
    bad([row, item], err(1, null, 'This row is not valid.'))
  assert.doesNotThrow(() => run([{ get code() { throw Error() } }]))
})

test('field errors discard valid rows', () => {
  for (const [code, names, flag] of [['XYZ', { en: ' ', ar: '' }, 'no'], [1, { en: {} }, false], [null, null, null], ['', { en: 'ok', ur: 'a'.repeat(61) }, 'x']]) {
    const result = run([row, { code, names, flag }])
    assert.deepEqual(result.rows, [])
    assert.deepEqual(new Set(result.errors), new Set([
      err(1, 'code', 'Use a three-letter ISO code.'),
      err(1, 'names', 'Type a name of at most 60 characters.'),
      err(1, 'flag', 'Choose a flag from the list.')
    ]))
  }
})

test('names can be in any known language, and one is enough', () => {
  const [r] = run([{ ...row, names: { fr: ' Dollar  US ', xx: 'dropped' } }]).rows
  assert.deepEqual([r.names, r.name], [{ fr: 'Dollar US' }, 'Dollar US'])
})

test('normalized rows keep only their own rates', () => {
  const sent = [
    { code: 'EUR', names, values: { x: 100 } },
    { ...row, code: ' usd ', names: { en: ' US \t Dollar ', ar: ' دولار  أمريكي ' }, values: { x: 7 }, extra: true },
    { ...row, id: 'unknown', flag: '' }
  ]
  const before = structuredClone({ sent, stored })
  const result = run(sent)
  assert.deepEqual(result, { errors: [], rows: [
    { ...row, name: names.en, id: '1', code: 'EUR', flag: '', values: { x: '', y: '' } },
    { ...row, name: names.en, values: { x: 0, y: '' } },
    { ...row, name: names.en, id: '2', flag: '', values: { x: '', y: '' } }
  ] })
  assert.notEqual(result.rows[1].values, stored[0].values)
  assert.deepEqual({ sent, stored }, before)
})

test('changed currency resets rates and still counts as using the id', () => {
  const changed = { ...row, code: 'EUR', names: { en: 'x'.repeat(60), ar: 'y' } }
  assert.deepEqual(run([changed]).rows, [
    { ...changed, id: '1', name: changed.names.en, values: { x: '', y: '' } }
  ])
  bad([changed, row], err(1, null, 'This row is in the list twice.'))
})
