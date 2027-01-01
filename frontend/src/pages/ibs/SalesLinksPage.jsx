import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { EditableField } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable, { SimpleTable } from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { CopyLink, LINK_OPTIONS } from './LinksPage'

function LinkDetail({ link: start, onChange, onDeleted }) {
  const { kyc_rules: kyc, countries } = useLookups()
  const { run } = useToast()
  const [link, setLink] = useState(start)
  const [clients, setClients] = useState([])
  const [cities, setCities] = useState([])
  const [removing, setRemoving] = useState(false)
  useEffect(() => { get(`sales-links/${start.id}/clients/`, { scope: 'all' }).then(setClients).catch(() => {}) }, [start.id])
  const chosen = JSON.stringify(link.limits.countries ?? [])
  useEffect(() => { Promise.all(JSON.parse(chosen).map((c) => get('cities/', { country: c, limit: 500 }))).then((r) => setCities(r.flatMap((x) => x.results.map((y) => ({ id: y.id, name: `${y.country_name} - ${y.name}` }))))) }, [chosen])
  const save = (field) => async (v) => { const r = await run(patch(`sales-links/${link.id}/`, { [field]: v }), 'Saved'); if (r) { setLink(r); onChange() } return r }
  return (
    <>
      <h3 className="page-title">Link: {link.name}</h3>
      <div className="cards-2">
        <div className="card"><h4>Link Details</h4><EditableField label="Name" value={link.name} onSave={save('name')} /><EditableField label="Link" type="select" options={LINK_OPTIONS} value={link.option} onSave={save('option')} /><EditableField label="KYC Rule" type="select" options={kyc} value={link.kyc_rule} onSave={save('kyc_rule')} /></div>
        <div className="card"><h4>Action Bar</h4><div className="flex gap-2"><Button kind={link.active ? 'amber' : 'green'} onClick={() => save('active')(!link.active)}>{link.active ? 'Disable' : 'Enable'}</Button><Button kind="red" onClick={() => setRemoving(true)}>Delete</Button></div>
          <h4 className="mt-4">Limitations</h4><EditableField label="Countries" type="multi" options={countries} value={link.limits.countries ?? []} onSave={(v) => save('limits')({ ...link.limits, countries: v })} /><EditableField label="Cities" type="multi" options={cities} value={link.limits.cities ?? []} onSave={(v) => save('limits')({ ...link.limits, cities: v })} /></div>
      </div>
      <div className="card"><h4>Clients</h4><SimpleTable rows={clients} columns={[['id', 'ID'], ['first_name', 'First Name'], ['last_name', 'Last Name'], ['created_at', 'Registration Date']]} actions={(c) => <Link className="btn" to={`/clients/center/${c.id}`}>CLIENT</Link>} /></div>
      {removing && <ConfirmModal danger confirm="Delete" text={`Delete the link ${link.name}?`} onClose={() => setRemoving(false)} onConfirm={() => del(`sales-links/${link.id}/`).then(onDeleted)} />}
    </>
  )
}

export default function SalesLinksPage() {
  const { can, user } = useAuth()
  const { kyc_rules: kyc, employees } = useLookups()
  const { ok } = useToast()
  const [tab, setTab] = useState('mine')
  const [open, setOpen] = useState(null)
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const tabs = [['mine', 'My Links'], ...(can('Department Link') ? [['department', 'Department Links']] : []), ...(can('All Link') ? [['all', 'All Links']] : [])]
  return (
    <>
      <Tabs tabs={tabs} value={tab} onChange={(t) => { setTab(t); setOpen(null) }} />
      <div className="card"><DataTable key={tab} id="sales-links" title={tab === 'mine' ? 'Sales Links' : tabs.find((t) => t[0] === tab)[1]} url="sales-links/" params={{ scope: tab }} reload={reload} tools={<Button onClick={() => setAdding(true)}>ADD NEW LINK</Button>} columns={[['id', 'ID', null, { sort: 'id' }], ['owner', 'Sales ID'], ['owner_name', 'Sales Name'], ['name', 'Link Name', null, { sort: 'name' }], ['link', 'Link', (v) => <CopyLink value={v} />], ['created_at', 'Creation Date', null, { sort: 'created_at' }], ['active', 'Is Active'], ['clicks', 'Clicks', null, { sort: 'clicks' }], ['registrations', 'Registrations'], ['kyc_rule_name', 'KYC Rule']]} actions={(l) => <Button onClick={() => setOpen(l)}>OPEN</Button>} /></div>
      {open && <LinkDetail key={open.id} link={open} onChange={bump} onDeleted={() => { setOpen(null); bump() }} />}
      {adding && <FormModal title="Create new link" submit="Create" initial={{ option: 'Registration', owner: user.id }} onClose={() => setAdding(false)} onSubmit={(d) => post('sales-links/', d).then(() => { ok('Link created'); bump() })} fields={[{ name: 'name', label: 'Link Name', required: true }, { name: 'option', label: 'Link Option', type: 'select', options: LINK_OPTIONS, required: true }, ...(can('Assign to Employee') ? [{ name: 'owner', label: 'Assign To', type: 'select', options: employees, required: true }] : []), { name: 'kyc_rule', label: 'KYC Rule', type: 'select', options: kyc }]} />}
    </>
  )
}
