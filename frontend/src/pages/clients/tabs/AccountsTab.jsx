import { useReducer, useState } from 'react'
import Button from '../../../components/ui/Button'
import { Info } from '../../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../../components/ui/Modal'
import DataTable from '../../../components/ui/Table'
import Tabs from '../../../components/ui/Tabs'
import { useToast } from '../../../components/ui/Toast'
import { get, patch, post } from '../../../utils/api'
import { useAuth, useLookups } from '../../../utils/AuthContext'
import { money, yesNo } from '../../../utils/formatters'
import { InvestorView, TraderView } from '../../pamm/PammPanels'
import { RebateStructure } from '../../ibs/RebateStructure'

const m = (key, label) => [key, label, money, { sort: ['balance', 'credit'].includes(key) ? key : undefined }]
const COLUMNS = [
  ['id', 'Account ID', null, { sort: 'id' }], ['login', 'Login', null, { sort: 'login' }], ['group_name', 'Group'], ['book', 'Book'], ['platform_name', 'Platform'], ['type_name', 'Type'], ['status', 'Status'], ['currency', 'Currency'], m('balance', 'Balance'),
  m('deposits', 'Deposits'), m('withdrawals', 'Withdrawals'), m('pending_deposits', 'Pending Deposits'), m('pending_withdrawals', 'Pending Withdrawals'), m('equity', 'Equity'), m('credit', 'Credit'), ['created_at', 'Creation Date', null, { sort: 'created_at' }], m('available', 'Available to withdraw'),
]
export const OPEN_TRADES = [['ticket', 'Ticket'], ['symbol_name', 'Symbol'], ['side', 'Type'], ['lots', 'Lots'], ['open_time', 'Open Time', null, { sort: 'open_time' }], ['open_price', 'Open Price'], ['close_price', 'Current Price'], ['profit', 'Current Profit', money]]
export const CLOSED_TRADES = [['ticket', 'Ticket'], ['symbol_name', 'Symbol'], ['side', 'Type'], ['lots', 'Lots'], ['open_time', 'Open Time', null, { sort: 'open_time' }], ['close_time', 'Close Time', null, { sort: 'close_time' }], ['open_price', 'Open Price'], ['close_price', 'Close Price'], ['profit', 'Profit', money, { sort: 'profit' }], ['commission', 'Commission', money]]

function AccountDetail({ account: start, onChange }) {
  const { can } = useAuth()
  const { groups } = useLookups()
  const { ok } = useToast()
  const [a, setA] = useState(start)
  const [tab, setTab] = useState('details')
  const [modal, setModal] = useState(null)
  const done = (r, text) => { if (r?.id) setA((old) => ({ ...old, ...r })); ok(text); onChange() }
  const close = () => setModal(null)
  const external = ['MT4', 'MT5'].includes(a.platform_kind)
  const isInvestor = a.platform_kind === 'PAMM'
  const tabs = [['details', 'Details'], ...(external ? [['open', 'Open Trades'], ['closed', 'Trading History']] : []), ...(can('New Transaction Page') ? [['funding', 'Funding']] : []), ...(a.is_pamm_trader || isInvestor ? [['pamm', 'PAMM']] : []), ...(can('Rebates Report') ? [['rebates', 'Rebates Structure']] : [])]
  const server = can('Server Configuration', 2)
  return (
    <div className="card">
      <h4>{a.platform_name}: {a.login} ({a.type_name})</h4>
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === 'details' && <div className="cards-2">
        <div><h4>Account Management</h4><div className="flex flex-wrap gap-2 py-2">
          {external && can('CC: TA: Details: Reset Password') && <Button kind="amber" onClick={() => setModal('reset')}>Reset Password</Button>}
          {external && can('CC: TA: Details: Change Password') && <Button onClick={() => setModal('password')}>Change Password</Button>}
          {can('Leverage', 2) && external && <Button onClick={() => setModal('leverage')}>Change Leverage</Button>}
          {a.is_demo && can('CC: TA: Create New') && <Button kind="green" onClick={() => setModal('demo')}>Deposit To Demo</Button>}
          {server && <Button onClick={() => setModal('settings')}>Account Settings</Button>}
          {can('Unlink Trading Account') && <Button kind="red" onClick={() => setModal('unlink')}>Unlink Account</Button>}
        </div></div>
        <div><h4>Account Settings</h4><Info label="Group">{a.group_name}</Info><Info label="Leverage">1:{a.leverage}</Info><Info label="Book">{a.book}</Info><Info label="Read Only">{yesNo(a.read_only)}</Info><Info label="PAMM Trader">{yesNo(a.is_pamm_trader)}</Info><Info label="Margin">{money(a.margin)}</Info><Info label="Free Margin">{money(a.margin_free)}</Info><Info label="Floating P/L">{money(a.floating_pl)}</Info></div>
      </div>}
      {tab === 'open' && <DataTable id="open-trades" title="OPEN TRADING HISTORY" url="trades/" params={{ account: a.id, close_time__isnull: true }} columns={OPEN_TRADES} />}
      {tab === 'closed' && <DataTable id="closed-trades" title="CLOSED TRADING HISTORY" url="trades/" params={{ account: a.id, close_time__isnull: false }} columns={CLOSED_TRADES} />}
      {tab === 'funding' && <DataTable id="account-funding" title="Funding" url="transactions/" params={{ account: a.id }} columns={[['id', 'ID'], ['sub_type', 'Type'], ['created_at', 'Date Issued'], ['from_label', 'From'], ['to_label', 'To'], ['amount_processed', 'Amount', money], ['currency', 'Currency'], ['status', 'Status']]} />}
      {tab === 'pamm' && (isInvestor ? <InvestorView account={a} /> : <TraderView account={a} />)}
      {tab === 'rebates' && <RebateStructure account={a.id} />}
      {modal === 'reset' && <ConfirmModal text={`Create a new trading password for ${a.login} and email it to the client?`} onClose={close} onConfirm={() => post(`trading-accounts/${a.id}/password/`, {}).then((r) => done(null, r.detail))} />}
      {modal === 'unlink' && <ConfirmModal danger confirm="Unlink" typed={a.login} text={`Account ${a.login} will no longer belong to this client.`} onClose={close} onConfirm={() => post(`trading-accounts/${a.id}/unlink/`).then((r) => done(null, r.detail))} />}
      {modal === 'password' && <FormModal title="Change Password" onClose={close} onSubmit={(d) => post(`trading-accounts/${a.id}/password/`, d).then((r) => done(null, r.detail))} fields={[{ name: 'password', label: 'New password', type: 'password', required: true }]} />}
      {modal === 'leverage' && <FormModal title="Change Leverage" initial={{ leverage: a.leverage }} onClose={close} onSubmit={(d) => post(`trading-accounts/${a.id}/leverage/`, d).then((r) => done(r, 'Leverage changed'))} fields={[{ name: 'leverage', label: 'Leverage 1:', type: 'number', min: 1, required: true }]} />}
      {modal === 'demo' && <FormModal title="Add Deposit Amount" onClose={close} onSubmit={(d) => post(`trading-accounts/${a.id}/demo_deposit/`, d).then((r) => done(r, 'Demo account funded'))} fields={[{ name: 'amount', label: 'Amount', type: 'number', min: 0.01, required: true }]} />}
      {modal === 'settings' && <FormModal title="Account Settings" initial={{ group: a.group, book: a.book, read_only: a.read_only, enabled: a.enabled, is_pamm_trader: a.is_pamm_trader }} onClose={close} onSubmit={(d) => patch(`trading-accounts/${a.id}/`, d).then((r) => done(r, 'Saved'))}
        fields={[{ name: 'group', label: 'Group', type: 'select', options: groups.filter((g) => g.platform_id === a.platform) }, { name: 'book', label: 'Booking', type: 'select', options: [{ id: 'A', name: 'A-Book' }, { id: 'B', name: 'B-Book' }] }, { name: 'read_only', label: 'Read Only', type: 'bool' }, { name: 'enabled', label: 'Enabled', type: 'bool' }, { name: 'is_pamm_trader', label: 'PAMM Trader account', type: 'bool' }]} />}
    </div>
  )
}

export default function AccountsTab({ client }) {
  const { can } = useAuth()
  const { account_types: types, platforms } = useLookups()
  const { ok } = useToast()
  const [open, setOpen] = useState(null)
  const [modal, setModal] = useState(null)
  const [platform, setPlatform] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const show = (a) => get(`trading-accounts/${a.id}/`).then(setOpen)
  const done = (text) => () => { ok(text); bump() }
  return (
    <>
      <div className="card">
        <DataTable id="client-accounts" title="All Accounts" url="trading-accounts/" config params={{ client: client.id, platform: platform ?? undefined }} reload={reload} columns={COLUMNS}
          tools={<>{can('Link Trading Account') && <Button onClick={() => setModal('assign')}>ASSIGN NEW ACCOUNT</Button>}{can('CC: TA: Create New') && <Button kind="green" onClick={() => setModal('create')}>CREATE NEW ACCOUNT</Button>}<Button onClick={bump}>REFRESH TRADING ACCOUNTS</Button></>}
          filters={<select className="field field-auto" aria-label="Platform" value={platform ?? ''} onChange={(e) => setPlatform(e.target.value || null)}><option value="">All Platforms</option>{platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          actions={(a) => <Button onClick={() => show(a)}>OPEN</Button>} />
      </div>
      {open && <AccountDetail key={open.id} account={open} onChange={bump} />}
      {modal === 'assign' && <FormModal title="Assign account" onClose={() => setModal(null)} onSubmit={(d) => post('trading-accounts/assign/', { ...d, client: client.id }).then(done('Account assigned'))} fields={[{ name: 'platform', label: 'Platform', type: 'select', options: platforms, required: true }, { name: 'login', label: 'Account number', type: 'number', required: true }]} />}
      {modal === 'create' && <FormModal title="Create new account" onClose={() => setModal(null)} onSubmit={(d) => post('trading-accounts/open/', { account_type: d.account_type, leverage: d.leverage || undefined, client: client.id }).then(done('Account created'))}
        fields={[{ name: 'platform', label: 'Platform', type: 'select', options: platforms, required: true }, (v) => ({ name: 'account_type', label: 'Account Type', type: 'select', required: true, options: types.filter((t) => t.platform_id === v.platform).map((t) => ({ id: t.id, name: `${t.name}${t.is_demo ? ' (Demo)' : ''}` })) }), { name: 'leverage', label: 'Leverage 1: (empty = default)', type: 'number', min: 1 }]} />}
    </>
  )
}
