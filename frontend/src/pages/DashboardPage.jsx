import { useEffect, useReducer, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import { DateRange, Select } from '../components/ui/Input'
import { ConfirmModal } from '../components/ui/Modal'
import DataTable from '../components/ui/Table'
import { get, post } from '../utils/api'
import { useAuth } from '../utils/AuthContext'
import { CLOSE_STATUS, asOptions } from '../utils/constants'
import { money } from '../utils/formatters'
import { DASHBOARD_TABLES, taskActions } from './tasks/columns'

const SIZES = [5, 10, 20, 30]

function TaskCard({ table, params, reload, hideEmpty, onCount, onRemove }) {
  const [count, setCount] = useState(null)
  return (
    <div className="card" hidden={hideEmpty && count === 0}>
      <DataTable id={table.id} title={table.title} url="tasks/" config size={5} sizes={SIZES} info={false} params={{ open: 1, ...table.params, ...params }} columns={table.columns} reload={reload}
        actions={taskActions(onRemove)} onCount={(n) => { setCount(n); onCount(table.id, n) }} />
    </div>
  )
}

export default function DashboardPage() {
  const { can } = useAuth()
  const [stats, setStats] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const [minutes, setMinutes] = useState(0)
  const [range, setRange] = useState({})
  const [text, setText] = useState('')
  const [search, setSearch] = useState('')
  const [hideEmpty, setHideEmpty] = useState(false)
  const [counts, setCounts] = useState({})
  const [removing, setRemoving] = useState(null)
  const typing = useRef()

  useEffect(() => { get('tasks/overview/').then(setStats).catch(() => {}) }, [reload])
  useEffect(() => {
    if (!minutes) return undefined
    const timer = setInterval(bump, minutes * 60000)
    return () => clearInterval(timer)
  }, [minutes])

  const params = { created_at__date__gte: range.from, created_at__date__lte: range.to, search: search || undefined }
  const card = (t) => <TaskCard key={t.id} table={t} params={params} reload={reload} hideEmpty={hideEmpty} onRemove={setRemoving} onCount={(id, n) => setCounts((c) => ({ ...c, [id]: n }))} />
  const empty = hideEmpty && Object.keys(counts).length === DASHBOARD_TABLES.length && Object.values(counts).every((n) => !n)
  const cards = [['opened', 'Total Opened Tasks', ''], ['closed_today', 'Total Closed Today', 'ok'], ['remaining_before', 'Total Remaining From Before', 'bad'], ['reassigned_to_others', 'Tasks Reassigned To other operators', ''], ['reassigned_from_others', 'Tasks Reassigned from other operators', 'bad'], ['over_one_day', 'Tasks duration > 1 day', 'ok']]
  return (
    <>
      <h2 className="page-title">Dashboard</h2>
      <div className="card stats">{cards.map(([key, label, tone]) => <div key={key}><b className={tone}>{stats ? stats[key] || (key === 'closed_today' || key === 'opened' ? 0 : '-') : '-'}</b><span>{label}</span></div>)}</div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h3 className="page-title m-0">Tasks Overview <Button kind="lg" icon="refresh" title="Reload Manager" onClick={bump} /></h3>
        <label className="flex items-center gap-2 font-semibold">AUTO REFRESH (mins) <Select className="field-auto" value={minutes} options={[{ id: 0, name: 'Off' }, ...asOptions([1, 3, 5, 10, 15, 30, 60])]} onChange={setMinutes} /></label>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 font-semibold"><input type="checkbox" className="switch" checked={hideEmpty} onChange={(e) => setHideEmpty(e.target.checked)} /> HIDE EMPTY</label>
          <input className="field field-auto" placeholder="Global Search" aria-label="Global Search" value={text} onChange={(e) => { setText(e.target.value); clearTimeout(typing.current); const v = e.target.value; typing.current = setTimeout(() => setSearch(v), 400) }} />
          <DateRange value={range} onChange={setRange} />
        </div>
      </div>
      {DASHBOARD_TABLES.slice(0, 2).map(card)}
      <div className="cards-2">{DASHBOARD_TABLES.slice(2, -1).map(card)}</div>
      {DASHBOARD_TABLES.slice(-1).map(card)}
      {empty && <p className="card text-center">No Tasks Available</p>}

      {can('Access WhiteLabel CRM Button') && <><h3 className="page-title">Whitelabels Overview</h3>
        <div className="card"><DataTable id="dash-whitelabels" title="Managed Whitelabels" url="whitelabels/" size={5} sizes={SIZES} info={false} reload={reload} params={{ managed: true }}
          columns={[['id', 'Whitelabel ID'], ['client', 'Client ID'], ['name', 'Whitelabel name'], ['pending_tasks', 'Task Details', (v) => <span className="warn">{v}</span>]]}
          actions={(w) => w.client && <><Link className="btn" to={`/tasks?client=${w.client}`}>ACCESS WL</Link><Link className="btn" to={`/clients/center/${w.client}`}>CLIENT</Link></>} /></div></>}

      <h3 className="page-title">Automates Tasks</h3>
      <div className="card"><DataTable id="dash-instant" title="Last 24 hrs Instant Payments" url="transactions/" config size={5} sizes={SIZES} info={false} reload={reload} params={{ instant: 1 }}
        columns={[['task', 'Task ID'], ['client', 'Client ID'], ['client_name', 'Client Name'], ['method_name', 'Method'], ['to_label', 'Account'], ['amount_requested', 'Requested Amount', money], ['amount_processed', 'Processed Amount', money], ['currency', 'Currency'], ['commission', 'Commission', money], ['status', 'Status'], ['created_at', 'Submitted', null, { sort: 'created_at' }]]} /></div>
      {removing && <ConfirmModal danger title="Delete task" confirm="Delete" text={`Task #${removing.id} (${removing.topic}) of ${removing.client_name} will be closed as Removed. This cannot be undone.`} onClose={() => setRemoving(null)}
        onConfirm={() => post(`tasks/${removing.id}/set_status/`, { status: CLOSE_STATUS.remove }).then(bump)} />}
    </>
  )
}
