import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { CRM_VERSION } from '../../utils/constants'
import Navbar from './Navbar'
import Sidebar from './Sidebar'

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const { pathname } = useLocation()
  const { logout } = useAuth()
  const { session_life_time: lifetime } = useLookups()
  useEffect(() => { // Config > Session > Timeout: sign out after this many seconds without activity
    if (!lifetime) return undefined
    let timer
    const restart = () => { clearTimeout(timer); timer = setTimeout(logout, lifetime * 1000) }
    const events = ['pointerdown', 'keydown', 'scroll']
    events.forEach((e) => window.addEventListener(e, restart, { passive: true }))
    restart()
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, restart)) }
  }, [lifetime]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (window.innerWidth <= 900) setCollapsed(false) }, [pathname])
  useEffect(() => {
    const license = Number(import.meta.env.VITE_LIVECHAT_LICENSE)
    if (!license || window.__lc) return
    window.__lc = { license }
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://cdn.livechatinc.com/tracking.js'
    document.head.append(script)
  }, [])
  return (
    <div className={collapsed ? 'collapsed' : ''}>
      <Navbar onToggle={() => setCollapsed(!collapsed)} />
      <Sidebar />
      <main className="content"><Outlet /><footer className="footer">CRM Version {CRM_VERSION}</footer></main>
    </div>
  )
}
