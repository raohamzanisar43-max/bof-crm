import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { DateRange, Select } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { del, get, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { CompleteModal, ReminderModal } from './reminderForms'

export const REMINDER_COLUMNS = [
  ['id', 'Reminder ID', null, { sort: 'id' }], ['client', 'Client ID', null, { sort: 'client' }], ['client_name', 'Client Name'], ['email', 'Email'], ['phone', 'Phone'], ['outcome_type_name', 'Outcome'], ['outcome_status_name', 'Outcome Status'],
  ['outcome_date', 'Outcome Date'], ['outcome_time', 'Outcome Time'], ['reminder_date', 'Reminder Date', null, { sort: 'remind_at' }], ['reminder_time', 'Reminder Time'], ['remind_to_name', 'Remind To'], ['client_type', 'Client Type'],
  ['status', 'Reminder Status', null, { sort: 'status' }], ['created_by_name', 'Created By'], ['created_at', 'Creation Date', null, { sort: 'created_at' }], ['note', 'Note'], ['tags', 'Tags'],
]

export default function RemindersPage() {
  const { employees } = useLookups()
  const { user } = useAuth()
  const { ok, fail } = useToast()
  const [operator, setOperator] = useState(user.id)
  const [status, setStatus] = useState('Pending')
  const [range, setRange] = useState({})
  const [stats, setStats] = useState({})
  const [modal, setModal] = useState(null)
  const [picked, setPicked] = useState([])
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { get('reminders/overview/', { remind_to: operator ?? undefined }).then(setStats).catch(fail) }, [operator, reload, fail])
  const close = () => setModal(null)
  return (
    <>
      <div className="card-head"><h2 className="page-title">Reminders List</h2><Button kind="green" onClick={() => setModal({ kind: 'new' })}>New Reminder</Button></div>
      <div className="mb-2 text-right"><Select className="field-auto" aria-label="Operator" placeholder="All Operators" value={operator} options={employees} onChange={setOperator} /></div>
      <div className="card stats">{[['total_pending', 'Total Pending', 'warn'], ['today', 'Today', ''], ['next_7_days', 'Next 7 Days', ''], ['next_30_days', 'Next 30 Days', '']].map(([k, l, c]) => <div key={k}><b className={c}>{stats[k] ?? 0}</b><span>{l}</span></div>)}</div>
      <div className="card">
        <DataTable id="reminders" title="All" url="reminders/" config selectable onSelect={setPicked} reload={reload} columns={REMINDER_COLUMNS}
          params={{ remind_to: operator ?? undefined, status: status ?? undefined, remind_at__date__gte: range.from, remind_at__date__lte: range.to }}
          tools={picked.length > 0 && <Button kind="amber" onClick={() => setModal({ kind: 'bulk' })}>Bulk Edit ({picked.length})</Button>}
          filters={<><Select className="field-auto" aria-label="Status" placeholder="All" value={status} options={asOptions(['Pending', 'Completed', 'Deleted', 'Auto Removed'])} onChange={setStatus} /><DateRange value={range} onChange={setRange} /></>}
          actions={(r) => <><Link className="btn" to={`/clients/center/${r.client}`}>CLIENT</Link>{r.status === 'Pending' && <><Button kind="light" icon="edit" title="Edit reminder" onClick={() => setModal({ kind: 'edit', r })} /><Button kind="light" className="bad" icon="trash" title="Delete reminder" onClick={() => setModal({ kind: 'delete', r })} /><Button kind="light" className="ok" icon="tick" title="Complete reminder" onClick={() => setModal({ kind: 'complete', r })} /></>}</>} />
      </div>
      {modal?.kind === 'new' && <ReminderModal onDone={bump} onClose={close} />}
      {modal?.kind === 'edit' && <ReminderModal reminder={modal.r} onDone={bump} onClose={close} />}
      {modal?.kind === 'complete' && <CompleteModal reminder={modal.r} onDone={bump} onClose={close} />}
      {modal?.kind === 'delete' && <ConfirmModal danger confirm="Delete" text={`Delete reminder #${modal.r.id}?`} onClose={close} onConfirm={() => del(`reminders/${modal.r.id}/`).then(bump)} />}
      {modal?.kind === 'bulk' && <FormModal title={`Update ${picked.length} reminders`} onClose={close} onSubmit={(d) => post('reminders/bulk/', { ids: picked, action: d.action, value: d.action === 'reschedule' ? `${d.date}T${d.time}` : d.employee }).then((r) => { ok(`${r.updated} reminders updated`); bump() })}
        fields={[{ name: 'action', label: 'Action', type: 'select', required: true, options: [{ id: 'reschedule', name: 'Change Date/Time' }, { id: 'reassign', name: 'Change Remind To' }, { id: 'delete', name: 'Delete Reminders' }] },
          { name: 'employee', label: 'Remind To', type: 'select', options: employees, required: true, show: (v) => v.action === 'reassign' }, { name: 'date', label: 'Date', type: 'date', required: true, show: (v) => v.action === 'reschedule' }, { name: 'time', label: 'Time (UTC)', type: 'time', required: true, show: (v) => v.action === 'reschedule' }]} />}
    </>
  )
}
