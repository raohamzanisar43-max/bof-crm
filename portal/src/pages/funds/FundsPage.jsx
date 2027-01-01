import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import NewAccount from '../../components/NewAccount'
import { Button, Card, Icon, Loaded, Modal, Status, Table, useForm, FormMessage, useLoad, useToast } from '../../components/ui'
import { post } from '../../utils/api'
import { dateTime, money } from '../../utils/formatters'
import { useSession } from '../../utils/Session'
import MoneyForm from './MoneyForms'

const ACTIONS = [['deposit', 'cash-plus', 'Deposit', 'Add money to one of your accounts.'], ['withdraw', 'cash-minus', 'Withdraw', 'Send money to an approved payment method.'], ['transfer', 'swap-horizontal', 'Transfer', 'Move money between your own accounts.']]

function Cancel({ row, onClose }) {
  const { t } = useSession()
  const toast = useToast()
  const form = useForm()
  return <Modal title={t('Cancel request')} onClose={() => onClose()}><FormMessage form={form} /><p>{t('Cancel request #{id} for {amount}?', { id: row.id, amount: money(row.amount_requested, row.currency) })}</p><div className="row"><Button busy={form.busy} onClick={() => form.submit(async () => { await post(`transactions/${row.id}/cancel/`); toast.ok('The request was cancelled.'); onClose(true) })}>{t('Cancel request')}</Button><Button kind="plain" onClick={() => onClose()}>{t('Keep it')}</Button></div></Modal>
}

export default function FundsPage() {
  const { t, me } = useSession()
  const [params, setParams] = useSearchParams()
  const funds = useLoad('funds/')
  const accounts = useLoad('accounts/')
  const pending = useLoad('transactions/', { state: 'pending' })
  const [create, setCreate] = useState(false)
  const [cancel, setCancel] = useState(null)
  const kind = ACTIONS.find(([k]) => k === params.get('do'))?.[0]
  const refresh = () => { funds.load(); accounts.load(); pending.load() }
  const close = () => setParams({})
  const sum = (key, label) => ({ key, label: t(label), show: (r) => money(r[key]) })
  return (
    <>
      <h1>{t('Funds: Deposit, Withdraw And Transfer')}</h1>
      <div className="grid3">{ACTIONS.map(([key, icon, label, text]) => <Card key={key}><div className="row"><span className="ico"><Icon name={icon} /></span><h2>{t(label)}</h2></div><p className="muted">{t(text)}</p><Button disabled={!me.can_write} onClick={() => setParams({ do: key })}>{t(label)}</Button></Card>)}</div>
      <Card title={t('Totals')}><Loaded from={funds}>{(f) => <Table search={false} rows={f.totals.map((x) => ({ ...x, id: x.currency }))} columns={[{ key: 'currency', label: t('Currency') }, sum('balance', 'Balance'), sum('deposits', 'Total Deposit'), sum('withdrawals', 'Total Withdrawal'), sum('transfers_in', 'Total Transfer In'), sum('transfers_out', 'Total Transfer Out'), sum('credits', 'Total Credit'), { key: 'pending', label: t('Pending Transactions'), show: (r) => r.pending }]} />}</Loaded></Card>
      <Card title={t('Pending Transactions')}><Loaded from={pending}>{(rows) => <Table rows={rows} columns={[
        { key: 'type', label: t('Type'), show: (r) => t(r.type) }, { key: 'sub_type', label: t('Sub-Type'), show: (r) => t(r.sub_type) }, { key: 'created_at', label: t('Date Requested'), show: (r) => dateTime(r.created_at, me.time_zone) }, { key: 'from_label', label: t('From') }, { key: 'to_label', label: t('To') },
        { key: 'amount_requested', label: t('Requested Amount'), show: (r) => money(r.amount_requested) }, { key: 'amount_processed', label: t('Processed Amount'), show: (r) => money(r.amount_processed) }, { key: 'currency', label: t('Currency') }, { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> },
        { key: 'payment_details', label: t('Payment Details'), wrap: true }, { key: 'id', label: t('Action'), sort: false, show: (r) => (r.can_cancel && me.can_write ? <Button kind="plain small" onClick={() => setCancel(r)}>{t('Cancel')}</Button> : '—') },
      ]} />}</Loaded></Card>
      {kind && me.can_write && !create && funds.data && accounts.data && <MoneyForm key={kind} kind={kind} funds={funds.data} accounts={accounts.data} onClose={close} onDone={() => { close(); refresh() }} onCreate={() => setCreate(true)} />}
      {create && <NewAccount onClose={() => setCreate(false)} onDone={() => { setCreate(false); refresh() }} />}
      {cancel && <Cancel row={cancel} onClose={(done) => { setCancel(null); if (done) refresh() }} />}
    </>
  )
}
