import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { EditableField, Info, MultiSelect, Select } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { statusClass } from '../../utils/formatters'

const ACCESS = [{ id: 1, name: 'Assigned' }, { id: 2, name: 'Filters' }, { id: 3, name: 'All' }]
const HELP = {
  1: 'Employees will get access to clients they are the assigned to, Managers will access to clients assigned to employees in their department',
  2: 'Employees and managers will get access to clients inside the allowed filters (Section below)',
  3: 'Employees and managers will get access to all the clients without any restriction',
}
const LEVELS = [{ id: 0, name: 'None' }, { id: 1, name: 'Read' }, { id: 2, name: 'Write' }]

function Permissions({ department, write }) {
  const { run } = useToast()
  const [features, setFeatures] = useState([])
  const [levels, setLevels] = useState({})
  const [group, setGroup] = useState('Core')
  const [text, setText] = useState('')
  const store = (rows) => setLevels(Object.fromEntries(rows.map((r) => [r.feature, r.level])))
  useEffect(() => { get('features/').then(setFeatures); get(`departments/${department.id}/permissions/`).then(store) }, [department.id])
  const set = async (feature, level) => { const r = await run(post(`departments/${department.id}/permissions/`, { feature, level }), 'Permission updated'); if (r) store(r) }
  const shown = features.filter((f) => f.group === group && f.name.toLowerCase().includes(text.toLowerCase()))
  return (
    <div className="card">
      <Tabs tabs={[...new Set(features.map((f) => f.group))].map((g) => [g, g])} value={group} onChange={setGroup} />
      <input className="field mb-3" placeholder="Search permissions" aria-label="Search permissions" value={text} onChange={(e) => setText(e.target.value)} />
      {shown.map((f) => (
        <div className="row-field" key={f.id}><span className="lbl">{f.name}</span><div className="val">{(f.action_id === 0 ? [LEVELS[0], { id: 2, name: 'Allowed' }] : LEVELS).map((l) => <label key={l.id} className="flex items-center gap-1"><input type="radio" name={`f${f.id}`} disabled={!write} checked={(levels[f.id] ?? 0) === l.id} onChange={() => set(f.id, l.id)} /> {l.name}</label>)}</div></div>
      ))}
    </div>
  )
}

function DepartmentPanel({ department: start, write, onChange, onDeleted }) {
  const lists = useLookups()
  const { run, ok } = useToast()
  const [d, setD] = useState(start)
  const [tab, setTab] = useState('details')
  const [cities, setCities] = useState([])
  const [removing, setRemoving] = useState(false)
  const filters = d.filters ?? {}
  const chosen = JSON.stringify(filters.countries ?? [])
  useEffect(() => { Promise.all(JSON.parse(chosen).map((c) => get('cities/', { country: c, limit: 500 }))).then((r) => setCities(r.flatMap((x) => x.results))) }, [chosen])
  const save = async (body) => { const r = await run(patch(`departments/${d.id}/`, body), 'Saved'); if (r) { setD(r); onChange() } return r }
  const M = (key, label, options, tools) => <div className="row-field" key={key}><span className="lbl">{label} {tools}</span><MultiSelect label={label} value={filters[key] ?? []} options={options} onChange={(v) => write && d.access_type === 2 && save({ filters: { ...filters, [key]: v } })} /></div>
  const clear = (key) => <Button kind="light" onClick={() => save({ filters: { ...filters, [key]: [] } })}>Clear</Button>
  return (
    <>
      <h3 className="page-title">Department: {d.name}</h3>
      <Tabs tabs={[['details', 'Details'], ['employees', 'Employees'], ['permissions', 'Permissions']]} value={tab} onChange={setTab} />
      {tab === 'details' && <>
        <div className="cards-2">
          <div className="card"><h4>Department Information</h4><Info label="Department ID">{d.id}</Info><EditableField label="Department Type" type="select" options={asOptions(['Sales', 'Operation', 'Custom'])} value={d.type} readOnly={!write} onSave={(v) => save({ type: v })} /><EditableField label="Department Name" value={d.name} readOnly={!write} onSave={(v) => save({ name: v })} /></div>
          {write && <div className="card"><h4>Action Bar</h4><div className="flex gap-2"><Button kind="red" onClick={() => setRemoving(true)}>DELETE</Button><Button kind={d.disabled ? 'green' : 'amber'} onClick={() => save({ disabled: !d.disabled })}>{d.disabled ? 'ENABLE' : 'DISABLE'}</Button><Button onClick={() => run(post(`departments/${d.id}/duplicate/`), 'Department duplicated').then(onChange)}>DUPLICATE</Button></div></div>}
        </div>
        <div className="card"><h4>Client Access <Select className="field-auto" aria-label="Client access" disabled={!write} value={d.access_type} options={ACCESS} onChange={(v) => save({ access_type: v })} /></h4><p>This section governs which clients will be viewed by employees in this department. Possible options are:</p><ul>{ACCESS.map((a) => <li key={a.id}><b className={a.id === d.access_type ? 'ok' : ''}>{a.name}:</b> {HELP[a.id]}</li>)}</ul></div>
        <div className="card" style={{ opacity: d.access_type === 2 ? 1 : 0.5 }}><h4>Filters</h4>
          <h4 className="mt-2">Countries and Languages</h4>{M('regions', 'Regions', lists.regions.map((r) => ({ id: r.name, name: r.name })))}{M('countries', 'Countries', lists.countries, clear('countries'))}{M('cities', 'Cities', cities, clear('cities'))}{M('languages', 'Languages', lists.languages)}
          <h4 className="mt-2">Clients</h4>{M('client_types', 'Clients Types', asOptions(['IB', 'Whitelabel', 'Individual']))}{M('platforms', 'Trading Platforms', lists.platforms)}{M('departments', 'Departments', lists.departments)}{M('client_states', 'Client States', lists.client_states)}{M('lead_statuses', 'Lead Statuses', lists.lead_statuses)}{M('client_statuses', 'Client Statuses', lists.client_statuses)}
          {M('trader_statuses', 'Trader Statuses', asOptions(['Not Funded', 'Active', 'Inactive', 'Trader', 'Funded']))}{M('whitelabel_statuses', 'Whitelabel Statuses', asOptions(['Independent', 'Managed', 'Disabled', 'Deleted']))}</div>
      </>}
      {tab === 'employees' && <div className="card"><DataTable id="department-employees" title="Employees" url="employees/" params={{ departments: d.id, is_deleted: false }} columns={[['id', 'ID'], ['name', 'Name'], ['email', 'Email'], ['role', 'Role'], ['status', 'Status'], ['country_name', 'Country'], ['supervisor_name', 'Manager'], ['department_names', 'Departments']]} actions={(e) => <Link className="btn" to={`/employees/${e.id}`}>OPEN</Link>} /></div>}
      {tab === 'permissions' && <Permissions department={d} write={write} />}
      {removing && <ConfirmModal danger confirm="Delete" typed={d.name} text="Employees must be moved to another department first." onClose={() => setRemoving(false)} onConfirm={() => del(`departments/${d.id}/`).then(() => { ok('Department deleted'); onDeleted() })} />}
    </>
  )
}

export default function DepartmentsPage() {
  const { can, reload: reloadLookups } = useAuth()
  const [open, setOpen] = useState(null)
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const write = can('Departments', 2)
  const changed = () => { bump(); reloadLookups() }
  return (
    <>
      <div className="card-head"><h2 className="page-title">All Departments</h2>{write && <Button onClick={() => setAdding(true)}>ADD NEW DEPARTMENT</Button>}</div>
      <div className="card"><DataTable id="departments" url="departments/" sizes={[10, 25, 50, 100]} reload={reload} columns={[['id', 'Id', null, { hidden: true }], ['name', 'Name', null, { sort: 'name' }], ['managers_count', 'Managers(s)', null, { sort: 'managers_count' }], ['employees_count', 'Employees(s)', null, { sort: 'employees_count' }], ['status', 'Department Status', (v) => <b className={statusClass(v)}>{v}</b>, { sort: 'disabled' }]]} actions={(d) => <Button onClick={() => setOpen(d)}>OPEN</Button>} /></div>
      {open && <DepartmentPanel key={open.id} department={open} write={write} onChange={changed} onDeleted={() => { setOpen(null); changed() }} />}
      {adding && <FormModal title="Add New Department" submit="Add" initial={{ type: 'Custom' }} onClose={() => setAdding(false)} onSubmit={(d) => post('departments/', d).then((r) => { setOpen(r); changed() })} fields={[{ name: 'type', label: 'Department Type', type: 'select', options: asOptions(['Sales', 'Operation', 'Custom']), required: true }, { name: 'name', label: 'Department Name', required: true }]} />}
    </>
  )
}
