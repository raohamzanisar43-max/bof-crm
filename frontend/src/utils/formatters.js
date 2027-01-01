export const money = (value) =>
  value === null || value === undefined || value === '' ? '' : Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const yesNo = (value) => (value ? 'YES' : 'NO')

export const na = (value) => (value === null || value === undefined || value === '' ? 'N/A' : value)

export const flag = (code) =>
  /^[A-Z]{2}$/i.test(code || '') ? String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : ''

/** Date -> YYYY-MM-DD in local time */
export const isoDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

export const statusClass = (status = '') =>
  /approved - closed|^approved|enabled|active|verified|success|paid$|completed/i.test(status) && !/not |in|un|dis/i.test(status.slice(0, 3))
    ? 'ok' : /not approved|declin|reject|removed|cancel|disabled|failed|expired|deleted|unpaid/i.test(status) ? 'bad' : 'warn'

const cell = (value) => {
  let text = value === null || value === undefined ? '' : String(value)
  // Excel runs cells that start with these characters as formulas
  if (/^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text))) text = `'${text}`
  return text
}

export const toCsv = (rows) => rows.map((row) => row.map((v) => `"${cell(v).replaceAll('"', '""')}"`).join(',')).join('\r\n')

export const toExcelHtml = (rows) => {
  const safe = (v) => cell(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  return `<html><head><meta charset="utf-8"></head><body><table border="1">${rows.map((r) => `<tr>${r.map((v) => `<td>${safe(v)}</td>`).join('')}</tr>`).join('')}</table></body></html>`
}
