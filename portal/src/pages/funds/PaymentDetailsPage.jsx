import { useSearchParams } from 'react-router-dom'
import AddPaymentMethod from '../../components/AddPaymentMethod'
import { Button, Card, Loaded, Status, Table, useLoad } from '../../components/ui'
import { dateTime } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

export default function PaymentDetailsPage() {
  const { t, me } = useSession()
  const [params, setParams] = useSearchParams()
  const from = useLoad('payment-methods/')
  const funds = useLoad('funds/')
  const columns = [
    { key: 'id', label: 'ID' }, { key: 'type_name', label: t('Type') }, { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> }, { key: 'account', label: t('Account'), show: (r) => <span dir="ltr">{r.account}</span> },
    { key: 'used_as', label: t('Deposit/Withdraw'), show: (r) => t(r.used_as) }, { key: 'currency', label: t('Currency') }, { key: 'created_at', label: t('Date Submitted'), show: (r) => dateTime(r.created_at, me.time_zone) }, { key: 'reviewed_at', label: t('Date Reviewed'), show: (r) => dateTime(r.reviewed_at, me.time_zone) },
  ]
  const active = (r) => ['Pending', 'Approved'].includes(r.status)
  return (
    <>
      <h1>{t('Payment Details')}</h1>
      <Loaded from={from}>{(rows) => <><Card title={t('Active Payment Methods')} extra={<Button disabled={!me.can_write} onClick={() => setParams({ add: '1' })}>{t('Add New Payment Method')}</Button>}><Table columns={columns} rows={rows.filter(active)} /></Card><Card title={t('Inactive Payment Methods')}><Table columns={columns} rows={rows.filter((r) => !active(r))} /></Card></>}</Loaded>
      {params.get('add') && me.can_write && funds.data && <AddPaymentMethod types={funds.data.payment_types} onClose={() => setParams({})} onDone={() => { setParams({}); from.load() }} />}
    </>
  )
}
