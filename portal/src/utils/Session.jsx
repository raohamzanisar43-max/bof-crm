import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { get, patch, post, refreshAccess, tokens } from './api'
import { translate } from './i18n'

const Context = createContext(null)
export const useSession = () => useContext(Context)

const saved = (key, fallback) => { try { return localStorage.getItem(key) || fallback } catch { return fallback } }
const keep = (key, value) => { try { localStorage.setItem(key, value) } catch { /* not remembered */ } }

export function SessionProvider({ children }) {
  const [config, setConfig] = useState(null)
  const [me, setMe] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | offline
  const [lang, setLang] = useState(() => saved('portal.lang', 'en'))
  const [theme, setTheme] = useState(() => saved('portal.theme', ''))

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; keep('portal.lang', lang) }, [lang])
  const shownTheme = theme || config?.brand.theme || 'dark'
  useEffect(() => { document.documentElement.dataset.theme = shownTheme; if (theme) keep('portal.theme', theme) }, [theme, shownTheme])
  useEffect(() => { // the button colour of the CRM's Branding page, with black or white text, whichever reads better
    const color = config?.brand.accent
    if (!color) return
    const light = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0)
    const { style } = document.documentElement
    style.setProperty('--accent', color); style.setProperty('--accent-ink', light > 0.179 ? '#000' : '#fff'); style.setProperty('--accent-soft', `${color}26`)
    style.setProperty('--accent-text', `color-mix(in srgb, ${color} 60%, var(--text))`)
  }, [config])

  const reload = useCallback(async () => { const data = await get('me/'); setMe(data); return data }, [])
  const signIn = useCallback(async (data) => { tokens.save(data); const row = await reload(); setLang(row.language_code) }, [reload])
  const logout = useCallback(async () => { await post('auth/logout/').catch(() => {}); tokens.clear(); setMe(null) }, [])

  const start = useCallback(async () => {
    setState('loading')
    try {
      const settings = await get('config/')
      setConfig(settings)
      document.title = settings.company_name || 'Client Portal'
      if (tokens.refresh()) await refreshAccess().then(reload).catch((e) => { if (!e.response) throw e; tokens.clear() })
      setState('ready')
    } catch { setState('offline') }
  }, [reload])
  useEffect(() => { tokens.onSignedOut(() => setMe(null)); start() }, [start])

  const lifetime = config?.session_life_time
  useEffect(() => { // signs out after this many seconds without activity, as set in the CRM
    if (!me || !lifetime) return undefined
    let timer
    const restart = () => { clearTimeout(timer); timer = setTimeout(logout, lifetime * 1000) }
    const events = ['pointerdown', 'keydown', 'scroll']
    events.forEach((e) => window.addEventListener(e, restart, { passive: true }))
    restart()
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, restart)) }
  }, [me, lifetime, logout])

  const value = useMemo(() => ({
    config, me, state, lang, theme: shownTheme, reload, signIn, logout, start,
    t: (text, values) => translate(lang, text, values),
    toggleTheme: () => setTheme(shownTheme === 'dark' ? 'light' : 'dark'),
    setLanguage(code) {
      setLang(code)
      const row = config?.languages.find((l) => l.code === code)
      if (me?.can_write && row) patch('me/', { language: row.id }).then(reload).catch(() => {})
    },
  }), [config, me, state, lang, shownTheme, reload, signIn, logout, start])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
