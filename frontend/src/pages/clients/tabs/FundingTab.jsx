import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import Modal, { ConfirmModal } from '../../../components/ui/Modal'
import DataTable, { SimpleTable } from '../../../components/ui/Table'
import { get, post } from '../../../utils/api'
import { useAuth } from '../../../utils/AuthContext'
import { money, statusClass } from '../../../utils/formatters'
import { TransactionForm } from '../../funding/FormPage'

export const TRANSACTION_COLUMNS = [
  ['id', 'ID', null, { sort: 'id' }], ['type_name', 'Type'], ['sub_type', 'Sub-Type'], ['created_at', 'Date Issued', null, { sort: 'created_at' }], ['completed_at', 'Date Completed', null, { sort: 'completed_at' }], ['from_label', 'From'], ['to_label', 'To'],
  ['amount_requested', 'Amount Requested', money, { sort: 'amount_requested' }], ['amount_processed', 'Amount Processed', money], ['currency', 'Currency'], ['status', 'Status', (v) => <span className={statusClass(v)}>{v}</span>, { sort: 'status' }], ['payment_details', 'Payment Details'],
  ['task', 'Task ID'], ['commission', 'Commission', money], ['note', 'Note'], ['created_by_name', 'BY ME'], ['platform_note', 'Platform Note'],
]

export default function FundingTab({ client }) {
  const { can } = useAuth()
  const [totals, setTotals] = useState([])
  const [adding, setAdding] = useState(false)
  const [cancel, setCancel] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { get(`clients/${client.id}/totals/`).then(setTotals).catch(() => {}) }, [client.id, reload])
  const task = (t) => t.task && <Link className="btn" to={`/tasks/center/${t.task}`}>TASK</Link>
  return (
    <>
      {can('New Transaction Button') && <div className="mb-3"><Button kind="green lg" onClick={() => setAdding(true)}>NEW TRANSACTION</Button></div>}
      <div className="card"><SimpleTable rows={totals.map((t) => ({ ...t, id: t.currency }))} columns={[['currency', 'CURRENCY'], ['deposits', 'TOTAL DEPOSITS', money], ['withdrawals', 'TOTAL WITHDRAWALS', money], ['transfers_in', 'TOTAL TRANSFERS IN', money], ['transfers_out', 'TOTAL TRANSFERS OUT', money], ['credits', 'TOTAL CREDITS', money], ['pending', 'PENDING TRANSACTIONS']]} /></div>
      <div className="card"><DataTable id="pending-funding" title="PENDING FUNDING TRANSACTIONS" url="transactions/" config params={{ client: client.id, status: 'Pending' }} reload={reload} columns={TRANSACTION_COLUMNS} actions={(t) => <>{task(t)}{can('New Transaction Page', 2) && <Button kind="red" onClick={() => setCancel(t)}>CANCEL</Button>}</>} /></div>
      <div className="card"><DataTable id="closed-funding" title="CLOSED FUNDING TRANSACTIONS" url="transactions/" config exportable params={{ client: client.id, closed: 1 }} reload={reload} columns={TRANSACTION_COLUMNS.filter((c) => c[0] !== 'created_by_name')} actions={task} /></div>
      {adding && <Modal title="New Transaction" onClose={() => setAdding(false)}><TransactionForm client={client} onDone={() => { setAdding(false); bump() }} /></Modal>}
      {cancel && <ConfirmModal danger confirm="Cancel transaction" text={`Cancel transaction #${cancel.id} of ${money(cancel.amount_requested)} ${cancel.currency}?`} onClose={() => setCancel(null)} onConfirm={() => post(`transactions/${cancel.id}/cancel/`).then(bump)} />}
    </>
  )
}
