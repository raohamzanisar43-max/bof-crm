import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Empty, Icon, Loaded, Status, useLoad } from '../components/ui'
import NewAccount from '../components/NewAccount'
import Verification from '../components/Verification'
import { dateTime, money } from '../utils/formatters'
import { useSession } from '../utils/Session'

const Stat = ({ icon, title, value, note }) => <div className="card stat"><div className="row"><span className="ico"><Icon name={icon} /></span><span className="muted">{title}</span></div><b className="num">{value}</b><span className="muted">{note}</span></div>

export default function DashboardPage() {
  const { t, me, config } = useSession()
  const go = useNavigate()
  const from = useLoad('dashboard/')
  const [create, setCreate] = useState(false)
  const all = (to) => <Link className="link" to={to}>{t('See All')}</Link>
  return (
    <Loaded from={from}>{(d) => (
      <>
        <section className="hero"><div><span className="muted">{t('Welcome to the {company} portal', { company: config.company_name })}</span><h1>{me.name}</h1><div className="row"><span className="pill">{t('Profile ID')}: {me.id}</span><Status value={d.verified ? 'Verified' : 'Not Verified'} /></div></div>{!d.verified && <Link className="btn" to="/profile">{t('Verify my profile')}<Icon name="arrow-right" flip /></Link>}</section>
        <div className="grid4">
          <Stat icon="wallet-outline" title={t('Balance')} value={d.totals.length ? d.totals.map((x) => money(x.balance, x.currency)).join(' · ') : '—'} note={t('All accounts')} />
          <Stat icon="chart-line" title={t('Equity')} value={d.totals.length ? d.totals.map((x) => money(x.equity, x.currency)).join(' · ') : '—'} note={t('All accounts')} />
          <Stat icon="check-circle-outline" title={t('Active accounts')} value={d.active_count} note={t('of {n}', { n: d.accounts_count })} />
          <Stat icon="swap-horizontal" title={t('Pending Transactions')} value={d.totals.reduce((n, x) => n + x.pending, 0)} note={t('Waiting for approval')} />
        </div>
        {!d.verified && <Verification steps={d.verification} />}
        <div className="grid4">{[['cash-plus', 'Deposit', () => go('/funds?do=deposit')], ['cash-minus', 'Withdraw', () => go('/funds?do=withdraw')], ['swap-horizontal', 'Transfer', () => go('/funds?do=transfer')], ['plus-circle-outline', 'Open New Account', () => setCreate(true)]].map(([icon, label, act]) => <button key={label} type="button" className="card action" disabled={!me.can_write} onClick={act}><span className="ico"><Icon name={icon} /></span>{t(label)}</button>)}</div>
        <div className="grid3 start">
          <Card title={t('Trading Accounts')} extra={all('/accounts')}>{d.accounts.length ? <ul className="list">{d.accounts.map((a) => <li key={a.id}><span><b>{a.login}</b><br /><span className="muted">{a.type_name}</span></span><b className="num">{money(a.balance, a.currency)}</b></li>)}</ul> : <Empty>{t('No accounts yet')}<Button onClick={() => setCreate(true)} disabled={!me.can_write}>{t('Open New Account')}</Button></Empty>}</Card>
          <Card title={t('Latest Transactions')} extra={all('/history')}>{d.transactions.length ? <ul className="list">{d.transactions.map((x) => <li key={x.id}><span><b>{t(x.type)}</b><br /><span className="muted num">{dateTime(x.created_at, me.time_zone)}</span></span><span style={{ textAlign: 'end' }}><b className="num">{money(x.amount_requested, x.currency)}</b><br /><Status value={x.status} /></span></li>)}</ul> : <Empty>{t('No recent transactions')}</Empty>}</Card>
          <Card title={t('Latest Requests')} extra={all('/requests')}>{d.requests.length ? <ul className="list">{d.requests.map((x) => <li key={x.id}><span><b>{t(x.type)}</b><br /><span className="muted num">#{x.id} · {dateTime(x.created_at, me.time_zone)}</span></span><Status value={x.status} /></li>)}</ul> : <Empty>{t('No recent requests')}</Empty>}</Card>
        </div>
        {create && <NewAccount onClose={() => setCreate(false)} onDone={() => { setCreate(false); from.load() }} />}
      </>
    )}</Loaded>
  )
}
