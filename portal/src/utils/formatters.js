export const money = (value, currency = '') => {
  if (value === null || value === undefined || value === '') return '—'
  const text = Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency ? `${text} ${currency}` : text
}

/** The API answers in UTC as "2027-01-02 10:00:00". Shown in the client's time zone. */
export const dateTime = (value, zone, withTime = true) => {
  if (!value) return '—'
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const date = new Date(plain ? `${value}T00:00:00Z` : `${value.replace(' ', 'T')}Z`)
  const options = { day: '2-digit', month: '2-digit', year: 'numeric', ...(withTime && !plain ? { hour: '2-digit', minute: '2-digit' } : {}) }
  try { return date.toLocaleString('en-GB', { ...options, timeZone: plain ? 'UTC' : zone || undefined }) } catch { return date.toLocaleString('en-GB', options) }
}

export const tone = (status = '') => {
  const s = status.toLowerCase()
  if (/^(approved|active|verified|open|submitted)/.test(s)) return 'ok'
  if (/^(declined|rejected|expired|disabled|cancel|not started|not verified)/.test(s)) return 'bad'
  return 'warn'
}

export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
