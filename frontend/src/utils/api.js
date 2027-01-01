import axios from 'axios'

const KEY = 'crm.refresh'
let access = null
let refreshing = null
let onSignedOut = () => {}

export const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL })

export const tokens = {
  save(data) {
    access = data.access
    if (data.refresh) localStorage.setItem(KEY, data.refresh)
  },
  clear() {
    access = null
    localStorage.removeItem(KEY)
  },
  refresh: () => localStorage.getItem(KEY),
  onSignedOut: (fn) => { onSignedOut = fn },
}

export function refreshAccess() {
  // One refresh at a time: the old refresh token is blacklisted after use.
  refreshing ??= axios
    .post(`${import.meta.env.VITE_API_BASE_URL}auth/refresh/`, { refresh: tokens.refresh() })
    .then(({ data }) => tokens.save(data))
    .finally(() => { refreshing = null })
  return refreshing
}

api.interceptors.request.use((config) => {
  if (access) config.headers.Authorization = `Bearer ${access}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    if (response?.status !== 401 || config._retried || config.url.startsWith('auth/login')) throw error
    config._retried = true
    try {
      await refreshAccess()
    } catch {
      tokens.clear()
      onSignedOut()
      throw error
    }
    return api(config)
  },
)

export const get = (url, params) => api.get(url, { params }).then((r) => r.data)
export const post = (url, data) => api.post(url, data).then((r) => r.data)
export const patch = (url, data) => api.patch(url, data).then((r) => r.data)
export const put = (url, data) => api.put(url, data).then((r) => r.data)
export const del = (url) => api.delete(url).then((r) => r.data)

export async function download(url, filename) {
  const { data } = await api.get(url, { responseType: 'blob' })
  saveBlob(data, filename)
}

export function saveBlob(blob, filename) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}

/** DRF error -> { message, fields } */
export function readError(error) {
  const data = error?.response?.data
  if (!error?.response) return { message: 'The server cannot be reached.', fields: {} }
  if (Array.isArray(data)) return { message: data.join('\n'), fields: {} }
  if (data?.detail) return { message: String(data.detail), fields: {} }
  if (data && typeof data === 'object') {
    const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, [v].flat().map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')]))
    return { message: fields.non_field_errors || Object.entries(fields).map(([k, v]) => `${k.replaceAll('_', ' ')}: ${v}`).join('\n'), fields }
  }
  return { message: 'Something went wrong. Try again.', fields: {} }
}
