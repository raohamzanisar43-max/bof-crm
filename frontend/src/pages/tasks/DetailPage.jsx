import { useCallback, useEffect, useReducer, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { EditableField, Info, Select } from '../../components/ui/Input'
import Modal, { ConfirmModal, FormModal } from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import DataTable, { SimpleTable } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { CLOSE_STATUS } from '../../utils/constants'
import { flag, money, statusClass } from '../../utils/formatters'
import { METHOD_FIELDS } from '../clients/tabs/ListTabs'
import { AMOUNT, CREATED, CURRENCY, ID, STATUS, TITLE } from './columns'

const SILENT = { Deposit: 'Silent Deposits', Withdrawal: 'Silent Withdrawals', Transfer: 'Silent Transfers' }
const FEATURE = { Deposit: 'Deposits', Withdrawal: 'Withdrawals', Documents: 'Document', 'PAMM Link Request': 'Link to PAMM Trader', 'PAMM Unlink Request': 'UnLink From PAMM Trader', 'Change Info': 'Edit Client Email' }
const MONEY = ['Deposit', 'Withdrawal', 'Transfer', 'Credit']

function TaskStrip({ current, onPick }) {
  const { task_topics: topics, task_statuses: statuses, platforms } = useLookups()
  const { fail } = useToast()
  const [f, setF] = useState({ search: current ?? '' })
  const [rows, setRows] = useState([])
  const [limit, setLimit] = useState(20)
  const [count, setCount] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => get('tasks/', { search: f.search || undefined, topic: f.topic ?? undefined, status: f.status ?? undefined, platform: f.platform ?? undefined, initiated_on: f.initiated ?? undefined, limit }).then((r) => { setRows(r.results); setCount(r.count) }).catch(fail), 300)
    return () => clearTimeout(timer)
  }, [f, limit, fail])
  const pick = (key, label, options) => <Select aria-label={label} placeholder={label} value={f[key]} options={options} onChange={(v) => setF({ ...f, [key]: v })} />
  return (
    <div className="mb-4 flex bg-white">
      <div className="grid content-start gap-2 p-1" style={{ width: 220, flex: 'none' }}>
        <div className="flex gap-1"><input className="field" placeholder="Search" aria-label="Search tasks" value={f.search} onChange={(e) => setF({ ...f, search: e.target.value })} /><Button kind="light" title="Clear search" onClick={() => setF({ search: '' })}>×</Button></div>
        <div className="flex gap-2">{pick('topic', 'All Topic', topics)}{pick('status', 'All Status', statuses)}</div>
        <div className="flex gap-2">{pick('platform', 'All Account Types', platforms)}{pick('initiated', 'Initiated Anywhere', [{ id: 'CRM', name: 'CRM' }, ...platforms.map((p) => ({ id: p.name, name: `TP: ${p.name}` }))])}</div>
      </div>
      <div className="flex flex-1 overflow-x-auto">
        {rows.map((t) => (
          <button key={t.id} type="button" className={`client-card ${String(t.id) === current ? 'on' : ''}`} onClick={() => onPick(t.id)}>
            <span className="text-left"><span className="badge" style={{ background: '#e2ab3b' }}>{t.client_state}</span></span>
            <b>{t.client_name}<br /><span className="font-normal">({t.client})</span></b><span className="flex justify-between"><span>{flag(t.client_country_symbol)}</span><b style={{ fontSize: 11 }}>{t.topic}</b></span>
          </button>
        ))}
        {rows.length < count && <Button kind="light" className="self-center" onClick={() => setLimit(limit + 20)}>Load More</Button>}
        {!rows.length && <p className="p-4">No tasks found.</p>}
      </div>
    </div>
  )
}

function TaskView({ task: t, setTask, bump }) {
  const { can } = useAuth()
  const { employees, task_priorities: priorities } = useLookups()
  const { run, ok } = useToast()
  const [modal, setModal] = useState(null)
  const [tx, setTx] = useState(null)
  const [same, setSame] = useState(null)
  const [account, setAccount] = useState(null)
  const [comment, setComment] = useState('')
  const [comments, setComments] = useState([])
  const feature = FEATURE[t.topic] ?? t.topic
  const write = can(feature, 2)
  useEffect(() => { if (t.transaction_id) get(`transactions/${t.transaction_id}/`).then(setTx).catch(() => setTx(null)) }, [t])
  useEffect(() => { if (t.account) get(`trading-accounts/${t.account}/`).then(setAccount).catch(() => {}) }, [t.account])
  const loadComments = useCallback(() => get('comments/', { client: t.client, limit: 10 }).then((r) => setComments(r.results)).catch(() => {}), [t.client])
  useEffect(() => { loadComments() }, [loadComments])
  const close = (status, silent) => ({ status, silent })
  const settle = (body) => post(`tasks/${t.id}/set_status/`, body).then((r) => { setTask(r); ok(`Task ${r.status}`); bump() })
  const edit = (field) => async (v) => { const r = await run(patch(`tasks/${t.id}/`, { [field]: v }), 'Saved'); if (r) setTask(r); return r }
  const editTx = (field) => async (v) => { const r = await run(patch(`transactions/${tx.id}/`, { [field]: v }), 'Saved'); if (r) { setTx(r); bump() } return r }
  const T = (field, label, type, format = (x) => x) => <EditableField label={label} type={type} value={tx[field]} display={format(tx[field])} readOnly={!write || tx.status !== 'Pending'} onSave={editTx(field)} />
  const upload = async (file) => { if (!file) return; const form = new FormData(); form.append('confirmation_image', file); const r = await run(patch(`tasks/${t.id}/`, form), 'Image saved'); if (r) setTask(r) }
  return (
    <div className="cards-2">
      <div>
        <div className="card"><h4>Task Information</h4>
          <Info label="Task Type:" className="info">{t.topic}</Info><Info label="Task ID:">{t.id}</Info><Info label="Created By:">{t.created_by_name}</Info><Info label="Task Created on:">{t.created_at}</Info><Info label="Duration:" className="ok">{t.duration}</Info>
          <EditableField label="Task Assigned To:" type="select" options={employees} value={t.assigned_to} readOnly={!write || !t.is_open} onSave={async (v) => { const r = await run(post(`tasks/${t.id}/reassign/`, { assigned_to: v }), 'Task reassigned'); if (r) setTask(r); return r }} />
          <EditableField label="Note:" type="textarea" value={t.note} readOnly={!write} onSave={edit('note')} /></div>
        <div className="card"><h4>Task Actions</h4>
          <Info label="Task status:" className={statusClass(t.status)}>{t.status}</Info>
          {t.is_open && write && <div className="flex flex-wrap gap-2 py-2"><Button kind="green lg" onClick={() => setModal(close(CLOSE_STATUS.approve))}>APPROVE</Button><Button kind="red lg" onClick={() => setModal(close(CLOSE_STATUS.decline))}>DECLINE</Button><Button kind="amber lg" onClick={() => setModal(close(CLOSE_STATUS.remove))}>REMOVE</Button>
            {SILENT[t.topic] && can(SILENT[t.topic]) && <><Button kind="green lg" onClick={() => setModal(close(CLOSE_STATUS.approve, true))}>SILENT APPROVE</Button><Button kind="red lg" onClick={() => setModal(close(CLOSE_STATUS.decline, true))}>SILENT DECLINE</Button></>}</div>}
          {!t.is_open && <><Info label="Date Processed:">{t.processed_at}</Info><Info label="Processed By:">{t.processed_by_name}</Info><Info label="Reason:">{t.reason}</Info></>}
          <div className="row-field"><span className="lbl">Confirmation Image:<span className="hint block">JPEG, PNG, max 10 MB</span></span><div className="val">{t.confirmation_image && <a className="info" href={t.confirmation_image} target="_blank" rel="noreferrer">Preview</a>}{write && <input type="file" accept="image/png,image/jpeg" aria-label="Confirmation image" onChange={(e) => upload(e.target.files[0])} />}</div></div></div>
        {tx && <div className="card"><h4>Payment Details</h4>
          <Info label="Type">{tx.sub_type}</Info><Info label="Method">{tx.method_name}</Info><Info label="From">{tx.from_label}</Info><Info label="To">{tx.to_label}</Info><Info label="Amount Requested">{money(tx.amount_requested)} {tx.currency}</Info>
          {T('amount_processed', 'Amount Processed', 'number', money)}{T('commission', 'Broker Commission', 'number', money)}{T('tx_id', 'TX ID')}{tx.tx_id && <Button onClick={() => get(`transactions/${tx.id}/same_tx/`).then(setSame)}>SEE ALL WITH THIS TX ID</Button>}
          {T('payment_details', 'Payment Detail')}{T('note', 'CRM Note')}{T('platform_note', 'Platform Note')}<Info label="Status" className={statusClass(tx.status)}>{tx.status}</Info>{tx.transfer_copy && <Info label="Transfer copy"><a className="info" href={tx.transfer_copy} target="_blank" rel="noreferrer">View</a></Info>}</div>}
        {t.topic === 'Documents' && <div className="card"><h4>Document Details</h4><Info label="Type">{t.doc_type}</Info><Info label="Title">{t.document_title}</Info><Info label="Document Number">{t.document_number}</Info><Info label="Expiry Date">{t.expiry_date}</Info><Info label="Country of Issue">{t.country_of_issue}</Info><Info label="Country">{t.doc_country}</Info><Info label="City">{t.doc_city}</Info><Info label="Address">{t.doc_address}</Info><Info label="Last 4 Digits">{t.last_4_digits}</Info>{t.doc_file && <a className="btn mt-2" href={t.doc_file} target="_blank" rel="noreferrer">View document</a>}{t.doc_back_file && <a className="btn mt-2 ml-2" href={t.doc_back_file} target="_blank" rel="noreferrer">View back side</a>}</div>}
        {t.topic === 'Payment' && <div className="card"><h4>Payment Method Details</h4>{METHOD_FIELDS.map(([k, l]) => <Info key={k} label={l}>{t[k === 'title' ? 'method_title' : k]}</Info>)}</div>}
        {t.topic === 'Application' && <div className="card"><h4>Application</h4><Link className="btn" to={`/clients/center/${t.client}?tab=application`}>Show Application</Link></div>}
        {['Change Info', 'Leverage', 'New Account'].includes(t.topic) && <div className="card"><h4>{t.topic === 'Change Info' ? 'Change Info Details' : t.topic === 'Leverage' ? 'Leverage Details' : 'Trading Account Details'}</h4>{t.topic === 'Leverage' && <><Info label="Account number:">{t.account_login}</Info><Info label="Current Leverage:">1:{t.account_leverage}</Info><Info label="New Leverage:">1:{t.new_value}</Info></>}{t.topic === 'Change Info' && <Info label={`${t.payload.field}:`}>{t.payload.new}</Info>}{t.topic === 'New Account' && <NewAccountInfo task={t} />}</div>}
      </div>
      <div>
        <div className="card"><h4>Action Bar</h4><Link className="btn" to={`/clients/center/${t.client}`}>CLIENT CENTER</Link></div>
        <div className="card"><h4>Client Information</h4><Info label="Client ID:" className="info"><b>{t.client}</b></Info><Info label="Client Name:">{t.client_name}</Info><Info label="Client Email:">{t.client_email}</Info><Info label="Country">{t.client_country}</Info><Info label="City">{t.client_city}</Info><Info label="Company:">{t.company}</Info>
          <Info label="Verification Status:" className={t.client_verified ? 'ok' : 'bad'}>{t.client_verified ? 'VERIFIED' : 'NOT VERIFIED'}</Info><Info label="Client Type:">{t.client_state}</Info></div>
        {account && <div className="card"><h4>Trading Account Details</h4><Info label="Account number:">{account.login}</Info><Info label="Platform Name:">{account.platform_name}</Info><Info label="Account Type:">{account.type_name}</Info><Info label="Account Group:">{account.group_name}</Info><Info label="Booking:">{account.book}-Book</Info><Info label="Leverage:">1:{account.leverage}</Info><Info label="Balance:">{money(account.balance)} {account.currency}</Info><Info label="Equity:">{money(account.equity)}</Info><Info label="Credit">{money(account.credit)}</Info><Info label="Available for Withdrawal:">{money(account.available)}</Info></div>}
        <div className="card"><h4>Internal</h4><Info label="Sales Manager">{t.sales_manager}</Info><EditableField label="Priority" type="select" options={priorities} value={t.priority} readOnly={!write} onSave={edit('priority')} /></div>
        <div className="card"><h4>Comments</h4>{can('Comments New') && <><textarea className="field" rows={2} aria-label="New comment" value={comment} onChange={(e) => setComment(e.target.value)} /><Button disabled={!comment.trim()} onClick={async () => { if (await run(post('comments/', { client: t.client, text: comment }), 'Comment added')) { setComment(''); loadComments() } }}>Submit</Button></>}{comments.map((c) => <p key={c.id} className="mt-2"><b>{c.created_by_name}</b> <small>{c.created_at}</small><br />{c.text}</p>)}</div>
      </div>
      {modal?.status === CLOSE_STATUS.decline && !modal.silent && <FormModal title="Decline task" submit="Decline" onClose={() => setModal(null)} onSubmit={(d) => settle({ ...modal, ...d })} fields={[{ name: 'reason', label: 'Reason (will be sent to the client)', type: 'textarea', required: true }]} />}
      {modal && (modal.status !== CLOSE_STATUS.decline || modal.silent) && <ConfirmModal danger={modal.status !== CLOSE_STATUS.approve} title={`Task #${t.id}`} onClose={() => setModal(null)} onConfirm={() => settle(modal)}
        text={`${t.topic} of ${t.client_name}${MONEY.includes(t.topic) ? `: ${money(tx?.amount_processed ?? t.amount)} ${t.currency}` : ''}\nNew status: ${modal.status}${modal.silent ? ' (the client is not notified)' : ''}`} />}
      {same && <Modal title="Multiple Clients Sharing the Same TX ID" onClose={() => setSame(null)}><SimpleTable rows={same.map((s) => ({ ...s, id: s.task }))} columns={[['client', 'Client ID'], ['task', 'Task ID']]} empty="No other client used this TX ID" /></Modal>}
    </div>
  )
}

function NewAccountInfo({ task }) {
  const { account_types: types, platforms } = useLookups()
  const type = types.find((x) => x.id === Number(task.payload.account_type))
  return <><Info label="Platform Name:">{platforms.find((p) => p.id === type?.platform_id)?.name}</Info><Info label="Account Requested Type:">{type?.name}</Info><Info label="Leverage:">{task.payload.leverage && `1:${task.payload.leverage}`}</Info><Info label="Account number:">{task.account_login}</Info></>
}

export default function DetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { fail } = useToast()
  const [task, setTask] = useState(null)
  const [tab, setTab] = useState('task')
  const [stamp, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { setTask(null); if (id) get(`tasks/${id}/`).then(setTask).catch(fail) }, [id, fail])
  const columns = [ID, ['topic', 'Topic'], TITLE, STATUS, AMOUNT, CURRENCY, CREATED]
  const open = (t) => <Button onClick={() => navigate(`/tasks/center/${t.id}`)}>TASK</Button>
  return (
    <>
      <h2 className="page-title">Tasks Center <Link className="btn" to="/tasks/new">CREATE NEW TASK</Link></h2>
      <TaskStrip current={id} onPick={(pk) => navigate(`/tasks/center/${pk}`)} />
      {id && !task && <Spinner />}
      {task && <>
        <Tabs tabs={[['task', 'Task'], ['all', 'All Tasks'], ['logs', 'Logs']]} value={tab} onChange={setTab} />
        {tab === 'task' && <TaskView key={task.id} task={task} setTask={setTask} bump={bump} />}
        {tab === 'all' && <><div className="card"><DataTable id="task-open" title="Opened Tasks" url="tasks/" params={{ client: task.client, open: 1 }} reload={stamp} columns={columns} actions={open} /></div><div className="card"><DataTable id="task-closed" title="Closed Tasks" url="tasks/" params={{ client: task.client, open: 0 }} reload={stamp} columns={columns} actions={open} /></div></>}
        {tab === 'logs' && <div className="card"><DataTable id="task-logs" title="Task Logs" url="activity-logs/" params={{ task: task.id }} columns={[['id', 'Log ID'], ['created_at', 'Date'], ['created_by_name', 'Created by'], ['task', 'Task ID'], ['note', 'Note']]} /></div>}
      </>}
    </>
  )
}
