import { useState } from 'react'
import { Button, Card, Empty, Field, FormMessage, Loaded, Modal, useForm, useLoad, useToast } from '../../components/ui'
import { post } from '../../utils/api'
import { money } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

function Follow({ expert, accounts, onClose }) {
  const { t } = useSession()
  const toast = useToast()
  const mine = accounts.filter((a) => a.is_pamm && !a.is_demo && a.status === 'Active' && a.currency === expert.currency)
  const form = useForm({ account: mine.length === 1 ? mine[0].id : '', agreed: false })
  return (
    <Modal title={`${t('Follow')} ${expert.name}`} onClose={() => onClose()}>{mine.length ? <form className="stack" onSubmit={(e) => { e.preventDefault(); form.submit(async (v) => { await post('experts/', { expert: expert.id, account: v.account }); toast.ok('Your request was sent. You can follow it under Requests.'); onClose(true) }) }}>
      <FormMessage form={form} /><Field label={t('Your PAMM account')} type="select" required options={mine.map((a) => ({ id: a.id, name: `${a.login} · ${money(a.balance, a.currency)}` }))} {...form.bind('account')} />
      <label className="check"><input type="checkbox" required checked={form.values.agreed} onChange={(e) => form.bind('agreed').onChange(e.target.checked)} /><span>{t('I understand that the performance fee is {fee}% of the profit and that I can lose money.', { fee: Number(expert.performance_fee) })}</span></label>
      <Button type="submit" busy={form.busy}>{t('Send request')}</Button></form> : <Empty>{t('You need a PAMM account in {currency} to follow this expert.', { currency: expert.currency })}</Empty>}</Modal>
  )
}

export default function ExpertsPage() {
  const { t, me } = useSession()
  const toast = useToast()
  const from = useLoad('experts/')
  const accounts = useLoad('accounts/')
  const [picked, setPicked] = useState(null)
  const stop = useForm()
  const unfollow = (account) => stop.submit(() => post('experts/', { account: account.id, unfollow: true }).then(() => toast.ok('Your request was sent. You can follow it under Requests.')).catch(toast.fail))
  return (
    <>
      <h1>{t('Experts')}</h1><p className="muted">{t('Follow experienced traders and copy their trades on your own accounts.')}</p>
      <Loaded from={from}>{({ experts, trades }) => { const followed = experts.filter((e) => e.following.length); return <>
        <div className="grid3">{[['Experts Followed', followed.length], ['All Experts', experts.length], ['Trades by your experts', trades]].map(([k, n]) => <div className="card stat" key={k}><span className="muted">{t(k)}</span><b>{n}</b></div>)}</div>
        {!experts.length && <Card><Empty>{t('No experts are available right now.')}</Empty></Card>}
        <div className="grid3">{experts.map((e) => <Card key={e.id} title={e.name} extra={e.following.length ? <span className="pill ok">{t('Following')}</span> : <span className="pill">{e.currency}</span>}><ul className="list"><li><span className="muted">{t('Performance fee')}</span><b>{Number(e.performance_fee)}%</b></li><li><span className="muted">{t('Followers')}</span><b>{e.followers}</b></li>{e.following.map((a) => <li key={a.id}><span>{a.login}</span><Button kind="plain small" disabled={!me.can_write || stop.busy} onClick={() => unfollow(a)}>{t('Stop following')}</Button></li>)}</ul><Button disabled={!me.can_write} onClick={() => setPicked(e)}>{t('Follow')}</Button></Card>)}</div>
      </> }}</Loaded>
      {picked && accounts.data && <Follow expert={picked} accounts={accounts.data} onClose={(done) => { setPicked(null); if (done) from.load() }} />}
    </>
  )
}
