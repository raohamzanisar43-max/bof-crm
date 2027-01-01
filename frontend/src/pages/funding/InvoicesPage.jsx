import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { Info } from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import DataTable, { SimpleTable } from '../../components/ui/Table'
import { get } from '../../utils/api'
import { money, statusClass } from '../../utils/formatters'

export default function InvoicesPage() {
  const [t, setT] = useState({})
  const [open, setOpen] = useState(null)
  const [attempts, setAttempts] = useState([])
  const [statements, setStatements] = useState(false)
  useEffect(() => { get('invoices/totals/').then(setT).catch(() => {}) }, [])
  const show = (invoice) => { setOpen(invoice); setAttempts([]); get('invoice-payments/', { invoice: invoice.id }).then((r) => setAttempts(r.results)) }
  const PAY = [['created_at', 'Date'], ['operator_name', 'Operator'], ['requested', 'Requested', money], ['paid', 'Paid', money], ['status', 'Status'], ['message', 'Message']]
  return (
    <>
      <h2 className="page-title">Invoices List <Button onClick={() => setStatements(true)}>Statements</Button></h2>
      <div className="card stats">{[['total', 'Total Invoices Amount', 'info'], ['paid', 'Total Paid Invoices Amount', 'ok'], ['unpaid', 'Total Unpaid Invoices Amount', 'bad']].map(([k, l, c]) => <div key={k}><b className={c}>{money(t[k] ?? 0)} USD</b><span>{l}</span></div>)}<div><b className="warn">{t.unpaid_count ?? 0}</b><span>Total Unpaid Invoices</span></div></div>
      <div className="card"><DataTable sizes={[50, 250, 500, 1000]} id="invoices" title="All Invoices" url="invoices/" columns={[['id', 'Invoice ID', null, { sort: 'id' }], ['date', 'Invoice Date', null, { sort: 'date' }], ['whitelabel_name', 'Whitelabel Name'], ['products', 'Products'], ['amount', 'Amount', money, { sort: 'amount' }], ['status', 'Status', (v) => <span className={v === 'Paid' ? 'ok' : 'bad'}>{v}</span>, { sort: 'status' }], ['note', 'Note']]} actions={(i) => <>{i.attachment && <a className="btn" href={i.attachment} target="_blank" rel="noreferrer">ATTACHMENT</a>}<Button onClick={() => show(i)}>OPEN</Button></>} /></div>
      {open && <Modal wide title={`Invoice #${open.id}`} onClose={() => setOpen(null)}><Info label="Whitelabel">{open.whitelabel_name}</Info><Info label="Date">{open.date}</Info><Info label="Status" className={statusClass(open.status)}>{open.status}</Info><h4 className="mt-4">Products</h4><SimpleTable rows={open.lines} columns={[['product', 'Product'], ['amount', 'Amount', money]]} /><p className="my-2 text-right"><b>Total: {money(open.amount)} USD</b></p><h4>Payment Attempts</h4><SimpleTable rows={attempts} columns={PAY} /></Modal>}
      {statements && <Modal wide title="Whitelabel Payment Statements" onClose={() => setStatements(false)}><DataTable id="statements" url="invoice-payments/" search={false} columns={[['invoice', 'Invoice ID'], ...PAY]} /></Modal>}
    </>
  )
}
