import { useEffect, useReducer, useState } from 'react'
import Button from '../../components/ui/Button'
import Chart from '../../components/ui/Chart'
import { DateRange, Select } from '../../components/ui/Input'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, get } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { isoDate } from '../../utils/formatters'

export const HISTORY_COLUMNS = (who) => [['action', 'Action', null, { sort: 'action' }], ['status', 'Status', (v) => <b className={v === 'Success' ? 'ok' : 'bad'}>{v}</b>], ['subject_id', who], ['name', 'Name', null, { sort: 'name' }], ['ip', 'IP', null, { sort: 'ip' }], ['time', 'Time', null, { sort: 'time' }], ['details', 'Details']]

export default function LoginReportPage() {
  const { can } = useAuth()
  const { run } = useToast()
  const [side, setSide] = useState('client')
  const [range, setRange] = useState({ from: isoDate(new Date()), to: isoDate(new Date()) })
  const [hours, setHours] = useState([])
  const [success, setSuccess] = useState(null)
  const [blocked, setBlocked] = useState({})
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { get('login-history/hourly/', { side, time__date__gte: range.from, time__date__lte: range.to }).then(setHours).catch(() => {}) }, [side, range])
  useEffect(() => { if (can('Config')) get('blacklisted-ips/', { limit: 1000 }).then((r) => setBlocked(Object.fromEntries(r.results.map((b) => [b.ip, b.id])))).catch(() => {}) }, [can, reload])
  return (
    <>
      <Tabs tabs={[['client', 'Clients'], ['employee', 'Employees']]} value={side} onChange={setSide} />
      <div className="card"><div className="card-head"><h4>Hourly Activity</h4><DateRange value={range} onChange={setRange} /></div><Chart type="area" rows={hours} series={[{ key: 'count', name: 'Logins', color: '#458bc4' }]} /></div>
      <div className="card"><DataTable key={side} sizes={[10, 25, 50, 100]} id="login-history" title="Login Activity" url="login-history/" params={{ side, success: success ?? undefined }} columns={HISTORY_COLUMNS(side === 'client' ? 'Client ID' : 'Employee ID')}
        filters={<Select className="field-auto" aria-label="Result" placeholder="All" value={success} options={[{ id: true, name: 'Success' }, { id: false, name: 'Failed' }]} onChange={setSuccess} />}
        actions={(r) => blocked[r.ip] && can('Config', 2) && <Button kind="amber" onClick={() => run(del(`blacklisted-ips/${blocked[r.ip]}/`), 'IP unblocked').then(bump)}>Unblock</Button>} /></div>
    </>
  )
}
