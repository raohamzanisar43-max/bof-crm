import axios from 'axios'

const KEY = 'portal.refresh'
const BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1/portal/'
let access = null
let refreshing = null
let onSignedOut = () => {}

const store = {
  get: () => { try { return localStorage.getItem(KEY) } catch { return null } },
  set: (value) => { try { if (value) localStorage.setItem(KEY, value); else localStorage.removeItem(KEY) } catch { /* private mode: signed in until the page closes */ } },
}

export const api = axios.create({ baseURL: BASE })

export const tokens = {
  save(data) { access = data.access; store.set(data.refresh) },
  clear() { access = null; store.set(null) },
  refresh: store.get,
  onSignedOut: (fn) => { onSignedOut = fn },
}

async function renew() {
  const used = tokens.refresh()
  try {
    tokens.save((await axios.post(`${BASE}auth/refresh/`, { refresh: used })).data)
  } catch (error) {
    // Another tab may have renewed it in the same moment: its token is in the store, so use that one
    await new Promise((done) => { setTimeout(done, 400) })
    const current = tokens.refresh()
    if (!current || current === used) throw error
    tokens.save((await axios.post(`${BASE}auth/refresh/`, { refresh: current })).data)
  }
}

export function refreshAccess() {
  refreshing ??= renew().finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.request.use((config) => {
  if (access) config.headers.Authorization = `Bearer ${access}`
  return config
})

const PUBLIC = /^auth\/(login|register|refresh|forgot|reset|crm-view)|^config|^link-click/
api.interceptors.response.use((r) => r, async (error) => {
  const { config, response } = error
  if (response?.status !== 401 || config._retried || PUBLIC.test(config.url)) throw error
  config._retried = true
  try { await refreshAccess() } catch (failed) {
    if (failed.response) { tokens.clear(); onSignedOut() } // offline is not signed out
    throw error
  }
  return api(config)
})

export const get = (url, params) => api.get(url, { params }).then((r) => r.data)
export const post = (url, data) => api.post(url, data).then((r) => r.data)
export const patch = (url, data) => api.patch(url, data).then((r) => r.data)

export function formData(values) {
  const data = new FormData()
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== null && value !== '') data.append(key, value)
  return data
}

export async function download(url, params) {
  const { data, headers } = await api.get(url, { params, responseType: 'blob' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = /filename="?([^";]+)/.exec(headers['content-disposition'] ?? '')?.[1] ?? 'document'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

/** DRF error -> { message, fields } */
export function readError(error) {
  const data = error?.response?.data
  if (!error?.response) return { message: 'The server cannot be reached.', fields: {} }
  if (Array.isArray(data)) return { message: data.join('\n'), fields: {} }
  if (data?.detail) return { message: String(data.detail), fields: {} }
  if (data && typeof data === 'object' && !(data instanceof Blob)) {
    const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, [v].flat().map(String).join(' ')]))
    return { message: fields.non_field_errors ?? '', fields }
  }
  return { message: 'Something went wrong. Try again.', fields: {} }
}
