import { useState } from 'react'
import { Button, Card, Field, Loaded, Status, Table, useLoad, useToast } from '../../components/ui'
import { download } from '../../utils/api'
import { dateTime, money } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

export default function RequestsPage() {
  const { t, me } = useSession()
  const toast = useToast()
  const from = useLoad('requests/')
  const [day, setDay] = useState('')
  const base = [
    { key: 'id', label: t('Request ID') }, { key: 'type', label: t('Request Type'), show: (r) => t(r.type) }, { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> },
    { key: 'created_at', label: t('Date Submitted'), show: (r) => dateTime(r.created_at, me.time_zone) },
  ]
  const end = [
    { key: 'amount', label: t('Amount'), show: (r) => money(r.amount, r.currency) },
    { key: 'attachment', label: t('Attachment(s)'), sort: false, show: (r) => (r.attachment ? <Button kind="plain small" icon="download" onClick={() => download(`documents/${r.attachment}/file/`).catch(toast.fail)}>{t('Download')}</Button> : '—') },
    { key: 'payment_details', label: t('Payment Details'), wrap: true },
  ]
  return (
    <>
      <h1>{t('Requests')}</h1>
      <Loaded from={from}>{(rows) => <>
        <Card title={t('Pending Requests')}><Table rows={rows.filter((r) => r.status === 'Pending')} columns={[...base, ...end]} /></Card>
        <Card title={t('Closed Requests')} extra={<Field label={t('Submitted on')} type="date" value={day} onChange={setDay} />}><Table rows={rows.filter((r) => r.status !== 'Pending' && (!day || r.created_at.startsWith(day)))} columns={[...base, { key: 'processed_at', label: t('Date Reviewed'), show: (r) => dateTime(r.processed_at, me.time_zone) }, ...end, { key: 'reason', label: t('Reason'), wrap: true }]} /></Card>
      </>}</Loaded>
    </>
  )
}
