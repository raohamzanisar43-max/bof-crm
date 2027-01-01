import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { MultiSelect, Select } from '../../components/ui/Input'
import Modal, { ConfirmModal, FormModal } from '../../components/ui/Modal'
import { SimpleTable } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { CONDITIONS, asOptions } from '../../utils/constants'

const TEXT = [['crm_ids', 'CRM ID'], ['names', 'Full name'], ['emails', 'Email'], ['accounts', 'Account number'], ['phones', 'Phone']]
const CLIENT_BOOLEANS = [
  ['has_logged_in', 'Has Logged Into Portal'], ['is_verified', 'Is Verified (Docs or Manually)'], ['verified_manually', 'Verified Manually'], ['is_funded', 'Is Funded'],
  ['is_trader', 'Is Trader'], ['is_ib', 'Is IB'], ['has_referrals', 'Has IB Referrals'], ['is_referral', 'IS IB Referral'], ['is_pamm_trader', 'IS PAMM'],
  ['has_pamm_accounts', 'Has PAMM Accounts'], ['has_pamm_investors', 'Has PAMM Investors'],
].map(([id, name]) => ({ id, name }))
const MATCH = [{ id: 'all', name: 'Must match all ("And" condition)' }, { id: 'any', name: 'Match any ("OR" condition)' }]
const MODES = [['include', 'Include items'], ['exclude', 'Exclude items'], ['off', "Don't apply any filter"]]

function Checks({ title, options, value, onChange }) {
  const picked = [value ?? []].flat()
  return (
    <fieldset className="min-w-0">
      <legend className="font-bold">{title}</legend>
      {options.map((o) => <label key={o.id} className="flex items-center gap-1"><input type="checkbox" checked={picked.includes(o.id)} onChange={(e) => onChange(e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id))} /> {o.name}</label>)}
    </fieldset>
  )
}

function Mode({ name, value = 'include', onChange }) {
  return <div className="mt-3 border-t border-blue pt-3">{MODES.map(([id, label]) => <label key={id} className="flex items-center gap-1"><input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} /> {label}</label>)}</div>
}

function Section({ title, and, children }) {
  return <div className="card"><h4 className="mb-3">{and && <span className="warn">AND </span>}{title}</h4>{children}</div>
}

/** filters object -> query string params */
export const toParams = (filters) => Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, Array.isArray(v) ? v.join(',') : v]))

/** State / Manager / Deleted selects next to the page title */
export function QuickFilters({ value, onChange }) {
  const { client_states: states, employees } = useLookups()
  const set = (key) => (v) => onChange({ ...value, [key]: v })
  return (
    <>
      <Select className="field-auto" aria-label="State" placeholder="State (All)" value={value.state} options={states} onChange={set('state')} />
      <Select className="field-auto" aria-label="Manager" placeholder="Manager (All)" value={value.manager} options={employees} onChange={set('manager')} />
      <Select className="field-auto" aria-label="Deleted" value={value.deleted ?? 'exclude'} options={[{ id: 'exclude', name: 'Exclude Deleted' }, { id: 'include', name: 'Include Deleted' }]} onChange={set('deleted')} />
    </>
  )
}

function SavedFilters({ onLoad }) {
  const { run } = useToast()
  const [rows, setRows] = useState([])
  const [removing, setRemoving] = useState(null)
  const [duplicating, setDuplicating] = useState(null)
  const load = () => get('search-profiles/', { limit: 200 }).then((r) => setRows(r.results))
  useEffect(() => { load() }, [])
  return (
    <>
      <SimpleTable rows={rows} columns={[['id', 'ID'], ['name', 'Name'], ['description', 'Description'], ['tags', 'Tags', (t) => t.join(', ')], ['created_at', 'Created At'], ['created_by_name', 'Created By']]}
        actions={(r) => <><Button onClick={() => onLoad(r)}>Load</Button><Button kind="amber" onClick={() => setDuplicating(r)}>Duplicate</Button><Button kind="red" onClick={() => setRemoving(r)}>Delete</Button></>} />
      {duplicating && <FormModal title="Duplicate filter" initial={{ name: `${duplicating.name} (copy)` }} fields={[{ name: 'name', label: 'Name', required: true }]} onClose={() => setDuplicating(null)} onSubmit={(d) => post(`search-profiles/${duplicating.id}/duplicate/`, d).then(load)} />}
      {removing && <ConfirmModal danger text={`Delete the saved filter "${removing.name}"?`} confirm="Delete" onClose={() => setRemoving(null)} onConfirm={() => run(del(`search-profiles/${removing.id}/`), 'Deleted').then(load)} />}
    </>
  )
}

/** "Apply Filters" dialog used by Clients List and Clients Center */
export default function AdvancedFilters({ value, onApply, onClose }) {
  const lists = useLookups()
  const { ok } = useToast()
  const [tab, setTab] = useState('filters')
  const [draft, setDraft] = useState(value)
  const [profile, setProfile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [cities, setCities] = useState([])
  const set = (key) => (v) => setDraft((d) => ({ ...d, [key]: v }))
  const countries = draft.countries ?? []
  useEffect(() => { Promise.all(countries.map((c) => get('cities/', { country: c, limit: 500 }))).then((r) => setCities(r.flatMap((x) => x.results))) }, [JSON.stringify(countries)]) // eslint-disable-line react-hooks/exhaustive-deps
  const multi = (key, label, options) => <MultiSelect label={label} value={[draft[key] ?? []].flat()} options={options} onChange={set(key)} />
  const lookup = (kind) => lists.lookups.filter((l) => l.kind === kind)
  const match = (key) => <label className="mt-2 block">Match Condition<Select value={draft[key] ?? 'all'} options={MATCH} onChange={set(key)} /></label>
  const actions = (
    <div className="mb-3 flex justify-end gap-2">
      <Button kind="light lg" onClick={() => setDraft({ deleted: value.deleted })}>Clear</Button>
      {profile && <Button kind="amber lg" onClick={() => patch(`search-profiles/${profile.id}/`, { filters: draft }).then(() => ok('Filter updated'))}>SAVE</Button>}
      <Button kind="green lg" onClick={() => setSaving(true)}>SAVE AS</Button>
      <Button kind="lg" onClick={() => { onApply(draft); onClose() }}>SEARCH</Button>
    </div>
  )
  return (
    <Modal wide title="Apply Filters" onClose={onClose}>
      <Tabs tabs={[['filters', 'Filters'], ['load', 'Load']]} value={tab} onChange={setTab} />
      {tab === 'load' && <SavedFilters onLoad={(r) => { setDraft(r.filters); setProfile(r); setTab('filters') }} />}
      {tab === 'filters' && <>
        {actions}
        <Section title="Client General Filters">
          <div className="table-wrap"><table className="tbl">
            <thead><tr><th aria-label="Join" /><th>Filter</th><th>Condition</th><th>Value</th></tr></thead>
            <tbody>{TEXT.map(([key, label], i) => (
              <tr key={key}>
                <td><b className="warn">{i > 0 && 'OR'}</b></td><td className="text-left">{label}</td>
                <td><Select className="field-auto" aria-label={`${label} condition`} value={draft[`${key}_condition`] ?? 'contains'} options={CONDITIONS} onChange={set(`${key}_condition`)} /></td>
                <td className="w-full"><input className="field" aria-label={label} title="Separate several values with commas" value={draft[key] ?? ''} onChange={(e) => set(key)(e.target.value)} /></td>
              </tr>
            ))}</tbody>
          </table></div>
        </Section>
        <Section and title="State In"><div className="grid grid-cols-2"><Checks title="States" options={lists.client_states} value={draft.state} onChange={set('state')} /></div></Section>
        <Section and title="Status In">
          <div className="grid gap-3 sm:grid-cols-3">
            <Checks title="Lead Status" options={lists.lead_statuses} value={draft.lead_status} onChange={set('lead_status')} />
            <Checks title="Client Status" options={lists.client_statuses} value={draft.client_status} onChange={set('client_status')} />
            <Checks title="Sales Status" options={lookup('sales_status')} value={draft.sales_status} onChange={set('sales_status')} />
          </div>
          <Mode name="status_mode" value={draft.status_mode} onChange={set('status_mode')} />
        </Section>
        <Section and title="Booleans Details">
          <div className="grid gap-3 sm:grid-cols-3">
            <div><Checks title="Lead Booleans (Reminders history filter)" options={lookup('outcome_status')} value={draft.lead_history} onChange={set('lead_history')} />{match('lead_history_match')}</div>
            <div><Checks title="Client Booleans" options={CLIENT_BOOLEANS} value={draft.client_booleans} onChange={set('client_booleans')} />{match('client_booleans_match')}</div>
            <div><Checks title="Has account on" options={lists.platforms} value={draft.platforms} onChange={set('platforms')} />{match('platforms_match')}</div>
          </div>
          <Mode name="booleans_mode" value={draft.booleans_mode} onChange={set('booleans_mode')} />
        </Section>
        <Section and title="Geographical Details">
          <div className="table-wrap" style={{ overflow: 'visible' }}><table className="tbl"><thead><tr><th>Country</th><th>Cities</th><th>Actions</th></tr></thead>
            <tbody><tr><td className="w-1/2">{multi('countries', 'Countries', lists.countries)}</td><td className="w-1/2">{multi('cities', 'Cities', cities)}</td><td><Button kind="light" icon="trash" title="Clear geography" onClick={() => setDraft((d) => ({ ...d, countries: [], cities: [] }))} /></td></tr></tbody></table></div>
        </Section>
        <Section and title="Management Details">
          <table className="tbl"><thead><tr><th>Filter</th><th>Value</th><th>Actions</th></tr></thead>
            <tbody>{[['department_types', 'Department Types', asOptions(['Sales', 'Operation', 'Custom'])], ['departments', 'Departments', lists.departments], ['manager', 'Managers', lists.employees], ['tags', 'Tags', lists.tags]].map(([key, label, options]) => (
              <tr key={key}><td className="text-left">{label}</td><td className="w-full">{multi(key, label, options)}</td><td><Button kind="light" icon="trash" title={`Clear ${label}`} onClick={() => set(key)([])} /></td></tr>
            ))}</tbody></table>
        </Section>
        {actions}
      </>}
      {saving && <FormModal title="Save filter" initial={{ filters: draft, tags: [] }} onClose={() => setSaving(false)} onSubmit={(d) => post('search-profiles/', { ...d, tags: (d.tags_text || '').split(',').map((t) => t.trim()).filter(Boolean) }).then((r) => { setProfile(r); ok('Filter saved') })}
        fields={[{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'tags_text', label: 'Tags (comma separated)' }]} />}
    </Modal>
  )
}
