import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Loaded, Status, Table, useLoad } from '../../components/ui'
import { dateTime, money } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

export default function TradesPage() {
  const { t, me } = useSession()
  const from = useLoad('trades/')
  const [tab, setTab] = useState('Open')
  return (
    <>
      <div className="title"><h1>{t('Trades')}</h1><Link className="btn end" to="/experts">{t('Follow Experts')}</Link></div>
      <Card title={t('All Trades')}><div className="tabs" role="tablist">{[['Open', 'Positions'], ['Closed', 'Closed']].map(([key, label]) => <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}>{t(label)}</button>)}</div>
        <Loaded from={from}>{(rows) => <Table key={tab} size={50} rows={rows.filter((r) => r.status === tab)} columns={[
          { key: 'symbol', label: t('Symbol'), show: (r) => <b>{r.symbol}</b> }, { key: 'login', label: t('Account') }, { key: 'side', label: t('Type'), show: (r) => t(r.side) }, { key: 'lots', label: t('Lots'), show: (r) => Number(r.lots) }, { key: 'open_price', label: t('Open price'), show: (r) => Number(r.open_price) }, { key: 'close_price', label: t(tab === 'Open' ? 'Current price' : 'Close price'), show: (r) => (r.close_price ? Number(r.close_price) : '—') },
          { key: 'commission', label: t('Commission'), show: (r) => money(r.commission) }, { key: 'swap', label: t('Swap'), show: (r) => money(r.swap) }, { key: 'profit', label: t('Profit'), show: (r) => money(r.profit) }, { key: 'open_time', label: t('Open time'), show: (r) => dateTime(r.open_time, me.time_zone) }, ...(tab === 'Closed' ? [{ key: 'close_time', label: t('Close time'), show: (r) => dateTime(r.close_time, me.time_zone) }] : []), { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> },
        ]} />}</Loaded></Card>
    </>
  )
}
