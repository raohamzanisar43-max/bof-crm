import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { DateRange } from '../../components/ui/Input'
import { FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { get, post } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'

const TRADES = [
  ['id', 'ID', null, { hidden: true }], ['close_time', 'Date', null, { sort: 'close_time' }], ['client', 'Client ID'], ['client_name', 'Client Name'], ['login', 'Login ID'], ['total_revenue', '[USD ]Total Revenue', money], ['ticket', 'Deal ID'], ['symbol_name', 'Symbol'], ['side', 'Type'],
  ['commission_revenue', '[USD ]Commission Revenue', money, { sort: 'commission_revenue' }], ['markup_revenue', '[USD ]Markup Revenue', money, { sort: 'markup_revenue' }], ['lots', 'Lots', null, { sort: 'lots' }], ['partial_lots', 'Partial Closed Lot'], ['volume', 'Volume'], ['partial_volume', 'Partial Closed Volume'],
  ['contract_size', 'Contract Size'], ['markup', 'MarkUp'], ['volume_fee', '[USD ]Volume Fee', money], ['group_name', 'Group'], ['initiated_by', 'Initiated By'], ['client_tags', 'Client Tags'],
]

export default function RevenuePage() {
  const { can } = useAuth()
  const { ok } = useToast()
  const [book, setBook] = useState('A')
  const [view, setView] = useState('0')
  const [totals, setTotals] = useState(null)
  const [range, setRange] = useState({})
  const [moving, setMoving] = useState(false)
  useEffect(() => { get('revenue/').then(setTotals).catch(() => {}) }, [])
  const t = totals?.[book] ?? {}
  return (
    <>
      <Tabs tabs={[['A', 'A-BOOK'], ['B', 'B-BOOK']]} value={book} onChange={setBook} />
      <h2 className="page-title">REVENUE REPORT {can('Revenue Wallet', 2) && <Button onClick={() => setMoving(true)}>Transfer To Company Wallet</Button>}</h2>
      <Tabs tabs={[['0', 'Transactions']]} value={view} onChange={setView} />
      <div className="card"><DataTable key={`${book}${view}`} id={'revenue-trades'} title={'Transactions'} url="trades/" sizes={[50, 100, 250, 500, 2500, 5000]} exportable params={{ issues: view, account__book: book, close_time__date__gte: range.from, close_time__date__lte: range.to }} columns={TRADES} filters={<DateRange value={range} onChange={setRange} />} /></div>
      {moving && <FormModal title="Transfer To Company Wallet" onClose={() => setMoving(false)} onSubmit={(d) => post('revenue/', { ...d, book }).then((r) => { setTotals({ ...totals, [book]: r }); ok('Transferred') })} fields={[{ name: 'amount', label: `Amount (available: ${money(t.transferable ?? 0)} USD)`, type: 'number', min: 0.01, required: true }]} />}
    </>
  )
}
