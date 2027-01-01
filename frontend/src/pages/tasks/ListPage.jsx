import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DateRange, Select } from '../../components/ui/Input'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useLookups } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'
import { AMOUNT, CLIENT, CLIENT_ID, CREATED, CURRENCY, DETAIL, ID, MANAGER, STATUS, TITLE, taskActions } from './columns'

const COMMISSION = ['commission', 'Commission', money]
const FROM = ['from_account', 'From Account'], TO = ['to_account', 'To Account'], SERVER = ['from_server', 'Server']
const BASE = [ID, CLIENT_ID, CLIENT]
const withdrawal = [...BASE, FROM, SERVER, AMOUNT, CURRENCY, STATUS, DETAIL, CREATED, TITLE, COMMISSION, MANAGER]
const transfer = [...BASE, FROM, TO, ['from_server', 'From Server'], ['to_server', 'To Server'], AMOUNT, CURRENCY, STATUS, TITLE, CREATED, MANAGER, DETAIL]
const application = [...BASE, MANAGER, STATUS, TITLE, CREATED]
const documents = [...BASE, STATUS, ['doc_type', 'Document'], MANAGER, TITLE, CREATED, DETAIL]
const change = [...BASE, MANAGER, STATUS, TITLE, ['topic', 'Topic'], ['new_value', 'New Changes'], CREATED]
// topic, label, opened columns, closed columns
const TABS = [
  ['Deposit', 'Deposits', [...BASE, AMOUNT, CURRENCY, STATUS, TITLE, CREATED, TO, DETAIL, COMMISSION, MANAGER], [...BASE, TO, AMOUNT, CURRENCY, STATUS, DETAIL, CREATED, TITLE, COMMISSION, MANAGER]],
  ['Withdrawal', 'Withdrawals', withdrawal, withdrawal], ['Transfer', 'Transfers', transfer, transfer], ['Application', 'Applications', application, application], ['Documents', 'Documents', documents, documents], ['Change Info', 'Change Info', change, change],
]

export default function ListPage() {
  const { platforms, task_statuses: statuses } = useLookups()
  const [query] = useSearchParams()
  const [tab, setTab] = useState('Deposit')
  const [f, setF] = useState({ range: {} })
  const [, label, opened, closed] = TABS.find((t) => t[0] === tab)
  const params = {
    topic__in: tab === 'Change Info' ? 'Change Info,Leverage' : tab, client: query.get('client') ?? undefined, status: f.status ?? undefined, created_at__date__gte: f.range.from, created_at__date__lte: f.range.to,
    ...(f.source === 'CRM' ? { initiated_on: 'CRM' } : { platform: f.source ?? undefined }),
  }
  const slug = tab.toLowerCase().replace(' ', '-')
  return (
    <>
      <h2 className="page-title">Tasks List</h2>
      <Tabs tabs={TABS.map((t) => [t[0], t[1]])} value={tab} onChange={setTab} />
      <div className="card-head"><h3 className="page-title">{label}</h3><div className="flex flex-wrap gap-2">
        <Select className="field-auto" aria-label="Status" placeholder="All Status" value={f.status} options={statuses} onChange={(status) => setF({ ...f, status })} />
        <Select className="field-auto" aria-label="Platform" placeholder="Platform" value={f.source} options={[{ id: 'CRM', name: 'CRM' }, ...platforms]} onChange={(source) => setF({ ...f, source })} />
        <DateRange value={f.range} onChange={(range) => setF({ ...f, range })} /></div></div>
      <div className="card"><DataTable key={`o${tab}`} id={`tasks-open-${slug}`} title="Opened Tasks" url="tasks/" sizes={[10, 50, 100, 500]} config exportable params={{ ...params, open: 1 }} columns={opened} actions={taskActions()} /></div>
      <div className="card"><DataTable key={`c${tab}`} id={`tasks-closed-${slug}`} title="Closed Tasks" url="tasks/" sizes={[10, 50, 100, 500]} config exportable params={{ ...params, open: 0 }} columns={closed} actions={taskActions()} /></div>
    </>
  )
}
