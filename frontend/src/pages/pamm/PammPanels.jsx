import { useReducer, useState } from 'react'
import Button from '../../components/ui/Button'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { get, post } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'

const LINKS = [['client', 'Client ID'], ['client_name', 'Client Name'], ['login', 'Login ID'], ['type_name', 'Account Type'], ['platform_name', 'Platform'], ['balance', 'Balance', money], ['equity', 'Equity', money], ['factor', 'Factor'], ['performance_fee', 'Performance Fees']]
const PERIODS = [['id', 'ID'], ['start_date', 'Start Date'], ['end_date', 'End Date'], ['start_equity', 'Start Equity', money], ['end_equity', 'End Equity', money], ['net_funding', 'Net Funding', money], ['profit', 'Profit', money], ['commission', 'Commission', money], ['swaps', 'Swaps', money], ['fee_percent', 'Performance Fees %'], ['fee', 'Performance Fees', money]]

export function TraderView({ account }) {
  const { can } = useAuth()
  const { ok } = useToast()
  const [modal, setModal] = useState(null)
  const [options, setOptions] = useState([])
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const params = { trader_account: account.id }
  const openLink = async () => { const r = await get('trading-accounts/', { linked: 1, limit: 500, search: '' }); setOptions(r.results.filter((a) => a.platform_kind === 'PAMM' && a.currency === account.currency).map((a) => ({ id: a.id, name: `${a.login} - ${a.client_name} - ${money(a.equity)} ${a.currency}` }))); setModal('link') }
  return (
    <div className="grid gap-5 pt-3">
      <DataTable id="pamm-linked" title="Linked Investor Accounts" url="pamm-links/" params={{ ...params, active: true }} search={false} reload={reload} columns={LINKS}
        tools={<>{can('Link to PAMM Trader', 2) && <Button onClick={openLink}>Link Investor</Button>}{can('PAMM Trader Process', 2) && <Button kind="amber" onClick={() => setModal('process')}>Process Fees</Button>}</>}
        actions={(l) => can('UnLink From PAMM Trader', 2) && <Button kind="red" onClick={() => setModal(l)}>Unlink</Button>} />
      <DataTable id="pamm-unlinked" title="Unlinked Investor Accounts" url="pamm-links/" params={{ ...params, active: false }} search={false} reload={reload} columns={LINKS.filter((c) => c[0] !== 'factor')} />
      <DataTable id="pamm-closed-fees" title="Closed Fees" url="pamm-periods/" params={{ link__trader_account: account.id, end_date__isnull: false }} search={false} reload={reload} columns={PERIODS} />
      <DataTable id="pamm-floating" title="Floating Fees" url="pamm-links/floating/" params={params} search={false} reload={reload} columns={[['client', 'Client ID'], ['client_name', 'Client Name'], ['login', 'Login ID'], ['equity', 'Equity', money], ['pending_fees', 'Pending Fees', money], ['processing_date', 'Processing Date']]} />
      {modal === 'link' && <FormModal title="Link Investor" onClose={() => setModal(null)} onSubmit={(d) => post('pamm-links/connect/', { ...d, trader_account: account.id }).then(() => { ok('Investor linked'); bump() })} fields={[{ name: 'investor_account', label: 'PAMM investor account', type: 'select', options, required: true }]} />}
      {modal === 'process' && <ConfirmModal danger typed={account.login} title="Process performance fees" confirm="Process" text="This closes the current period and moves the fee of every investor in profit to the trader account now." onClose={() => setModal(null)} onConfirm={(confirm) => post('pamm-links/process/', { trader_account: account.id, confirm }).then((r) => { ok(`${r.length} investors processed`); bump() })} />}
      {modal?.id && <ConfirmModal danger confirm="Unlink" title="Unlink investor" text={`Unlink ${modal.login}? The open period is closed and any performance fee is charged first.`} onClose={() => setModal(null)} onConfirm={() => post('pamm-links/disconnect/', { investor_account: modal.investor_account }).then(() => { ok('Investor unlinked'); bump() })} />}
    </div>
  )
}

export function InvestorView({ account }) {
  return (
    <div className="grid gap-5 pt-3">
      <DataTable id="pamm-investor-links" title="PAMM Trader" url="pamm-links/" params={{ investor_account: account.id }} search={false} columns={[['trader_login', 'Trader Login'], ['linked_at', 'Linked Date'], ['unlinked_at', 'Unlinked Date'], ['factor', 'Factor'], ['performance_fee', 'Performance Fees'], ['active', 'Active']]} />
      <DataTable id="pamm-investor-periods" title="Performance Fees" url="pamm-periods/" params={{ link__investor_account: account.id }} search={false} columns={PERIODS} />
    </div>
  )
}
