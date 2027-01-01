import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Modal, { FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import { RebateStructure } from '../ibs/RebateStructure'
import Tabs from '../../components/ui/Tabs'
import { get, post } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'

const m = (k, l) => [k, l, money, { total: k, sort: ['balance', 'credit', 'margin'].includes(k) ? k : undefined }]
const MONEY = [m('balance', 'Balance'), m('credit', 'Credit'), m('margin', 'Margin'), m('margin_free', 'Margin Free'), m('equity', 'Equity'), m('real_equity', 'Real Equity'), ['currency', 'Currency', null, { sort: 'currency' }]]
const LOGIN = ['login', 'Login', null, { sort: 'login' }], PLATFORM = ['platform_name', 'Platform', null, { sort: 'platform' }]
const KIND = [['type_name', 'Type'], ['group_name', 'Group'], ['leverage', 'Leverage', null, { sort: 'leverage' }]]
const LINKED = [['id', 'ID', null, { hidden: true }], LOGIN, PLATFORM, ['client', 'Client ID', null, { sort: 'client' }], ['client_name', 'Client Name'], ['book', 'Book', null, { hidden: true }], ...KIND, ...MONEY, ['rule_name', 'Rule Name']]
const UNLINKED = [['id', 'ID', null, { sort: 'id' }], LOGIN, PLATFORM, ...KIND, ...MONEY]

export default function ListPage() {
  const { can } = useAuth()
  const [tab, setTab] = useState('1')
  const [totals, setTotals] = useState(null)
  const [structure, setStructure] = useState(null)
  const [linking, setLinking] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { setTotals(null); get('trading-accounts/totals/', { linked: tab }).then((t) => setTotals(Object.fromEntries(Object.entries(t).map(([k, v]) => [k, money(v)])))).catch(() => {}) }, [tab])
  return (
    <>
      <h2 className="page-title">Accounts List</h2>
      <Tabs tabs={[['1', 'Linked Accounts'], ...(can('Link Trading Account') ? [['0', 'UnLinked Accounts']] : [])]} value={tab} onChange={setTab} />
      <div className="card"><DataTable key={tab} sizes={[50, 250, 500, 1000]} id={tab === '1' ? 'linked-accounts' : 'unlinked-accounts'} title={tab === '1' ? 'linked' : 'unlinked'} url="trading-accounts/" params={{ linked: tab }} totals={totals} config exportable columns={tab === '1' ? LINKED : UNLINKED} reload={reload}
        actions={(a) => (a.client
          ? <><Link className="btn" to={`/clients/center/${a.client}?tab=accounts`}>CLIENT</Link><Button onClick={() => setStructure(a)}>REBATE STRUCT</Button></>
          : can('Link Trading Account') && <Button onClick={() => setLinking(a)}>LINK</Button>)} /></div>
      {structure && <Modal wide title={`Rebate Structure: ${structure.login}`} onClose={() => setStructure(null)}><RebateStructure account={structure.id} /></Modal>}
      {linking && <FormModal title={`Link account ${linking.login}`} submit="LINK" onClose={() => setLinking(null)} fields={[{ name: 'client', label: 'Client', type: 'client', required: true }]}
        onSubmit={(d) => post('trading-accounts/assign/', { client: d.client, platform: linking.platform, login: linking.login }).then(bump)} />}
    </>
  )
}
