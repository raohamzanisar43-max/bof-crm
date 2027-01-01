import { useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import { ConfirmModal, FormModal } from '../../../components/ui/Modal'
import DataTable from '../../../components/ui/Table'
import Tabs from '../../../components/ui/Tabs'
import { useToast } from '../../../components/ui/Toast'
import { post } from '../../../utils/api'
import { useAuth, useLookups } from '../../../utils/AuthContext'
import { statusClass } from '../../../utils/formatters'
import { AMOUNT, ID, STATUS } from '../../tasks/columns'
import { NewDocumentModal } from '../DocumentsPage'

const CLIENT_DOCUMENT_COLUMNS = [
  ['task', 'Task ID'], ['type_name', 'Type'], ['status', 'Document Status', (v) => <span className={statusClass(v)}>{v}</span>, { sort: 'status' }], ['task_status', 'Task Status'],
  ['expiry_date', 'Expiration Date', null, { sort: 'expiry_date' }], ['created_at', 'Creation Date', null, { sort: 'created_at' }], ['approved_by', 'Approved By'], ['approved_date', 'Approved Date'],
]

const picked = (client) => ({ id: client.id, name: client.name })

export function DocumentsTab({ client }) {
  const { can } = useAuth()
  const [adding, setAdding] = useState(false)
  const [stopping, setStopping] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const [tab, setTab] = useState('active')
  return (
    <div className="card">
      <Tabs tabs={[['active', 'Active'], ['inactive', 'Inactive']]} value={tab} onChange={setTab} />
      <DataTable key={tab} id="client-documents" title={tab === 'active' ? 'Active Documents' : 'Inactive Documents'} sizes={[10, 25, 50, 100]} url="documents/" config exportable={can('Export to PDF')} params={{ client: client.id, tab }} reload={reload} columns={CLIENT_DOCUMENT_COLUMNS}
        tools={can('New Documents') && <Button kind="green" onClick={() => setAdding(true)}>NEW DOCUMENT</Button>}
        actions={(d) => <>{d.task && <Link className="btn" to={`/tasks/center/${d.task}`}>TASK</Link>}<a className="btn" href={d.file} target="_blank" rel="noreferrer">OPEN</a>{can('Deactivate') && d.status !== 'Canceled' && <Button kind="red" onClick={() => setStopping(d)}>Deactivate</Button>}</>} />
      {adding && <NewDocumentModal client={picked(client)} onDone={bump} onClose={() => setAdding(false)} />}
      {stopping && <ConfirmModal danger text={`Deactivate ${stopping.type_name} #${stopping.id}?`} onClose={() => setStopping(null)} onConfirm={() => post(`documents/${stopping.id}/deactivate/`).then(bump)} />}
    </div>
  )
}

export const METHOD_FIELDS = [['title', 'Title'], ['holder_name', 'Bank Holder Name'], ['bank_name', 'Recipient Bank Name'], ['bank_address', 'Recipient Bank Address'], ['swift', 'Recipient Bank Swift'], ['account_number', 'Recipient Bank Account Number'], ['iban', 'Iban'], ['wallet_address', 'Wallet Address'], ['wallet_holder', 'Wallet Holder Name'], ['network_name', 'Network Name']]

export function PaymentMethodsTab({ client }) {
  const { document_types: types } = useLookups()
  const { can } = useAuth()
  const { ok } = useToast()
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const [tab, setTab] = useState('active')
  const columns = [
    ['task', 'Task ID'], ['type_name', 'Type'], ['status', 'Document Status', (v) => <span className={statusClass(v)}>{v}</span>], ['task_status', 'Task Status'],
    ['used_as', 'Deposit / Withdraw'], ['currency', 'Currency'], ['expiry_date', 'Expiration Date'], ['created_at', 'Creation Date'], ['approved_by', 'Approved By'], ['approved_date', 'Approved Date'],
    ['attachment', 'Attachments', (v) => v && <a className="info" href={v} target="_blank" rel="noreferrer">View</a>],
    ...METHOD_FIELDS.map(([name, label]) => [name, label, null, { hidden: true }]),
  ]
  return (
    <div className="card">
      <Tabs tabs={[['active', 'Active'], ['inactive', 'Inactive']]} value={tab} onChange={setTab} />
      <DataTable key={tab} id="client-methods" title={tab === 'active' ? 'Active Documents' : 'Inactive Documents'} sizes={[10, 25, 50, 100]} config url="client-payment-methods/" params={{ client: client.id, tab }} reload={reload} columns={columns}
        tools={can('Payment', 2) && <Button kind="green" onClick={() => setAdding(true)}>NEW DOCUMENT</Button>} actions={(r) => r.task && <Link className="btn" to={`/tasks/center/${r.task}`}>TASK</Link>} />
      {adding && <FormModal title="New Payment Method" onClose={() => setAdding(false)} onSubmit={(d) => post('client-payment-methods/', { ...d, client: client.id }).then(() => { ok('Payment method sent for approval'); bump() })}
        fields={[{ name: 'type', label: 'Type', type: 'select', required: true, options: types.filter((t) => t.form_type === 'payment') }, ...METHOD_FIELDS.map(([name, label]) => ({ name, label }))]} />}
    </div>
  )
}

export function TasksTab({ client }) {
  const columns = [ID, ['topic', 'Request Type'], STATUS, ['created_at', 'Date Submitted', null, { sort: 'created_at' }], ['processed_at', 'Date Reviewed'], AMOUNT,
    ['doc_file', 'Attachments', (v) => v && <a className="info" href={v} target="_blank" rel="noreferrer">View</a>], ['payment_detail', 'Payment Details']]
  const action = (t) => <Link className="btn" to={`/tasks/center/${t.id}`}>TASK</Link>
  return (
    <>
      <div className="mb-2"><Link className="btn btn-green" to={`/tasks/new?client=${client.id}`}>CREATE NEW TASK</Link></div>
      <div className="card"><DataTable id="client-open-tasks" title="Pending Tasks" sizes={[10, 25, 50, 100]} url="tasks/" config params={{ client: client.id, open: 1 }} columns={columns} actions={action} /></div>
      <div className="card"><DataTable id="client-closed-tasks" title="Closed Tasks" sizes={[10, 25, 50, 100]} url="tasks/" config params={{ client: client.id, open: 0 }} columns={columns} actions={action} /></div>
    </>
  )
}

export function LogsTab({ client }) {
  return <div className="card"><DataTable id="client-logs" title="All Logs" sizes={[100, 250, 500, 1000]} url="activity-logs/" params={{ client: client.id }} columns={[['id', 'Log ID', null, { sort: 'id', hidden: true }], ['created_at', 'Date', null, { sort: 'created_at' }], ['created_by_name', 'Created by'], ['task', 'Task ID'], ['note', 'Note']]} /></div>
}

export function WhitelabelTab({ client }) {
  return (
    <>
      <div className="card"><DataTable id="client-whitelabel" title="White Label" url="whitelabels/" params={{ client: client.id }} search={false} columns={[['id', 'WL ID'], ['name', 'WL Name'], ['managed', 'Managed'], ['status', 'Status'], ['pending_tasks', 'Task Details']]} /></div>
      <div className="card"><DataTable id="client-wl-accounts" title="Accounts" url="trading-accounts/" params={{ client: client.id }} columns={[['login', 'Login'], ['platform_name', 'Platform'], ['type_name', 'Type'], ['currency', 'Currency'], ['balance', 'Balance'], ['equity', 'Equity']]} /></div>
    </>
  )
}
