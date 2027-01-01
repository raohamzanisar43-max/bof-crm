import { useReducer, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { Select } from '../../components/ui/Input'
import DataTable from '../../components/ui/Table'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { statusClass } from '../../utils/formatters'
import EmployeeForm from './FormPage'

const STATUS = [{ id: 'on', name: 'Enabled', q: { is_active: true, is_deleted: false } }, { id: 'off', name: 'Disabled', q: { is_active: false, is_deleted: false } }, { id: 'del', name: 'Deleted', q: { is_deleted: true } }]

export default function ListPage() {
  const { can } = useAuth()
  const { departments } = useLookups()
  const navigate = useNavigate()
  const [f, setF] = useState({ status: 'on' })
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  return (
    <>
      <h2 className="page-title">Employees List {can('New Operator Button') && <Button kind="green" onClick={() => setAdding(true)}>Add Employee</Button>}</h2>
      <div className="card"><DataTable sizes={[10, 25, 50, 100]} id="employees" url="employees/" reload={reload} params={{ ...STATUS.find((s) => s.id === f.status)?.q, role: f.role ?? undefined, departments: f.department ?? undefined }}
        filters={<><Select className="field-auto" aria-label="Status" placeholder="All Statuses" value={f.status} options={STATUS} onChange={(status) => setF({ ...f, status })} /><Select className="field-auto" aria-label="Role" placeholder="All Roles" value={f.role} options={[{ id: 'Employee', name: 'Employee' }, { id: 'Manager', name: 'Manager' }]} onChange={(role) => setF({ ...f, role })} /><Select className="field-auto" aria-label="Department" placeholder="All Departments" value={f.department} options={departments} onChange={(department) => setF({ ...f, department })} /></>}
        columns={[['id', 'Employee ID', null, { sort: 'id' }], ['name', 'Name', null, { sort: 'first_name' }], ['email', 'Email', null, { sort: 'email' }], ['status', 'Status', (v) => <b className={statusClass(v)}>{v}</b>], ['department_types', 'Department Types'], ['department_names', 'Departments'], ['role', 'Role', null, { sort: 'role' }], ['phone', 'Phone'], ['second_phone', 'Second Phone'], ['country_name', 'Country'], ['city_name', 'City'], ['language_names', 'Languages'], ['supervisor_name', 'Manager'], ['date_joined', 'Date Created', null, { sort: 'date_joined' }], ['created_by_name', 'Created By'], ['edited_by_name', 'Edited By'], ['edited_at', 'Last Edited', null, { sort: 'edited_at' }], ['username', 'Username', null, { sort: 'username' }], ['title', 'Title']]}
        actions={(e) => <Link className="btn" to={`/employees/${e.id}`}>OPEN</Link>} /></div>
      {adding && <EmployeeForm onClose={() => setAdding(false)} onDone={(e) => { bump(); navigate(`/employees/${e.id}`) }} />}
    </>
  )
}
