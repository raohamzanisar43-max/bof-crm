import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Field, FormMessage, Loaded, Modal, Status, Table, useForm, useLoad, useToast } from '../components/ui'
import NewAccount from '../components/NewAccount'
import { post } from '../utils/api'
import { money } from '../utils/formatters'
import { useSession } from '../utils/Session'

function Manage({ account, onClose }) {
  const { t, me } = useSession()
  const toast = useToast()
  const form = useForm({ leverage: account.leverage })
  const reset = useForm()
  const save = () => form.submit(async (v) => { const r = await post(`accounts/${account.id}/leverage/`, v); toast.ok(r.result === 'saved' ? 'Saved' : 'Your request was sent. You can follow it under Requests.'); onClose(true) })
  const password = () => reset.submit(async () => { await post(`accounts/${account.id}/password/`); toast.ok('A new trading password was sent to your email.'); onClose() })
  return (
    <Modal title={`${t('Account')} ${account.login}`} onClose={() => onClose()}>
      <ul className="list">{[['Server', account.server], ['Account Type', account.type_name], ['Equity', money(account.equity, account.currency)], ['Available', money(account.available, account.currency)], ['Leverage', `1:${account.leverage}`]].map(([k, v]) => <li key={k}><span className="muted">{t(k)}</span><b className="num">{v}</b></li>)}</ul>
      {me.can_write && account.leverages.length > 1 && <form className="stack" onSubmit={(e) => { e.preventDefault(); save() }}><FormMessage form={form} /><Field label={t('New leverage')} type="select" required options={account.leverages.map((n) => ({ id: n, name: `1:${n}` }))} {...form.bind('leverage')} /><Button type="submit" busy={form.busy}>{t('Change leverage')}</Button></form>}
      {me.can_write && ['MT4', 'MT5'].includes(account.kind) && <><FormMessage form={reset} /><Button kind="plain" busy={reset.busy} onClick={password}>{t('Email me a new trading password')}</Button></>}
    </Modal>
  )
}

export default function AccountsPage() {
  const { t, me } = useSession()
  const go = useNavigate()
  const from = useLoad('accounts/')
  const [create, setCreate] = useState(false)
  const [picked, setPicked] = useState(null)
  return (
    <>
      <h1>{t('Trading Accounts')}</h1>
      <div className="row"><Button kind="green" icon="plus" onClick={() => go('/funds?do=deposit')}>{t('Deposit Funds')}</Button><Button icon="plus" disabled={!me.can_write} onClick={() => setCreate(true)}>{t('Create New Account')}</Button><Link className="btn plain" to="/payment-details?add=1">{t('Setup New Payment Method')}</Link></div>
      <Card title={t('Accounts Overview')}><Loaded from={from}>{(rows) => <Table rows={rows} columns={[
        { key: 'login', label: t('Account'), show: (r) => <b>{r.login}{r.is_demo && ` (${t('Demo')})`}</b> }, { key: 'type_name', label: t('Account Type') }, { key: 'server', label: t('Server') }, { key: 'balance', label: t('Balance'), show: (r) => money(r.balance) },
        { key: 'credit', label: t('Credits'), show: (r) => money(r.credit) }, { key: 'currency', label: t('Currency') }, { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> },
        { key: 'id', label: t('Action'), sort: false, show: (r) => <Button kind="plain small" onClick={() => setPicked(r)}>{t('Open')}</Button> },
      ]} />}</Loaded></Card>
      {create && <NewAccount onClose={() => setCreate(false)} onDone={() => { setCreate(false); from.load() }} />}
      {picked && <Manage account={picked} onClose={(changed) => { setPicked(null); if (changed) from.load() }} />}
    </>
  )
}
