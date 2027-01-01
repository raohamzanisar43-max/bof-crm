import { useReducer, useState } from 'react'
import Button from '../../components/ui/Button'
import { DateRange } from '../../components/ui/Input'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { post } from '../../utils/api'
import { money } from '../../utils/formatters'

export function RebatesTable({ params, title }) {
  const [range, setRange] = useState({})
  return <DataTable sizes={[10, 25, 50, 100]} id="rebates" title={title} url="rebates/" exportable params={{ ...params, created_at__date__gte: range.from, created_at__date__lte: range.to }} filters={<DateRange value={range} onChange={setRange} />} columns={[
    ['client', 'Client ID'], ['client_name', 'Client Name'], ['ib', 'IB ID'], ['ib_name', 'IB Name'], ['login', 'Login ID'], ['ticket', 'Trade ID'], ['close_time', 'Activity Time'], ['platform_name', 'Platform'], ['symbol_name', 'Symbol'], ['contract_size', 'Contract Size'], ['lots', 'Lots'],
    ['amount', 'Rebate', money, { sort: 'amount' }], ['currency', 'Currency'], ['platform_commission', 'Platfrom Commission', money], ['campaign_name', 'Campaign'], ['rule', 'Rule ID'], ['rule_name', 'Rule'], ['level', 'Level', null, { sort: 'level' }]]} />
}

export function IssuesTable({ params, title }) {
  const { run } = useToast()
  const [picked, setPicked] = useState([])
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const go = async (ids) => { const query = new URLSearchParams(params).toString(); await run(post(`rebate-issues/reprocess/?${query}`, ids ? { ids } : {}).then((r) => r), 'Reprocessed. Anything still failing stays in this list.'); bump() }
  return <DataTable id="rebate-issues" title={title} url="rebate-issues/" exportable selectable onSelect={setPicked} params={params} reload={reload} tools={<>{picked.length > 0 && <Button onClick={() => go(picked)}>Reprocess ({picked.length})</Button>}<Button kind="amber" onClick={() => go()}>Reprocess All</Button></>} columns={[
    ['ticket', 'Ticket'], ['symbol_name', 'Symbol'], ['client', 'Client ID'], ['client_name', 'Client Name'], ['ib', 'IB ID'], ['ib_name', 'IB Name'], ['login', 'Login ID'], ['group_name', 'Account Group'], ['type_name', 'Account Type'], ['campaign', 'Campaign ID'], ['rule', 'Rule ID'], ['error', 'Error'], ['attempt_at', 'Attempt At']]} />
}

export default function RebatesPage() {
  const [open, setOpen] = useState(null)
  return (
    <>
      <h2 className="page-title">Rebates</h2>
      <div className="card"><DataTable id="rebate-platforms" title="All Platforms" url="rebates/platforms/" search={false} columns={[['id', 'ID'], ['name', 'Name'], ['tickets', 'Tickets Processed']]} actions={(p) => <Button onClick={() => setOpen(p)}>Open</Button>} /></div>
      {open && <div key={open.id}><h3 className="page-title">Platform: {open.name}</h3><div className="card"><RebatesTable title="Processed Rebates" params={{ trade__account__platform: open.id }} /></div><div className="card"><IssuesTable title="Failed Rebates" params={{ trade__account__platform: open.id }} /></div></div>}
    </>
  )
}
