import { useEffect, useReducer, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { EditableField, Info } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { statusClass } from '../../utils/formatters'
import { HISTORY_COLUMNS } from './LoginReportPage'

export default function DetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { countries, departments, employees, languages } = useLookups()
  const { run, ok, fail } = useToast()
  const [e, setE] = useState(null)
  const [tab, setTab] = useState('profile')
  const [cities, setCities] = useState([])
  const [modal, setModal] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { setE(null); get(`employees/${id}/`).then(setE).catch(fail) }, [id, fail])
  useEffect(() => { if (e?.country) get('cities/', { country: e.country, limit: 500 }).then((r) => setCities(r.results)) }, [e?.country])
  if (!e) return <Spinner />
  const write = can('Operators List: Edit Operator', 2)
  const save = (field) => async (v) => { const r = await run(patch(`employees/${id}/`, { [field]: v }), 'Saved'); if (r) { setE(r); bump() } return r }
  const F = (name, label, type, options, allowed = true) => <EditableField label={label} type={type} options={options} value={e[name]} readOnly={!write || !allowed} onSave={save(name)} />
  const close = () => setModal(null)
  return (
    <>
      <h2 className="page-title"><Link to="/employees">Employees List</Link> / {e.name}</h2>
      <Tabs tabs={[['profile', 'Profile'], ['clients', 'Clients'], ['tasks', 'Tasks'], ['logs', 'Logs'], ...(can('Login Reporting') ? [['logins', 'Login History']] : []), ['notes', 'Comments']]} value={tab} onChange={setTab} />
      {tab === 'profile' && <div className="cards-2">
        <div><div className="card"><h4>Account Info</h4><Info label="Employee ID">{e.id}</Info>{F('first_name', 'First Name')}{F('middle_name', 'Middle Name')}{F('last_name', 'Last Name')}{F('email', 'Email', 'email', null, can('Change Operator Email'))}{F('phone', 'Phone')}{F('second_phone', 'Second Phone')}{F('country', 'Country', 'select', countries)}{F('city', 'City', 'select', cities)}{F('languages', 'Languages', 'multi', languages)}</div>
          <div className="card"><h4>Credentials</h4>{F('username', 'Username', 'text', null, can('Change Operator Username'))}<div className="row-field"><span className="lbl">Password</span><div className="val">••••••••{write && can('Change Operator Password') && <Button onClick={() => setModal('password')}>Change</Button>}</div></div><Info label="2FA">{e.totp_enabled ? 'Enabled' : 'Disabled'}</Info></div></div>
        <div>{write && <div className="card"><h4>Action Bar</h4><div className="flex flex-wrap gap-2"><Button kind={e.is_active ? 'amber' : 'green'} onClick={async () => { const r = await run(post(`employees/${id}/set_status/`, { active: !e.is_active }), 'Saved'); if (r) { setE(r); bump() } }}>{e.is_active ? 'DISABLE' : 'ENABLE'}</Button><Button onClick={() => setModal('duplicate')}>DUPLICATE</Button>{can('Operators List: Delete Operator') && !e.is_deleted && <Button kind="red" onClick={() => setModal('delete')}>DELETE</Button>}</div></div>}
          <div className="card"><h4>Job Info</h4><Info label="Status" className={statusClass(e.status)}>{e.status}</Info>{F('title', 'Position')}{F('departments', 'Departments', 'multi', departments)}{F('role', 'Role', 'select', asOptions(['Employee', 'Manager']))}{F('supervisor', 'Manager', 'select', employees.filter((x) => x.id !== e.id))}<Info label="Date Created">{e.date_joined}</Info><Info label="Created By">{e.created_by_name}</Info><Info label="Edited By">{e.edited_by_name}</Info><Info label="Last Edited">{e.edited_at}</Info></div></div>
      </div>}
      {tab === 'clients' && <div className="card"><DataTable id="employee-clients" title="Clients" url="clients/" params={{ manager: id }} columns={[['id', 'ID', null, { sort: 'id' }], ['name', 'Name'], ['email', 'Email'], ['state', 'State'], ['client_status', 'Client Status'], ['country_name', 'Country']]} actions={(c) => <Link className="btn" to={`/clients/center/${c.id}`}>CLIENT</Link>} /></div>}
      {tab === 'tasks' && <div className="card"><DataTable id="employee-tasks" title="Tasks" url="tasks/" params={{ assigned_to: id }} columns={[['id', 'Task ID', null, { sort: 'id' }], ['topic', 'Topic'], ['client_name', 'Client Name'], ['status', 'Status'], ['created_at', 'Created Date']]} actions={(t) => <Link className="btn" to={`/tasks/center/${t.id}`}>TASK</Link>} /></div>}
      {tab === 'logs' && <div className="card"><DataTable id="employee-logs" title="Logs" url="employee-logs/" params={{ employee: id }} reload={reload} search={false} columns={[['id', 'ID'], ['created_at', 'Date'], ['created_by_name', 'Created By'], ['note', 'Note']]} /></div>}
      {tab === 'logins' && <div className="card"><DataTable id="employee-logins" title="Login Activity" url="login-history/" params={{ side: 'employee', subject_id: id }} columns={HISTORY_COLUMNS('Employee ID')} /></div>}
      {tab === 'notes' && <div className="card"><DataTable id="employee-notes" title="Comments" url="employee-comments/" params={{ employee: id }} reload={reload} search={false} columns={[['created_at', 'Date'], ['author_name', 'Created By'], ['note', 'Comment']]} tools={can('Employee List', 2) && <Button kind="green" onClick={() => setModal('note')}>New Comment</Button>} /></div>}
      {modal === 'password' && <FormModal title="Change password" onClose={close} onSubmit={(d) => patch(`employees/${id}/`, d).then(() => ok('Password changed'))} fields={[{ name: 'password', label: 'New password', type: 'password', required: true }]} />}
      {modal === 'duplicate' && <FormModal title={`Duplicate ${e.name}`} onClose={close} onSubmit={(d) => post(`employees/${id}/duplicate/`, d).then((r) => navigate(`/employees/${r.id}`))} fields={[{ name: 'username', label: 'Username', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'password', label: 'Password', type: 'password', required: true }]} />}
      {modal === 'note' && <FormModal title="New Comment" onClose={close} onSubmit={(d) => post('employee-comments/', { ...d, employee: id }).then(bump)} fields={[{ name: 'note', label: 'Comment', type: 'textarea', required: true }]} />}
      {modal === 'delete' && <ConfirmModal danger confirm="Delete" typed={e.username} text={`${e.name} can no longer sign in.`} onClose={close} onConfirm={() => del(`employees/${id}/`).then(() => navigate('/employees'))} />}
    </>
  )
}
