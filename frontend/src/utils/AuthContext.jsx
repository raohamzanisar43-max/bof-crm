import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { get, post, refreshAccess, tokens } from './api'

const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)
/** Dropdown data of the whole app, loaded once after login. */
export const useLookups = () => useContext(AuthContext).lookups

const EMPTY = {
  countries: [], languages: [], currencies: [], regions: [], time_zones: [], platforms: [], groups: [], account_types: [], departments: [], tags: [],
  document_types: [], kyc_rules: [], email_types: [], transaction_types: [], whitelabels: [], lookups: [], client_states: [], lead_statuses: [],
  client_statuses: [], task_topics: [], task_types: [], task_statuses: [], task_priorities: [], employees: [], images: {}, company_name: '',
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [lookups, setLookups] = useState(EMPTY)
  const [ready, setReady] = useState(false)

  const reload = useCallback(async () => {
    const [me, lists, employees] = await Promise.all([get('auth/me/'), get('lookups/'), get('employees/options/')])
    setLookups({ ...EMPTY, ...lists, employees })
    setUser(me)
  }, [])

  useEffect(() => {
    tokens.onSignedOut(() => setUser(null))
    const start = tokens.refresh() ? refreshAccess().then(reload).catch(() => tokens.clear()) : Promise.resolve()
    start.finally(() => setReady(true))
  }, [reload])

  const value = useMemo(() => ({
    user, lookups, ready, reload,
    async login(credentials) {
      tokens.save(await post('auth/login/', credentials))
      await reload()
    },
    async logout() {
      await post('auth/logout/', { refresh: tokens.refresh() }).catch(() => {})
      tokens.clear()
      setUser(null)
    },
    /** can('Campaigns') = read, can('Campaigns', 2) = write */
    can: (feature, level = 1) => !feature || user?.is_superuser || (user?.features?.[feature] ?? 0) >= level,
  }), [user, lookups, ready, reload])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
