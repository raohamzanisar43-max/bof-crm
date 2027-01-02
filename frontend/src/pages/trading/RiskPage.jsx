import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Chart from '../../components/ui/Chart'
import { Select } from '../../components/ui/Input'
import { FormModal } from '../../components/ui/Modal'
import { SimpleTable } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { get, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { isoDate, money } from '../../utils/formatters'

const TABS = [['exposure', 'Global Exposure'], ['live_pl', 'Live P/L'], ['eod_daily', 'EOD Daily'], ['eod_monthly', 'EOD Monthly'], ['scalpers', 'Scalpers']]
const tone = (v) => <span className={Number(v) < 0 ? 'bad' : 'ok'}>{money(v)}</span>

export default function RiskPage() {
  const { whitelabels, groups, company_name: company } = useLookups()
  const { can } = useAuth()
  const { fail } = useToast()
  const [tab, setTab] = useState('exposure')
  const [f, setF] = useState({ range: { from: isoDate(new Date(Date.now() - 29 * 86400000)), to: isoDate(new Date()) }, year: new Date().getFullYear() })
  const [data, setData] = useState(null)
  const [cover, setCover] = useState(null)
  const load = useCallback(() => {
    setData(null)
    get(`risk/${tab}/`, { whitelabel: f.whitelabel ?? undefined, book: f.book ?? undefined, ...(tab === 'eod_daily' && { start: f.range.from, end: f.range.to, group: f.group ?? undefined }), ...(tab === 'eod_monthly' && { year: f.year }) }).then(setData).catch(fail)
  }, [tab, f, fail])
  useEffect(load, [load])
  const years = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - i)
  const rows = Array.isArray(data) ? data : data?.rows ?? []
  const average = rows.length && tab.startsWith('eod') ? rows.reduce((t, r) => t + Number(r.pl), 0) / rows.length : 0
  return (
    <>
      <Tabs tabs={TABS} value={tab} onChange={(t) => { setData(null); setTab(t) }} />
      <div className="card">
        <div className="card-head"><Button kind="green lg" onClick={load}>{tab === 'live_pl' ? 'Refresh Tables' : 'REFRESH'}</Button>{tab === 'exposure' && data && <div className="grid gap-2 text-right"><span className="badge" style={{ background: '#4fc55b', fontSize: 12 }}>TOTAL EXPOSURE : {money(data.total)}</span><span className="badge" style={{ background: '#d57171', fontSize: 12 }}>HIGHEST TOTAL EXPOSURE : {money(data.highest)}</span></div>}{tab === 'eod_monthly' && <b>Average: {money(average)}$</b>}</div>
        <div className="mb-4 flex flex-wrap gap-4">
          <label>Whitelabel<Select placeholder="ALL" value={f.whitelabel} options={whitelabels} onChange={(whitelabel) => setF({ ...f, whitelabel })} /></label>
          <label>Book Type<Select placeholder="ALL" value={f.book} options={[{ id: 'A', name: 'A Book' }, { id: 'B', name: 'B Book' }]} onChange={(book) => setF({ ...f, book })} /></label>
          {tab === 'eod_daily' && <><label>From<input type="date" className="field" value={f.range.from} onChange={(e) => setF({ ...f, range: { ...f.range, from: e.target.value } })} /></label><label>To<input type="date" className="field" value={f.range.to} onChange={(e) => setF({ ...f, range: { ...f.range, to: e.target.value } })} /></label><label>Groups<Select placeholder="ALL" value={f.group} options={groups} onChange={(group) => setF({ ...f, group })} /></label></>}
          {tab === 'eod_monthly' && <label>years<Select value={f.year} options={asOptions(years)} onChange={(year) => setF({ ...f, year })} /></label>}
        </div>
        {!data && <p role="status" className="py-8 text-center">Loading {TABS.find((t) => t[0] === tab)[1]}…</p>}
        {tab === 'exposure' && data && <><p className="text-center font-semibold">COMPANY EXPOSURE, Last Refresh {data.refreshed_at}</p><Chart height={300} rows={rows.map((r) => ({ label: r.name, long: r.long, short: -r.short }))} series={[{ key: 'long', name: 'LONG', color: '#1a1aff' }, { key: 'short', name: 'SHORT', color: '#b30000' }]} />
          <SimpleTable rows={rows.map((r) => ({ ...r, id: r.name }))} columns={[['name', 'Symbol'], ['long', 'Long'], ['short', 'Short'], ['net', 'Net Exposure', tone], ['covered_volume', 'Covered Volume'], ['average_price', 'Average Price'], ['uncovered', 'Uncovered', tone], ['profit', 'Floating P/L', tone], ['trades', 'Trades']]} actions={(r) => can('Risk Reports', 2) && <Button onClick={() => setCover(r)}>Update</Button>} /></>}
        {tab === 'live_pl' && data && <div className="cards-2">{[['Positive Clients', rows.filter((r) => Number(r.profit) >= 0)], ['Negative Clients', rows.filter((r) => Number(r.profit) < 0)]].map(([title, list]) => <div key={title}><h4>{title}</h4><SimpleTable rows={list.map((r) => ({ ...r, id: r.account_id }))} columns={[['login', 'Account Number'], ['client_name', 'Name'], ['yesterday_equity', 'Yesterday Equity', (v) => (v == null ? '-' : money(v))], ['profit', 'P/L', tone]]} /></div>)}</div>}
        {tab.startsWith('eod') && data && <><p className="text-center font-semibold">{company} {TABS.find((t) => t[0] === tab)[1]} Graph</p><Chart rows={rows.map((r) => ({ ...r, color: Number(r.pl) < 0 ? '#d57171' : '#4fc55b' }))} series={[{ key: 'pl', name: 'P/L' }]} /><SimpleTable rows={rows.map((r) => ({ ...r, id: r.label }))} columns={[['label', tab === 'eod_daily' ? 'Date' : 'Month'], ['pl', 'Company P/L', tone], ['lots', 'Lots'], ['trades', 'Trades']]} /></>}
        {tab === 'scalpers' && data && <SimpleTable rows={rows.map((r) => ({ ...r, id: r.login }))} columns={[['login', 'ACCOUNT_ID'], ['client_name', 'NAME'], ['ib_name', 'IBNAME'], ['profit', 'PL', tone], ['equity', 'EQUITY', money], ['balance', 'BALANCE', money]]} actions={(r) => r.client_id && <Link className="btn" to={`/clients/center/${r.client_id}?tab=accounts`}>Clients Details</Link>} />}
      </div>
      {cover && <FormModal title={`${cover.name}: cover`} submit="Update" initial={{ symbol_name: cover.name, covered_volume: cover.covered_volume, average_price: cover.average_price }} onClose={() => setCover(null)} onSubmit={(d) => post('exposure-covers/', d).then(load)} fields={[{ name: 'covered_volume', label: 'Covered Volume', type: 'number', required: true }, { name: 'average_price', label: 'Average Price', type: 'number', min: 0, required: true }]} />}
    </>
  )
}
