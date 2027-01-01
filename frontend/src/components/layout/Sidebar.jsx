import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../../utils/AuthContext'
import { MENU } from '../../utils/constants'
import { Icon } from '../ui/Button'

export default function Sidebar() {
  const { user, can } = useAuth()
  const { pathname } = useLocation()
  // The longest matching link wins, so /clients/new does not also mark /clients
  const links = MENU.flatMap((m) => m.children ?? [m])
  const current = links.filter((l) => pathname === l.to || (l.to !== '/' && pathname.startsWith(`${l.to}/`))).sort((a, b) => b.to.length - a.to.length)[0]?.to
  const group = MENU.find((m) => m.children?.some((c) => c.to === current))?.label
  const [open, setOpen] = useState(group)
  useEffect(() => { if (group) setOpen(group) }, [group])
  return (
    <aside className="sidebar">
      <div className="who"><NavLink to="/profile">{user.name}</NavLink></div>
      <div className="menu-title">Navigation</div>
      <nav>
        {MENU.map((item) => {
          const children = item.children?.filter((c) => can(c.feature))
          if (item.children ? !children.length : !can(item.feature)) return null
          if (!item.children) return <NavLink key={item.label} to={item.to} end className={`side-link ${current === item.to ? 'active' : ''}`}><Icon name={item.icon} />{item.label}</NavLink>
          const isOpen = open === item.label
          return (
            <div key={item.label}>
              <button type="button" aria-expanded={isOpen} className={`side-link ${isOpen ? 'active' : ''}`} onClick={() => setOpen(isOpen ? null : item.label)}>
                <Icon name={item.icon} />{item.label}<span className="chev"><Icon name={isOpen ? 'down' : 'right'} size={16} /></span>
              </button>
              {isOpen && <div className="side-sub">{children.map((c) => <NavLink key={c.to} to={c.to} className={current === c.to ? 'active' : ''}>{c.label}</NavLink>)}</div>}
            </div>
          )
        })}
      </nav>
    </aside>
  )
}
