import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import DataTable from '../../../components/ui/Table'
import Tabs from '../../../components/ui/Tabs'
import { get } from '../../../utils/api'
import { money } from '../../../utils/formatters'
import { LinksTable } from '../../ibs/LinksPage'
import { TraderView } from '../../pamm/PammPanels'

function Node({ node }) {
  return <li><Link className="info" to={`/clients/center/${node.id}`}>{node.name} ({node.id})</Link> {node.is_ib && <span className="badge">IB {node.campaign}</span>} {node.accounts.map((a) => <small key={a.id}> [{a.login} {a.currency}]</small>)}{node.children.length > 0 && <ul className="pl-6" style={{ borderLeft: '1px solid #ccd5da' }}>{node.children.filter(Boolean).map((n) => <Node key={n.id} node={n} />)}</ul>}</li>
}

export function IBManagementTab({ client }) {
  const [tab, setTab] = useState('links')
  const [tree, setTree] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { if (tab === 'tree') get(`ibs/${client.id}/tree/`).then(setTree).catch(() => {}) }, [tab, client.id])
  return (
    <>
      <Tabs tabs={[['links', 'Links'], ['tree', 'IB Tree'], ['rebates', 'Rebates'], ['accounts', 'IB Wallet']]} value={tab} onChange={setTab} />
      {tab === 'links' && <LinksTable client={client} reload={reload} onChange={bump} />}
      {tab === 'tree' && <div className="card"><h4>IB Family</h4>{tree && <ul><Node node={tree} /></ul>}</div>}
      {tab === 'rebates' && <div className="card"><DataTable id="ib-rebates" title="Rebates" url="rebates/" exportable params={{ ib: client.id }} columns={[['created_at', 'Processed At', null, { sort: 'created_at' }], ['client_name', 'Client'], ['login', 'Login ID'], ['ticket', 'Trade ID'], ['symbol_name', 'Symbol'], ['lots', 'Lots'], ['amount', 'Rebate', money, { sort: 'amount' }], ['currency', 'Currency'], ['rule_name', 'Rule'], ['level', 'Level']]} /></div>}
      {tab === 'accounts' && <div className="card"><DataTable id="ib-accounts" title="IB Wallet" url="trading-accounts/" params={{ client: client.id }} columns={[['login', 'Login'], ['platform_name', 'Platform'], ['currency', 'Currency'], ['balance', 'Balance', money], ['available', 'Available to withdraw', money]]} /></div>}
    </>
  )
}

export function PammTab({ client }) {
  const [accounts, setAccounts] = useState([])
  useEffect(() => { get('trading-accounts/', { client: client.id, is_pamm_trader: true }).then((r) => setAccounts(r.results)).catch(() => {}) }, [client.id])
  if (!accounts.length) return <p className="card">Mark one of this client's accounts as PAMM Trader account in Trading Accounts &gt; Account Settings.</p>
  return accounts.map((a) => <div className="card" key={a.id}><h4>{a.platform_name}: {a.login}</h4><TraderView account={a} /></div>)
}
