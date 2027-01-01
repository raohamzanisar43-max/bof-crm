import { useState } from 'react'
import { Card, Field, Loaded, Status, Table, useLoad } from '../../components/ui'
import { dateTime, money } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

export default function HistoryPage() {
  const { t, me } = useSession()
  const [filter, setFilter] = useState({ from: '', to: '', account: '' })
  const accounts = useLoad('accounts/')
  const rows = useLoad('transactions/', { state: 'closed', ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) })
  const bind = (name) => ({ value: filter[name], onChange: (v) => setFilter((f) => ({ ...f, [name]: v })) })
  return (
    <>
      <h1>{t('Funds: Transaction History')}</h1>
      <Card><div className="grid3"><Field label={t('From')} type="date" max={filter.to || undefined} {...bind('from')} /><Field label={t('To')} type="date" min={filter.from || undefined} {...bind('to')} /><Field label={t('Account')} type="select" placeholder={t('All accounts')} options={(accounts.data ?? []).map((a) => ({ id: a.id, name: `${a.login} · ${a.type_name}` }))} {...bind('account')} /></div></Card>
      <Card title={t('Closed Funding Transactions')}>{rows.error && rows.data && <p className="error" role="alert">{t(rows.error)}</p>}<Loaded from={rows}>{(list) => <Table rows={list} columns={[
        { key: 'type', label: t('Type'), show: (r) => t(r.type) }, { key: 'sub_type', label: t('Sub-Type'), show: (r) => t(r.sub_type) }, { key: 'method', label: t('Method') }, { key: 'created_at', label: t('Date Requested'), show: (r) => dateTime(r.created_at, me.time_zone) }, { key: 'completed_at', label: t('Date Completed'), show: (r) => dateTime(r.completed_at, me.time_zone) },
        { key: 'tx_id', label: t('Reference') }, { key: 'from_label', label: t('From') }, { key: 'to_label', label: t('To') }, { key: 'amount_requested', label: t('Requested Amount'), show: (r) => money(r.amount_requested) }, { key: 'amount_processed', label: t('Processed Amount'), show: (r) => money(r.amount_processed) }, { key: 'currency', label: t('Currency') }, { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> },
      ]} />}</Loaded></Card>
    </>
  )
}
