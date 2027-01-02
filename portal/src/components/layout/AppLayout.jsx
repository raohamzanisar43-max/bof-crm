import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { initials } from '../../utils/formatters'
import { useSession } from '../../utils/Session'
import { Icon, Status } from '../ui'
import Notifications from './Notifications'
import { Logo, Preferences } from './Preferences'
import { Popover } from '../ui'

const MENU = [
  { icon: 'monitor-dashboard', label: 'Dashboard', to: '/' },
  { icon: 'view-dashboard', label: 'Trading Accounts', to: '/accounts' },
  { icon: 'clipboard-check-outline', label: 'Profile', children: [['Edit Profile', '/profile'], ['Documents', '/documents'], ['Questionnaire', '/questionnaire'], ['Requests', '/requests']] },
  { icon: 'account-star-outline', label: 'Experts', children: [['Opened Trades', '/trades'], ['Experts', '/experts']] },
  { icon: 'chart-multiple', label: 'Funds', children: [['Deposit, Withdraw And Transfer', '/funds'], ['Transaction History', '/history'], ['Payment Details', '/payment-details']] },
  { icon: 'download', label: 'Trading Platforms', to: '/platforms' },
  { icon: 'message-text', label: 'Contact Us', to: '/contact' },
]
const BOTTOM = [['monitor-dashboard', 'Dashboard', '/'], ['cash-plus', 'Deposit', '/funds'], ['view-dashboard', 'Accounts', '/accounts'], ['account-outline', 'Profile', '/profile']]

function Group({ item }) {
  const { t } = useSession()
  const { pathname } = useLocation()
  const inside = item.children.some(([, to]) => to === pathname)
  const [open, setOpen] = useState(inside)
  useEffect(() => { if (inside) setOpen(true) }, [inside])
  return <><button type="button" className="side" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={item.icon} />{t(item.label)}<span className="chev"><Icon name={open ? 'chevron-up' : 'chevron-down'} /></span></button>{open && <div className="sub">{item.children.map(([label, to]) => <NavLink key={to} to={to} className="side">{t(label)}</NavLink>)}</div>}</>
}

export default function AppLayout() {
  const { me, t, logout } = useSession()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [pathname])
  return (
    <div className={menu ? 'menu-open' : ''}>
      <div className="topbar">
        <button type="button" className="tool only-small" aria-label={t('Menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="menu" size={22} /></button>
        <Logo /><Notifications /><Preferences />
        <Popover label={t('My profile')} button={<><span className="avatar">{initials(me.name).slice(0, 1)}</span><span className="hide-small">{me.name}</span></>}>
          <Link to="/profile"><Icon name="account-outline" />{t('Edit Profile')}</Link><button type="button" onClick={logout}><Icon name="logout" flip />{t('Logout')}</button>
        </Popover>
      </div>
      <div className="shell">
        <aside className="sidebar">
          <div className="who"><span className="avatar">{initials(me.name)}</span><b>{me.name}</b><span className="muted">{t('Profile ID')}: {me.id}</span><Status value={me.verified ? 'Verified' : 'Not Verified'} /></div>
          <nav aria-label={t('Menu')}>{MENU.map((item) => (item.children ? <Group key={item.label} item={item} /> : <NavLink key={item.to} to={item.to} end className="side"><Icon name={item.icon} />{t(item.label)}</NavLink>))}</nav>
        </aside>
        <div className="scrim" onClick={() => setMenu(false)} />
        <main className="content">
          {me.opened_by && <div className="notice"><Icon name="eye-outline" />{t('Opened from the CRM by {name}.', { name: me.opened_by })} {me.can_write ? t('Your changes are logged under your name.') : t('Read only.')}</div>}
          <Outlet />
        </main>
      </div>
      <nav className="bottom" aria-label={t('Quick links')}>{BOTTOM.map(([icon, label, to]) => <NavLink key={to} to={to} end><Icon name={icon} size={21} />{t(label)}</NavLink>)}</nav>
    </div>
  )
}
