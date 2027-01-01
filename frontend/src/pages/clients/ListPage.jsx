import { useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { post } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'
import AdvancedFilters, { QuickFilters, toParams } from './filters'

const COLUMNS = [
  ['id', 'ID', null, { sort: 'id' }], ['first_name', 'First Name', null, { sort: 'first_name' }], ['referred_by', 'IS ReFERED By'], ['middle_name', 'Middle Name'], ['last_name', 'Last Name', null, { sort: 'last_name' }],
  ['email', 'Email', null, { sort: 'email' }], ['phone', 'Phone', null, { sort: 'phone' }], ['second_phone', 'Second Phone'], ['country_name', 'Country'], ['city_name', 'City'], ['manager_name', 'Manager'],
  ['has_reminder', 'Has Pending Reminder'], ['state', 'State', null, { sort: 'state' }], ['lead_status', 'Lead Status', null, { sort: 'lead_status' }], ['client_status', 'Client Status', null, { sort: 'client_status' }],
  ['whitelabel_status', 'Whitelabel Status'], ['is_funded', 'Is Funded'], ['is_trader', 'Is Trader'], ['has_referrals', 'Has IB Referrals'], ['is_ib', 'Is IB'], ['campaign_name', 'IB Campaign'], ['is_referral', 'Is A Referral'],
  ['has_pamm_accounts', 'Has PAMM Accounts'], ['has_pamm_investor_accounts', 'Has PAMM Investor Accounts'], ['creation_method', 'Creation Method'], ['first_deposit_at', 'First Deposit Date', null, { sort: 'first_deposit_at' }],
  ['first_deposit_amount', 'First Deposit Amount', money, { sort: 'first_deposit_amount' }], ['first_deposit_currency', 'First Deposit Currency'], ['first_login', 'First Login Date', null, { sort: 'first_login' }],
  ['last_login', 'Last Login Date', null, { sort: 'last_login' }], ['has_logged_in', 'Has Logged Into Portal'], ['source', 'Source', null, { sort: 'source' }], ['tag_names', 'Tags'],
]

export default function ListPage() {
  const { employees, tags } = useLookups()
  const { ok } = useToast()
  const [filters, setFilters] = useState({ deleted: 'include' })
  const [advanced, setAdvanced] = useState(false)
  const [picked, setPicked] = useState([])
  const [bulk, setBulk] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  return (
    <>
      <h2 className="page-title">Clients List <QuickFilters value={filters} onChange={setFilters} /></h2>
      <div className="card">
        <DataTable id="clients" sizes={[50, 100, 250, 500, 2500, 5000]} title="All Clients" url="clients/" config exportable selectable onSelect={setPicked} reload={reload} filters={<Button onClick={() => setAdvanced(true)}>FILTER</Button>} params={toParams(filters)} columns={COLUMNS}
          tools={picked.length > 0 && <Button kind="amber" onClick={() => setBulk(true)}>Bulk Edit ({picked.length})</Button>}
          actions={(c) => <Link className="btn" to={`/clients/center/${c.id}`}>CLIENT</Link>} />
      </div>
      {advanced && <AdvancedFilters value={filters} onApply={setFilters} onClose={() => setAdvanced(false)} />}
      {bulk && <FormModal title={`Bulk Edit: ${picked.length} clients`} submit="Apply" onClose={() => setBulk(false)}
        onSubmit={(d) => post('clients/bulk/', { ids: picked, action: d.action, value: d.manager ?? d.tags }).then((r) => { ok(`${r.updated} clients updated`); bump() })}
        fields={[
          { name: 'action', label: 'Action', type: 'select', required: true, options: [{ id: 'manager', name: 'Change Sales Manager' }, { id: 'tags_add', name: 'Add Tags' }, { id: 'tags_remove', name: 'Remove Tags' }, { id: 'convert', name: 'Convert Lead To Client' }, { id: 'delete', name: 'Delete Clients' }] },
          { name: 'manager', label: 'Sales Manager', type: 'select', required: true, options: employees, show: (v) => v.action === 'manager' },
          { name: 'tags', label: 'Tags', type: 'multi', required: true, options: tags.map((t) => ({ id: t.name, name: t.name })), show: (v) => v.action?.startsWith('tags') },
        ]} />}
    </>
  )
}
