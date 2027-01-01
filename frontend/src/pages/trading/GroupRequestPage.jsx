import { useEffect, useMemo, useReducer, useState } from 'react'
import Button from '../../components/ui/Button'
import { Info, MultiSelect, Select } from '../../components/ui/Input'
import { FormModal } from '../../components/ui/Modal'
import DataTable, { SimpleTable } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { get, post } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'

const KEYS = [['commission', 'Commission'], ['buy', 'Broker Buy Markup'], ['sell', 'Broker Sell Markup']]

export default function GroupRequestPage() {
  const { platforms, currencies, countries } = useLookups()
  const { run } = useToast()
  const [tab, setTab] = useState('new')
  const [form, setForm] = useState({ name: '', platform: null, currency: 'USD', countries: [] })
  const [symbols, setSymbols] = useState([])
  const [values, setValues] = useState({})
  const [category, setCategory] = useState(null)
  const [picked, setPicked] = useState([])
  const [bulk, setBulk] = useState(null)
  const [open, setOpen] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { setSymbols([]); setPicked([]); setValues({}); if (form.platform) get('symbols/', { platform: form.platform, limit: 1000 }).then((r) => setSymbols(r.results)) }, [form.platform])
  const shown = useMemo(() => symbols.filter((s) => !category || s.category === category), [symbols, category])
  const set = (id, key, v) => setValues((old) => ({ ...old, [id]: { ...old[id], [key]: v } }))
  const apply = async (d) => setValues((old) => ({ ...old, ...Object.fromEntries((bulk === 'type' ? shown : symbols.filter((s) => picked.includes(s.id))).map((s) => [s.id, { ...old[s.id], ...d }])) }))
  const submit = async () => {
    const rows = symbols.map((s) => ({ symbol: s.id, name: s.name, ...Object.fromEntries(KEYS.map(([k]) => [k, Number(values[s.id]?.[k] || 0)])) }))
    const { name, ...details } = form
    if (await run(post('group-requests/', { name, details, symbols: rows }), 'Group requested')) { setForm({ name: '', platform: null, currency: 'USD', countries: [] }); setTab('requested'); bump() }
  }
  return (
    <>
      <h2 className="page-title">Request Group</h2>
      <Tabs tabs={[['new', 'New'], ['requested', 'Requested']]} value={tab} onChange={setTab} />
      {tab === 'new' ? <>
        <div className="card"><h4>New Group Request</h4>
          <div className="row-field"><span className="lbl">Group Name *</span><input className="field" aria-label="Group Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="row-field"><span className="lbl">Platform *</span><Select aria-label="Platform" placeholder="Select" value={form.platform} options={platforms} onChange={(platform) => setForm({ ...form, platform })} /></div>
          <div className="row-field"><span className="lbl">Currency</span><Select aria-label="Currency" value={form.currency} options={currencies.map((c) => ({ id: c.name, name: c.name }))} onChange={(currency) => setForm({ ...form, currency })} /></div>
          <div className="row-field"><span className="lbl">Countries</span><MultiSelect label="Countries" value={form.countries} options={countries} onChange={(c) => setForm({ ...form, countries: c })} /></div></div>
        <div className="card"><div className="card-head"><h4>Symbols</h4><div className="flex gap-2"><Select className="field-auto" aria-label="Type" placeholder="All Platforms/Securities" value={category} options={asOptions(['FOREX', 'CFD', 'METAL', 'STOCKS'])} onChange={setCategory} /><Button disabled={!shown.length} onClick={() => setBulk('type')}>Update All By Type</Button><Button disabled={!picked.length} onClick={() => setBulk('picked')}>Update All Selected</Button></div></div>
          <p>Please fill the Markups for this group in the table below:</p>
          <SimpleTable rows={shown} empty="Choose a platform" actions={(s) => <input type="checkbox" aria-label={`Select ${s.name}`} checked={picked.includes(s.id)} onChange={() => setPicked(picked.includes(s.id) ? picked.filter((x) => x !== s.id) : [...picked, s.id])} />}
            columns={[['id', 'id'], ['name', 'Symbols'], ...KEYS.map(([k, l]) => [k, l, (_, s) => <input type="number" step="any" min="0" className="field" aria-label={`${s.name} ${l}`} value={values[s.id]?.[k] ?? 0} onChange={(e) => set(s.id, k, e.target.value)} />])]} />
          <div className="mt-3 text-right"><Button kind="lg" disabled={!form.name || !form.platform} onClick={submit}>Submit</Button></div></div>
      </> : <>
        <div className="card"><DataTable id="group-requests" title="All Request" url="group-requests/" reload={reload} columns={[['id', 'ID'], ['created_at', 'Date Created'], ['name', 'Group Name'], ['requested_by_name', 'Requested By']]} actions={(r) => <Button onClick={() => setOpen(r)}>Open</Button>} /></div>
        {open && <div className="card"><h4>Request Data</h4><Info label="Group Name">{open.name}</Info><Info label="Platform">{platforms.find((p) => p.id === open.details.platform)?.name}</Info><Info label="Currency">{open.details.currency}</Info><Info label="Countries">{countries.filter((c) => open.details.countries?.includes(c.id)).map((c) => c.name).join(', ') || 'All'}</Info><h4 className="mt-4">Symbols</h4><SimpleTable rows={open.symbols.map((s) => ({ ...s, id: s.symbol }))} columns={[['id', 'id'], ['name', 'Symbols'], ...KEYS]} /></div>}
      </>}
      {bulk && <FormModal title="Update symbols" submit="Update" initial={{ commission: 0, buy: 0, sell: 0 }} onClose={() => setBulk(null)} onSubmit={apply} fields={KEYS.map(([name, label]) => ({ name, label, type: 'number', min: 0, required: true }))} />}
    </>
  )
}
