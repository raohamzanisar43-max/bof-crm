import { TEXTS } from './texts'

const INDEX = { ar: 1, es: 2 }
const table = Object.fromEntries(Object.keys(INDEX).map((code) => [code, new Map()]))
for (const line of TEXTS.trim().split('\n')) {
  const parts = line.split('|')
  for (const [code, i] of Object.entries(INDEX)) table[code].set(parts[0], parts[i])
}

/** The English text is the key. A text without a translation is shown in English. */
export function translate(lang, text, values = {}) {
  const found = table[lang]?.get(text) ?? text ?? ''
  return String(found).replace(/\{(\w+)\}/g, (whole, name) => (name in values ? values[name] : whole))
}
