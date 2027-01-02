import { useEffect, useState } from 'react'
import { get } from '../../utils/api'
import { dateTime } from '../../utils/formatters'
import { useSession } from '../../utils/Session'
import { Icon, Popover } from '../ui'

const KEY = 'portal.seen'
const read = () => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } }

export default function Notifications() {
  const { t, me } = useSession()
  const [rows, setRows] = useState([])
  const [seen, setSeen] = useState(read)
  useEffect(() => {
    const load = () => { if (!document.hidden) get('notifications/').then(setRows).catch(() => {}) }
    load()
    const timer = setInterval(load, 60000)
    return () => clearInterval(timer)
  }, [])
  const newest = rows[0]?.processed_at ?? ''
  const mark = () => { setSeen(newest); try { localStorage.setItem(KEY, newest) } catch { /* shown again next time */ } }
  return (
    <div onClick={mark}><Popover wide label={t('Notifications')} button={<><Icon name="bell-outline" size={20} />{newest > seen && <span className="dot" />}</>}>
      <div className="item"><b>{t('Notifications')}</b></div>
      {rows.map((r) => <div className="item" key={r.id}>{t(r.status === 'Approved' ? 'Your {type} request #{id} was approved.' : 'Your {type} request #{id} was declined.', { type: t(r.type), id: r.id })}{r.reason && <div className="muted">{r.reason}</div>}<div className="muted num">{dateTime(r.processed_at, me.time_zone)}</div></div>)}
      {!rows.length && <div className="item muted">{t('No notifications yet')}</div>}
    </Popover></div>
  )
}
