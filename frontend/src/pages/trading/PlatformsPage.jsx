import { useEffect, useReducer, useState } from 'react'
import Button from '../../components/ui/Button'
import { EditableField } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import ReorderModal from '../../components/ui/ReorderModal'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { statusClass } from '../../utils/formatters'

const STATUS = (v) => <b className={statusClass(v)}>{v}</b>
const LEVERAGES = [1, 2, 5, 10, 20, 25, 30, 50, 100, 200, 300, 400, 500, 1000, 2000]

function RulePanel({ rule: start, platform, groups, onChange, onDeleted }) {
  const { countries, regions, kyc_rules: kyc, platforms } = useLookups()
  const { can } = useAuth()
  const { run } = useToast()
  const [rule, setRule] = useState(start)
  const [modal, setModal] = useState(null)
  const write = can('Server Configuration', 2)
  const save = (field) => async (v) => { const r = await run(patch(`account-type-rules/${rule.id}/`, { [field]: v }), 'Saved'); if (r) { setRule(r); onChange() } return r }
  const F = (name, label, type, options) => <EditableField label={label} type={type} options={options} value={rule[name]} readOnly={!write} onSave={save(name)} />
  const onOff = [{ id: true, name: 'On' }, { id: false, name: 'Off' }]
  return (
    <>
      <h3 className="page-title">Rule: {rule.name}</h3>
      <div className="cards-2">
        <div>
          <div className="card"><h4>Account Management</h4>{F('name', 'Name')}{F('opening_strategy', 'Opening Strategy', 'select', asOptions(['Auto Approve', 'Operations Task']))}</div>
          <div className="card"><h4>Account Type Settings</h4>{F('default_group', 'Default Group', 'select', groups)}{F('connected_pamm_platform', 'Connected PAMM Server', 'select', platforms)}{F('allowed_accounts', 'Number of accounts allowed (0 = no limit)', 'number')}{F('performance_fee', 'Performance Fee %', 'number')}</div>
          <div className="card"><h4>Paid Account Settings</h4>{F('is_paid', 'Is Paid', 'bool')}{F('paid_amount', 'Amount', 'number')}</div>
          <div className="card"><h4>Geo Filters</h4>{F('regions', 'Regions', 'multi', regions.map((r) => ({ id: r.name, name: r.name })))}{F('countries', 'Countries', 'multi', countries)}</div>
          <div className="card"><h4>KYC Flow Filters</h4>{F('kyc_rules', 'KYC Rules', 'multi', kyc)}</div>
        </div>
        <div>
          {write && <div className="card"><h4>Action bar</h4><div className="flex gap-2"><Button kind="red" onClick={() => setModal('delete')}>DELETE</Button><Button kind={rule.enabled ? 'amber' : 'green'} onClick={() => save('enabled')(!rule.enabled)}>{rule.enabled ? 'DISABLE' : 'ENABLE'}</Button><Button onClick={() => setModal('duplicate')}>DUPLICATE</Button></div></div>}
          <div className="card"><h4>Leverage Settings</h4>{F('leverages', 'Leverages', 'multi', LEVERAGES.map((l) => ({ id: l, name: `1:${l}` })))}{F('default_leverage', 'Default Leverage', 'number')}{F('leverage_strategy', 'Change Strategy', 'select', asOptions(['Auto Approve', 'Operations Task']))}
            {write && <Button onClick={() => setModal('names')}>Trade Variant Names</Button>}</div>
          <div className="card"><h4>Risk Disclosure</h4>{F('disclosure_enabled', 'Status', 'bool', onOff)}{F('disclosure_kind', 'Type', 'select', asOptions(['Text', 'Link']))}{rule.disclosure_kind === 'Link' ? F('disclosure_link', 'Link', 'url') : F('disclosure_text', 'Text', 'textarea')}</div>
          <div className="card"><h4>Account Type Descriptions</h4>{F('min_deposit', 'Minimum Deposit', 'number')}{F('commission', 'Commission')}{F('spread', 'Spread')}{F('contract_size', 'Contract Size')}{F('description', 'Description', 'textarea')}</div>
        </div>
      </div>
      {modal === 'delete' && <ConfirmModal danger confirm="Disable" text={`Disable the rule ${rule.name}? It stays in the list so existing accounts keep their rule.`} onClose={() => setModal(null)} onConfirm={() => del(`account-type-rules/${rule.id}/`).then(onDeleted)} />}
      {modal === 'duplicate' && <FormModal title="Duplicate rule" initial={{ name: `${rule.name} (copy)` }} onClose={() => setModal(null)} onSubmit={(d) => post(`account-type-rules/${rule.id}/duplicate/`, d).then(onChange)} fields={[{ name: 'name', label: 'Name', required: true }]} />}
      {modal === 'names' && <FormModal title="Trade Variant Names" submit="SAVE" initial={Object.fromEntries(rule.leverages.map((l) => [`l${l}`, rule.leverage_names[l] ?? `1:${l}`]))} onClose={() => setModal(null)} onSubmit={(d) => save('leverage_names')(Object.fromEntries(Object.entries(d).map(([k, v]) => [k.slice(1), v])))} fields={rule.leverages.map((l) => ({ name: `l${l}`, label: `1:${l} (${platform.name})` }))} />}
    </>
  )
}

function PlatformPanel({ platform: start, onChange }) {
  const { currencies } = useLookups()
  const { can } = useAuth()
  const { run, ok } = useToast()
  const [p, setP] = useState(start)
  const [type, setType] = useState(null)
  const [rule, setRule] = useState(null)
  const [groups, setGroups] = useState([])
  const [modal, setModal] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const write = can('Server Configuration', 2)
  const money = currencies.map((c) => ({ id: c.name, name: c.name }))
  const close = () => setModal(null)
  const done = (text) => () => { ok(text); bump() }
  const edit = (row, url) => setModal({ row, url })
  useEffect(() => { get('account-groups/', { platform: p.id, limit: 500 }).then((r) => setGroups(r.results)) }, [p.id, reload])
  const save = (field) => async (v) => { const r = await run(patch(`platforms/${p.id}/`, { [field]: v }), 'Saved'); if (r) { setP(r); onChange() } return r }
  const params = { platform: p.id }
  const [types, setTypes] = useState([])
  useEffect(() => { get('account-types/', { platform: p.id, limit: 500 }).then((r) => setTypes(r.results)) }, [p.id, reload])
  return (
    <>
      <h3 className="page-title">Platform: {p.name}</h3>
      <div className="cards-2">
        <div className="card"><h4>Platform Settings</h4><EditableField label="Name" value={p.name} readOnly={!write} onSave={save('name')} /><EditableField label="Platform Status" type="bool" options={[{ id: true, name: 'Enabled' }, { id: false, name: 'Disabled' }]} value={p.enabled} readOnly={!write} onSave={save('enabled')} /></div>
        {p.is_pamm && <div className="card"><h4>PAMM Settings</h4><EditableField label="Processing time" type="select" options={asOptions(['Weekly', 'Monthly', 'On Unlink'])} value={p.pamm_processing_time} readOnly={!write} onSave={save('pamm_processing_time')} /><EditableField label="Investor linking" type="select" options={asOptions(['Ops Task', 'Popup List', 'Off'])} value={p.pamm_investor_linking} readOnly={!write} onSave={save('pamm_investor_linking')} /></div>}
      </div>
      <div className="card"><DataTable id="account-types" title={`${p.name} Account Types`} url="account-types/" params={params} reload={reload} columns={[['id', 'ID'], ['name', 'Name'], ['currency', 'Currency'], ['is_demo', 'Demo'], ['rules_count', 'Rules'], ['status', 'Status', STATUS], ['portal_ordering', 'Portal Ordering']]}
        tools={<><Button onClick={bump}>Refresh now</Button>{write && <><Button kind="green" onClick={() => setModal('type')}>Add New Account Type</Button><Button onClick={() => setModal('orderTypes')}>REORDER</Button></>}</>} actions={(t) => <Button onClick={() => { setType(t); setRule(null) }}>OPEN</Button>} /></div>
      {type && <div className="card"><div className="card-head"><h4>Account Type: {type.name}</h4>{write && <div className="flex gap-2"><Button onClick={() => edit(type, 'account-types')}>EDIT</Button><Button onClick={() => setModal('copyType')}>DUPLICATE</Button><Button kind="red" onClick={() => setModal('offType')}>DISABLE</Button><Button kind="green" onClick={() => setModal('rule')}>Add New Rule</Button></div>}</div>
        <DataTable id="account-rules" title="Rules" url="account-type-rules/" params={{ account_type: type.id }} reload={reload} columns={[['id', 'ID'], ['name', 'Name'], ['default_group_name', 'Default Group'], ['min_deposit', 'Minimum Deposit'], ['opening_strategy', 'Opening Strategy'], ['country_names', 'Countries'], ['status', 'Status', STATUS]]} actions={(r) => <Button onClick={() => setRule(r)}>OPEN</Button>} /></div>}
      {rule && <RulePanel key={rule.id} rule={rule} platform={p} groups={groups} onChange={bump} onDeleted={() => { setRule(null); bump() }} />}
      <div className="card"><DataTable id="platform-groups" title={`${p.name} Groups`} url="account-groups/" params={params} reload={reload} columns={[['id', 'Group ID'], ['platform_name', 'Platform'], ['name', 'Name'], ['currency', 'Currency'], ['swap_free', 'Swap-Free'], ['account_type_name', 'Account Type'], ['edited_at', 'Last Edited'], ['edited_by_name', 'Edited By'], ['swap_add_on', 'Add on Swaps (%)'], ['portal_ordering', 'Portal Ordering']]}
        tools={<><Button onClick={bump}>Refresh now</Button>{write && <><Button kind="green" onClick={() => setModal('group')}>Add Group</Button><Button onClick={() => setModal('orderGroups')}>REORDER</Button></>}</>} actions={(g) => write && <Button onClick={() => edit(g, 'account-groups')}>EDIT</Button>} /></div>
      {can('Symbols Tab') && <div className="card"><DataTable id="platform-symbols" title={`${p.name} Symbols`} url="symbols/" params={params} reload={reload} columns={[['id', 'Id'], ['name', 'Name'], ['description', 'Description'], ['contract_size', 'Contract Size'], ['override_contract', 'Override Contract']]} tools={<><Button onClick={bump}>Refresh now</Button>{can('Symbols Tab', 2) && <Button kind="green" onClick={() => setModal('symbol')}>Add Symbol</Button>}</>} actions={(s) => can('Symbols Tab', 2) && <Button onClick={() => edit(s, 'symbols')}>EDIT</Button>} /></div>}
      <div className="cards-2"><div className="card"><DataTable id="group-logs" title="Group Logs" url="platform-logs/" size={10} params={{ ...params, kind: 'group' }} reload={reload} columns={[['created_at', 'Date'], ['created_by_name', 'Created By'], ['note', 'Note']]} /></div><div className="card"><DataTable id="account-logs" title="Account Logs" url="platform-logs/" size={10} params={{ ...params, kind: 'account' }} reload={reload} columns={[['created_at', 'Date'], ['created_by_name', 'Created By'], ['note', 'Note']]} /></div></div>
      {(modal === 'type' || modal?.url === 'account-types') && <FormModal title="Account Type" initial={modal.row ?? { platform: p.id, currency: 'USD', is_demo: false, show_in_portal: true, enabled: true }} onClose={close} onSubmit={(d) => (modal.row ? patch(`account-types/${modal.row.id}/`, d).then(setType) : post('account-types/', d)).then(done('Saved'))} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'currency', label: 'Currency', type: 'select', options: money, required: true }, { name: 'is_demo', label: 'Is Demo', type: 'bool' }, { name: 'show_in_portal', label: 'Show in Portal', type: 'bool' }, { name: 'enabled', label: 'Enabled', type: 'bool' }]} />}
      {(modal === 'group' || modal?.url === 'account-groups') && <FormModal title="Group" initial={modal.row ?? { platform: p.id, currency: 'USD', swap_free: false, swap_add_on: 0, enabled: true }} onClose={close} onSubmit={(d) => (modal.row ? patch(`account-groups/${modal.row.id}/`, d) : post('account-groups/', d)).then(done('Saved'))} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'currency', label: 'Currency', type: 'select', options: money, required: true }, { name: 'account_type', label: 'Account Type', type: 'select', options: types }, { name: 'swap_free', label: 'Swap-Free', type: 'bool' }, { name: 'swap_add_on', label: 'Add on Swaps (%)', type: 'number' }, { name: 'enabled', label: 'Enabled', type: 'bool' }]} />}
      {(modal === 'symbol' || modal?.url === 'symbols') && <FormModal title="Symbol" initial={modal.row ?? { platform: p.id, category: 'FOREX', contract_size: 100000, point: 0.00001 }} onClose={close} onSubmit={(d) => (modal.row ? patch(`symbols/${modal.row.id}/`, { ...d, override_contract: d.override_contract || null }) : post('symbols/', d)).then(done('Saved'))} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'category', label: 'Type', type: 'select', options: asOptions(['FOREX', 'CFD', 'METAL', 'STOCKS']) }, { name: 'description', label: 'Description' }, { name: 'contract_size', label: 'Contract Size', type: 'number', required: true }, { name: 'override_contract', label: 'Override Contract', type: 'number' }, { name: 'point', label: 'Point size', type: 'number', required: true }]} />}
      {modal === 'rule' && <FormModal title="Add New Rule" initial={{ account_type: type.id }} onClose={close} onSubmit={(d) => post('account-type-rules/', d).then((r) => { setRule(r); done('Rule created')() })} fields={[{ name: 'name', label: 'Rule Name', required: true }, { name: 'default_group', label: 'Default Group', type: 'select', options: groups }]} />}
      {modal === 'copyType' && <FormModal title="Duplicate account type" initial={{ name: `${type.name} (copy)` }} onClose={close} onSubmit={(d) => post(`account-types/${type.id}/duplicate/`, d).then(done('Duplicated'))} fields={[{ name: 'name', label: 'Name', required: true }]} />}
      {modal === 'offType' && <ConfirmModal danger confirm="Disable" text={`Disable ${type.name}? Nobody can open new accounts of this type.`} onClose={close} onConfirm={() => del(`account-types/${type.id}/`).then(() => { setType(null); done('Disabled')() })} />}
      {modal === 'orderTypes' && <ReorderModal title="Reordering Account Types" url="account-types/" params={params} onDone={bump} onClose={close} />}
      {modal === 'orderGroups' && <ReorderModal title="Reordering Groups" url="account-groups/" params={params} onDone={bump} onClose={close} />}
    </>
  )
}

export default function PlatformsPage() {
  const { can } = useAuth()
  const { run } = useToast()
  const [limit, setLimit] = useState(null)
  const [open, setOpen] = useState(null)
  const [ordering, setOrdering] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const write = can('Server Configuration', 2)
  useEffect(() => { get('platforms/limit/').then((r) => setLimit(r.limit)).catch(() => {}) }, [])
  return (
    <>
      <h2 className="page-title">Platforms</h2>
      <div className="card"><h4>Global Limit On Auto Approve</h4><div style={{ maxWidth: 420 }}><EditableField label="Limit" type="number" value={limit} readOnly={!write} onSave={async (v) => { const r = await run(patch('platforms/limit/', { limit: v }), 'Saved'); if (r) setLimit(r.limit); return r }} /></div></div>
      <div className="card"><DataTable id="platforms" title="Platforms" url="platforms/" reload={reload} tools={write && <Button onClick={() => setOrdering(true)}>REORDER</Button>} columns={[['id', 'ID'], ['name', 'Name'], ['status', 'Platform Status', STATUS], ['portal_ordering', 'Portal Ordering'], ['kind', 'Platform', null, { hidden: true }], ['last_active', 'Last Active Date', null, { hidden: true }]]} actions={(p) => <Button onClick={() => setOpen(p)}>OPEN</Button>} /></div>
      {open && <PlatformPanel key={open.id} platform={open} onChange={bump} />}
      {ordering && <ReorderModal title="Reordering Platforms" url="platforms/" onDone={bump} onClose={() => setOrdering(false)} />}
    </>
  )
}
