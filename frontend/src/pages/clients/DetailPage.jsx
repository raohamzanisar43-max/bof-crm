import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { Select } from '../../components/ui/Input'
import Spinner from '../../components/ui/Spinner'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { get, patch } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { CONDITIONS } from '../../utils/constants'
import { flag, na } from '../../utils/formatters'
import AdvancedFilters, { QuickFilters, toParams } from './filters'
import AccountsTab from './tabs/AccountsTab'
import ApplicationTab from './tabs/ApplicationTab'
import CommentsTab from './tabs/CommentsTab'
import CommunicationsTab from './tabs/CommunicationsTab'
import { DocumentsTab, LogsTab, PaymentMethodsTab, TasksTab, WhitelabelTab } from './tabs/ListTabs'
import FundingTab from './tabs/FundingTab'
import { IBManagementTab, PammTab } from './tabs/IBTab'
import ProfileTab from './tabs/ProfileTab'

const FIELDS = [{ id: 'crm_ids', name: 'Crm ID' }, { id: 'names', name: 'Full name' }, { id: 'emails', name: 'Email' }, { id: 'countries_text', name: 'Country' }, { id: 'accounts', name: 'Account number' }, { id: 'phones', name: 'Phone' }]
const TONE = { Lead: '#e2ab3b', Client: '#4fc55b', Trader: '#e2ab3b', IB: '#458bc4', 'IB Trader': '#458bc4', PAMM: '#8e6bbf' }

function ClientStrip({ current, onPick }) {
  const { fail } = useToast()
  const [field, setField] = useState('crm_ids')
  const [condition, setCondition] = useState('=')
  const [text, setText] = useState(current ?? '')
  const [filters, setFilters] = useState(current ? { deleted: 'include' } : {})
  const [advanced, setAdvanced] = useState(false)
  const [rows, setRows] = useState([])
  const [offset, setOffset] = useState(0)
  const [count, setCount] = useState(0)
  const query = JSON.stringify(toParams({ ...filters, ...(text && { [field]: text, [`${field}_condition`]: condition }) }))
  useEffect(() => { setOffset(0) }, [query])
  useEffect(() => {
    const timer = setTimeout(() => get('clients/', { ...JSON.parse(query), limit: 20, offset }).then((r) => { setRows((old) => (offset ? [...old, ...r.results] : r.results)); setCount(r.count) }).catch(fail), 300)
    return () => clearTimeout(timer)
  }, [query, offset, fail])
  return (
    <>
      <h2 className="page-title">Clients Center <QuickFilters value={filters} onChange={setFilters} /></h2>
      <div className="mb-4 flex bg-white">
        <div className="grid content-start gap-2 p-1" style={{ width: 220, flex: 'none' }}>
          <div className="flex gap-2"><Select aria-label="Search in" value={field} options={FIELDS} onChange={setField} /><Select aria-label="Condition" value={condition} options={CONDITIONS} onChange={setCondition} /></div>
          <input className="field" placeholder="Search" aria-label="Search clients" value={text} onChange={(e) => setText(e.target.value)} />
          <Button onClick={() => setAdvanced(true)}>ADVANCED SEARCH &amp; FILTERS</Button>
        </div>
        <div className="flex flex-1 overflow-x-auto">
          {rows.map((c) => (
            <button key={c.id} type="button" className={`client-card ${String(c.id) === current ? 'on' : ''}`} onClick={() => onPick(c.id)}>
              <span className="flex justify-between"><span className="badge" style={{ background: TONE[c.state] }}>{c.state}</span><small><b>{na(c.manager_name)}</b></small></span>
              <b>{c.name}<br /><span className="font-normal">({c.id})</span></b><span className="text-left">{flag(c.country_symbol)} {c.country_name}</span>
            </button>
          ))}
          {rows.length < count && <Button kind="light" className="self-center" onClick={() => setOffset(rows.length)}>Load More</Button>}
          {!rows.length && <p className="p-4">No clients found.</p>}
        </div>
      </div>
      {advanced && <AdvancedFilters value={filters} onApply={setFilters} onClose={() => setAdvanced(false)} />}
    </>
  )
}

export default function DetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const { run, fail } = useToast()
  const [params, setParams] = useSearchParams()
  const [client, setClient] = useState(null)
  const tab = params.get('tab') ?? 'profile'
  const load = useCallback(() => (id ? get(`clients/${id}/`).then(setClient).catch((e) => { setClient(null); fail(e) }) : setClient(null)), [id, fail])
  useEffect(() => { setClient(null); load() }, [load])
  const save = (field) => async (value) => { const r = await run(patch(`clients/${id}/`, { [field]: value }), 'Saved'); if (r) setClient(r); return r }

  const tabs = client && [
    ['profile', 'Profile'], ['accounts', 'Trading Accounts'], ...(can('Document') ? [['documents', 'All Documents']] : []), ...(can('Application') ? [['application', 'Application']] : []),
    ...(can('New Transaction Page') ? [['funding', 'Funding']] : []), ...(can('Payment') ? [['methods', 'Payment Methods']] : []), ['tasks', 'Tasks'], ...(client.client_type === 'Whitelabel' && can('CC: WL Tab') ? [['wl', 'White Label']] : []),
    ...(client.is_ib && can('IB Details Card') ? [['ib', 'IB Management']] : []), ['comments', 'Comments & Reminders'], ['communications', 'Communications'], ...(client.is_pamm_trader && can('PAMM List') ? [['pamm', 'PAMM']] : []), ['logs', 'Logs'],
  ]
  const View = { profile: ProfileTab, accounts: AccountsTab, documents: DocumentsTab, application: ApplicationTab, funding: FundingTab, methods: PaymentMethodsTab, tasks: TasksTab, wl: WhitelabelTab, ib: IBManagementTab, comments: CommentsTab, communications: CommunicationsTab, pamm: PammTab, logs: LogsTab }[tab] ?? ProfileTab
  return (
    <>
      <ClientStrip current={id} onPick={(pk) => navigate(`/clients/center/${pk}`)} />
      {id && !client && <Spinner />}
      {client && <><Tabs tabs={tabs} value={tab} onChange={(t) => setParams({ tab: t }, { replace: true })} /><View key={client.id} client={client} save={save} setClient={setClient} reload={load} /></>}
    </>
  )
}
