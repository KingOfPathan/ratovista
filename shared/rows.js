// Checks the list of currencies a browser sends. Written by Codex, reviewed by Claude.
import { cleanTexts, hasText } from './languages.js'

const own = (obj, key) => obj != null && Object.hasOwn(obj, key) ? obj[key] : undefined
const trim = value => typeof value === 'string' ? value.trim() : ''

function plain(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === null || proto === Object.prototype
}

export function cleanRows(sent, stored, { columns, codes, flags, newId }) {
  const errors = []
  const pending = []
  const byId = new Map(stored.map(row => [row.id, row]))
  const seen = new Set()
  let length
  try {
    length = Array.isArray(sent) ? sent.length : -1
  } catch {
    length = -1
  }
  if (!Number.isInteger(length) || length < 0 || length > 200) {
    return { rows: [], errors: [{ index: null, key: null, message: 'The list is not valid.' }] }
  }

  for (let index = 0; index < length; index++) {
    const error = (key, message) => errors.push({ index, key, message })
    try {
      const item = own(sent, index)
      if (!plain(item)) {
        error(null, 'This row is not valid.')
        continue
      }
      const id = own(item, 'id')
      const previous = typeof id === 'string' && byId.get(id)
      if (previous) {
        if (seen.has(id)) error(null, 'This row is in the list twice.')
        seen.add(id)
      }
      const code = trim(own(item, 'code')).toUpperCase()
      if (!code || !codes.has(code)) error('code', 'Use a three-letter ISO code.')

      const names = cleanTexts(own(item, 'names'), 60)
      if (!hasText(names)) error('names', 'Type a name of at most 60 characters.')
      const flag = Object.hasOwn(item, 'flag') ? item.flag : ''
      if (flag !== '' && !flags.has(flag)) error('flag', 'Choose a flag from the list.')
      pending.push({ code, names, flag, keep: previous && previous.code === code ? previous : null })
    } catch {
      error(null, 'This row is not valid.')
    }
  }
  if (errors.length) return { rows: [], errors }
  const rows = pending.map(({ code, names, flag, keep }) => ({
    id: keep ? keep.id : newId(),
    code, flag, name: Object.values(names).find(Boolean), names,
    values: Object.fromEntries(columns.map(({ key }) => [key, own(keep?.values, key) ?? '']))
  }))
  return { rows, errors }
}
