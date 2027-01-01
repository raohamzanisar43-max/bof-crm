import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { EditableField, MultiSelect, Select } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable, { SimpleTable } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { statusClass } from '../../utils/formatters'
import { IssuesTable, RebatesTable } from './RebatesPage'

const KINDS = [['multi_level', 'Multi Level Rebate'], ['pl_sharing', 'IB P/L Sharing'], ['basic', 'Basic Rebates'], ['bonus', 'Bonuses']]
const TYPES = { bonus: ['Percentage of Deposits on Deposits', 'Percentage of Deposits on Closed Lots'] }
const LEVELS = asOptions(['L0 Top IB', 'L0 Direct IB', 'L-MAX Direct IB', 'Distributed'])
const LEVEL_HELP = { 'L0 Top IB': 'Level 0 is paid to the top IB of the tree.', 'L0 Direct IB': 'Level 0 is paid to the direct IB of the client.', 'L-MAX Direct IB': 'The direct IB gets the highest level.', Distributed: 'Level 0 goes to the direct IB. Levels without an IB go to the top IB.' }
const STATUS = (v) => <b className={statusClass(v)}>{v}</b>
const usePlatformOptions = () => {
  const { platforms, groups, account_types: types } = useLookups()
  const at = (id) => platforms.find((p) => p.id === id)?.name
  return { platforms, groups: groups.map((g) => ({ id: g.id, name: `${at(g.platform_id)} - ${g.name}` })), types: types.map((t) => ({ id: t.id, name: `${at(t.platform_id)} - ${t.name}` })) }
}

function ValuesTable({ rule, write }) {
  const { run } = useToast()
  const { platforms } = useLookups()
  const [symbols, setSymbols] = useState([])
  const [values, setValues] = useState({})
  const [dirty, setDirty] = useState({})
  const [group, setGroup] = useState(null)
  const [picked, setPicked] = useState([])
  const [bulk, setBulk] = useState(null)
  useEffect(() => { get('symbols/', { limit: 2000 }).then((r) => setSymbols(r.results)); get(`rebate-rules/${rule.id}/values/`).then((rows) => setValues(Object.fromEntries(rows.map((r) => [`${r.symbol}-${r.level}`, r.value])))) }, [rule.id])
  const levels = Array.from({ length: rule.levels }, (_, i) => i)
  const allowed = symbols.filter((s) => !rule.platforms.length || rule.platforms.includes(s.platform))
  const shown = allowed.filter((s) => !group || s.category === group)
  const change = (rows) => { setValues((v) => ({ ...v, ...rows })); setDirty((d) => ({ ...d, ...rows })) }
  const save = async () => { if (await run(post(`rebate-rules/${rule.id}/values/`, { rows: Object.entries(dirty).map(([k, value]) => { const [symbol, level] = k.split('-').map(Number); return { symbol, level, value: value === '' ? 0 : value } }) }), 'Values saved')) setDirty({}) }
  const apply = async (d) => change(Object.fromEntries((bulk === 'picked' ? allowed.filter((s) => picked.includes(s.id)) : shown).flatMap((s) => levels.map((l) => [`${s.id}-${l}`, d[`l${l}`]]))))
  return (
    <div className="card">
      <div className="card-head"><h4>Symbols</h4><div className="flex flex-wrap gap-2"><Select className="field-auto" aria-label="Security" placeholder="All Servers/Securities" value={group} options={asOptions(['FOREX', 'CFD', 'METAL', 'STOCKS'])} onChange={setGroup} />
        {write && <><Button disabled={!picked.length} onClick={() => setBulk('picked')}>Update All Selected</Button><Button onClick={() => setBulk('shown')}>{group ? 'Update All By Group' : 'Update All Symbols'}</Button><Button kind="green" disabled={!Object.keys(dirty).length} onClick={save}>Save ({Object.keys(dirty).length})</Button></>}</div></div>
      <div style={{ maxHeight: 420, overflowY: 'auto' }}><SimpleTable rows={shown} actions={write && ((s) => <input type="checkbox" aria-label={`Select ${s.name}`} checked={picked.includes(s.id)} onChange={() => setPicked(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id])} />)}
        columns={[['platform', 'Server/Security', (v, s) => `${platforms.find((p) => p.id === v)?.name} / ${s.category}`], ['name', 'Symbol'], ['total', 'Total', (_, s) => levels.reduce((t, l) => t + Number(values[`${s.id}-${l}`] || 0), 0)], ...levels.map((l) => [`l${l}`, `Level ${l}`, (_, s) => <input type="number" min="0" step="any" className="field" style={{ width: 90 }} disabled={!write} aria-label={`${s.name} level ${l}`} value={values[`${s.id}-${l}`] ?? 0} onChange={(e) => change({ [`${s.id}-${l}`]: e.target.value })} />])]} /></div>
      {bulk && <FormModal title="Update symbols" submit="Apply" onClose={() => setBulk(null)} onSubmit={apply} fields={levels.map((l) => ({ name: `l${l}`, label: `Level ${l}`, type: 'number', min: 0, required: true }))} />}
    </div>
  )
}

function RulePanel({ rule: start, kind, write, onChange, onDeleted }) {
  const { currencies } = useLookups()
  const options = usePlatformOptions()
  const { run, ok } = useToast()
  const [rule, setRule] = useState(start)
  const [ibs, setIbs] = useState([])
  const [modal, setModal] = useState(null)
  useEffect(() => { get('ibs/options/').then(setIbs).catch(() => {}) }, [])
  const save = (field) => async (v) => { const r = await run(patch(`rebate-rules/${rule.id}/`, { [field]: v }), 'Saved'); if (r) { setRule(r); onChange() } return r }
  const F = (name, label, type, opts) => <EditableField label={label} type={type} options={opts} value={rule[name]} readOnly={!write} onSave={save(name)} />
  const bonus = kind === 'bonus'
  return (
    <>
      <h3 className="page-title">Rule: {rule.name}</h3>
      <div className="cards-2">
        <div className="card"><h4>Rule Config</h4>{F('name', 'Name')}{F('type', 'Type', 'select', asOptions(TYPES[kind] ?? ['Point/Lot', 'Currency/Lot']))}{bonus ? F('bonus_percent', 'Bonus %', 'number') : <>{F('levels', 'Levels', 'number')}{F('auto_referral', 'Auto Referral', 'bool')}{F('levels_type', 'Rebate System', 'select', LEVELS)}<p className="p-2"><b>Rebate Systems Description:</b> {LEVEL_HELP[rule.levels_type]}</p></>}{F('currency', 'Currency', 'select', currencies.map((c) => ({ id: c.name, name: c.name })))}</div>
        <div>{write && <div className="card"><h4>Action Bar</h4><div className="flex gap-2"><Button kind="red" onClick={() => setModal('delete')}>Delete</Button><Button onClick={() => setModal('copy')}>Duplicate</Button><Button kind={rule.active ? 'amber' : 'green'} onClick={() => save('active')(!rule.active)}>{rule.active ? 'Disable' : 'Enable'}</Button></div></div>}
          <div className="card"><h4>Rule Filters</h4>{F('platforms', 'Platforms', 'multi', options.platforms)}{F('direct_ibs', 'Direct IBs', 'multi', ibs)}{F('groups', 'Groups', 'multi', options.groups)}{F('account_types', 'Account Types', 'multi', options.types)}</div></div>
      </div>
      {!bonus && <ValuesTable key={`${rule.id}-${rule.levels}-${rule.platforms.join()}`} rule={rule} write={write} />}
      {modal === 'delete' && <ConfirmModal danger confirm="Delete" text={`Delete the rule ${rule.name}?`} onClose={() => setModal(null)} onConfirm={() => del(`rebate-rules/${rule.id}/`).then(onDeleted)} />}
      {modal === 'copy' && <FormModal title="Duplicate rule" initial={{ name: `${rule.name} (copy)` }} onClose={() => setModal(null)} onSubmit={(d) => post(`rebate-rules/${rule.id}/duplicate/`, d).then(() => { ok('Rule duplicated'); onChange() })} fields={[{ name: 'name', label: 'Name', required: true }]} />}
    </>
  )
}

function CampaignPanel({ campaign: start, write, onChange, onDeleted }) {
  const { currencies } = useLookups()
  const options = usePlatformOptions()
  const { run, ok } = useToast()
  const [c, setC] = useState(start)
  const [rule, setRule] = useState(null)
  const [linked, setLinked] = useState([])
  const [ibs, setIbs] = useState([])
  const [modal, setModal] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { get(`campaigns/${start.id}/ibs/`).then(setLinked); get('ibs/options/').then(setIbs).catch(() => {}) }, [start.id])
  const save = (field) => async (v) => { const r = await run(patch(`campaigns/${c.id}/`, { [field]: v }), 'Saved'); if (r) { setC(r); onChange() } return r }
  const F = (name, label, type, opts) => <EditableField label={label} type={type} options={opts} value={c[name]} readOnly={!write} onSave={save(name)} />
  const close = () => setModal(null)
  return (
    <>
      <h3 className="page-title">Campaign: {c.name}</h3>
      <div className="cards-2">
        <div className="card"><h4>Campaign Details</h4>{F('name', 'Name')}{F('is_default', 'Is Default', 'bool')}</div>
        <div>{write && <div className="card"><h4>Action Bar</h4><div className="flex gap-2"><Button kind="red" onClick={() => setModal('delete')}>Delete</Button><Button onClick={() => setModal('copy')}>Duplicate</Button><Button kind={c.active ? 'amber' : 'green'} onClick={() => save('active')(!c.active)}>{c.active ? 'Disable' : 'Enable'}</Button></div></div>}
          <div className="card"><h4>Campaign Filters</h4>{F('platforms', 'Platforms', 'multi', options.platforms)}{F('groups', 'Groups', 'multi', options.groups)}{F('account_types', 'Account Types', 'multi', options.types)}</div></div>
      </div>
      <div className="card"><DataTable sizes={[10, 25, 50, 100]} id="campaign-rules" title="Rules" url="rebate-rules/" params={{ campaign: c.id }} reload={reload} columns={[['id', 'ID'], ['name', 'Name'], ['type', 'Type'], ['auto_referral', 'Auto Referral'], ['status', 'Status', STATUS], ['currency', 'Currency'], ['levels', 'Levels'], ['platform_names', 'Platforms'], ['ib_names', 'Direct IB IDs'], ['levels_type', 'Rebate System']]} tools={write && <Button kind="green" onClick={() => setModal('rule')}>Create new rule</Button>} actions={(r) => <Button onClick={() => setRule(r)}>Open</Button>} /></div>
      {rule && <RulePanel key={rule.id} rule={rule} kind={c.kind} write={write} onChange={bump} onDeleted={() => { setRule(null); bump() }} />}
      <div className="card"><div className="card-head"><h4>Linked</h4>{write && <Button onClick={() => setModal('link')}>Link IB</Button>}</div><SimpleTable rows={linked} columns={[['id', 'ID'], ['name', 'Full Name'], ['email', 'Email'], ['country_name', 'Country'], ['city_name', 'City']]} actions={(x) => <Link className="btn" to={`/clients/center/${x.id}?tab=ib`}>CLIENT</Link>} /></div>
      <div className="card"><RebatesTable params={{ campaign: c.id }} title="Rebates Collected" /></div>
      <div className="card"><IssuesTable params={{ campaign: c.id }} title="Issues" /></div>
      {modal === 'rule' && <FormModal title="Create new rule" initial={{ campaign: c.id, levels: 1, currency: 'USD', type: (TYPES[c.kind] ?? ['Currency/Lot'])[0] }} onClose={close} onSubmit={(d) => post('rebate-rules/', d).then((r) => { ok('Rule created'); setRule(r); bump() })} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'levels', label: 'Levels', type: 'number', min: 1, required: true }, { name: 'type', label: 'Type', type: 'select', required: true, options: asOptions(TYPES[c.kind] ?? ['Point/Lot', 'Currency/Lot']) }, { name: 'currency', label: 'Currency', type: 'select', required: true, options: currencies.map((x) => ({ id: x.name, name: x.name })) }]} />}
      {modal === 'link' && <FormModal title="Link IB" onClose={close} onSubmit={(d) => post(`campaigns/${c.id}/ibs/`, d).then((r) => { setLinked(r); onChange() })} fields={[{ name: 'client', label: 'IB', type: 'select', options: ibs, required: true }]} />}
      {modal === 'copy' && <FormModal title="Duplicate campaign" initial={{ name: `${c.name} (copy)` }} onClose={close} onSubmit={(d) => post(`campaigns/${c.id}/duplicate/`, d).then(() => { ok('Campaign duplicated'); onChange() })} fields={[{ name: 'name', label: 'Name', required: true }]} />}
      {modal === 'delete' && <ConfirmModal danger confirm="Delete" text={`Delete the campaign ${c.name}?`} onClose={close} onConfirm={() => del(`campaigns/${c.id}/`).then(onDeleted)} />}
    </>
  )
}

export default function CampaignsPage() {
  const { can } = useAuth()
  const { platforms } = useLookups()
  const { ok } = useToast()
  const [kind, setKind] = useState('multi_level')
  const [filter, setFilter] = useState([])
  const [open, setOpen] = useState(null)
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const write = can('Campaigns', 2)
  return (
    <>
      <h2 className="page-title">Campaigns</h2>
      <Tabs tabs={KINDS.slice(0, 1)} value={kind} onChange={(k) => { setKind(k); setOpen(null) }} />
      <div className="card"><DataTable key={kind} id="campaigns" title={kind === 'multi_level' ? 'All Campaigns' : 'Custom Campaigns'} url="campaigns/" params={{ kind, platforms: filter[0] }} reload={reload} filters={<div style={{ width: 220 }}><MultiSelect label="Platform" placeholder="All Servers" value={filter} options={platforms} onChange={(v) => setFilter(v.slice(-1))} /></div>}
        columns={[['id', 'ID', null, { sort: 'id' }], ['name', 'Name', null, { sort: 'name' }], ['rules_count', 'Rules', null, { sort: 'rules_count' }], ['ibs_count', 'Connected IB(s)', null, { sort: 'ibs_count' }], ['is_default', 'Is Default'], ['currencies', 'Currencies'], ['status', 'Status', STATUS], ['platform_names', 'Platforms']]}
        tools={write && <Button kind="green" onClick={() => setAdding(true)}>New Campaign</Button>} actions={(c) => <Button onClick={() => setOpen(c)}>Open</Button>} /></div>
      {open && <CampaignPanel key={open.id} campaign={open} write={write} onChange={bump} onDeleted={() => { setOpen(null); bump() }} />}
      {adding && <FormModal title="New Campaign" initial={{ kind }} onClose={() => setAdding(false)} onSubmit={(d) => post('campaigns/', d).then((r) => { ok('Campaign created'); setOpen(r); bump() })} fields={[{ name: 'name', label: 'Campaign name', required: true }]} />}
    </>
  )
}
