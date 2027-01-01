import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { get, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { Icon } from '../ui/Button'
import { ClientSelect } from '../ui/Input'
import SecurityModal from './SecurityModal'

function Menu({ label, trigger, children }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  return (
    <div ref={box} className="relative" onBlur={(e) => !box.current.contains(e.relatedTarget) && setOpen(false)}>
      <button type="button" aria-label={label} aria-expanded={open} className="nav-item" onClick={() => setOpen(!open)}>{trigger}</button>
      {open && <div className="menu" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  )
}

export default function Navbar({ onToggle }) {
  const { user, logout, can } = useAuth()
  const navigate = useNavigate()
  const { images, company_name: company } = useLookups()
  const [center, setCenter] = useState({ unread: 0, due_reminders: [] })
  const [items, setItems] = useState([])
  const [security, setSecurity] = useState(false)

  useEffect(() => {
    const load = () => Promise.all([get('notifications/center/'), get('notifications/', { limit: 10, read: false })]).then(([c, n]) => { setCenter(c); setItems(n.results) }).catch(() => {})
    load()
    const timer = setInterval(load, 60000)
    return () => clearInterval(timer)
  }, [])

  return (
    <header className="topbar">
      <Link to="/" className="logo-box"><img src={images[1] || '/logo.png'} alt={company || 'Home'} /></Link>
      <button type="button" className="menu-toggle" aria-label="Toggle menu" onClick={onToggle}><Icon name="menu" size={24} /></button>
      {can('Global Search Filter') && <div className="hidden md:block" style={{ width: 170 }}><ClientSelect placeholder="Search" onChange={(c) => c && navigate(`/clients/center/${c.id}`)} /></div>}
      <div className="ml-auto flex items-center pr-3">
        <Menu label="Language" trigger={<><img src="/us.jpg" alt="" height="12" style={{ height: 12 }} /><span className="hidden md:inline">English <Icon name="down" size={14} /></span></>}><button type="button">🇺🇸 English</button></Menu>
        <Menu label={`Notifications: ${center.unread}`} trigger={<><Icon name="bell" size={22} />{center.unread > 0 && <span className="badge" style={{ background: '#d57171', borderRadius: 10 }}>{center.unread}</span>}</>}>
          <div style={{ width: 300 }}>
            {center.due_reminders.map((r) => <Link key={`r${r.id}`} to={`/clients/center/${r.client}?tab=comments`}>{r.text}<br /><small className="bad">{r.remind_at}</small></Link>)}
            {items.map((n) => <Link key={n.id} to={n.task ? `/tasks/center/${n.task}` : n.client ? `/clients/center/${n.client}` : '/reminders'}>{n.text}<br /><small>{n.created_at}</small></Link>)}
            {!items.length && !center.due_reminders.length && <p className="px-4 py-2">No notifications</p>}
            <button type="button" onClick={() => post('notifications/clear/').then(() => { setItems([]); setCenter((c) => ({ ...c, unread: c.due_reminders.length })) })}>Clear All</button>
            <Link to="/notifications">View all</Link>
          </div>
        </Menu>
        <Menu label="Account" trigger={<><Icon name="user" size={25} /><span className="hidden md:inline">{user.name} <Icon name="down" size={14} /></span></>}>
          <p className="px-4 py-1 font-bold">Welcome !</p>
          <Link to="/profile">Edit Profile</Link>
          <button type="button" onClick={() => setSecurity(true)}>Security</button>
          <button type="button" onClick={logout}>Logout</button>
        </Menu>
      </div>
      {security && <SecurityModal onClose={() => setSecurity(false)} />}
    </header>
  )
}
