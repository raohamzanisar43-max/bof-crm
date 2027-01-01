import { useEffect, useReducer, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal, { FormModal } from '../../components/ui/Modal'
import DataTable, { SimpleTable } from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { download, get, post, readError } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { validate } from '../../utils/validators'

const phone = (code, number) => (number ? `${code ?? ''} ${number}`.trim() : '')

export default function FormPage() {
  const lists = useLookups()
  const { can, reload: reloadLookups } = useAuth()
  const { ok, run } = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ tags: [], user_type: 'Client', status: 'New' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [cities, setCities] = useState([])
  const [ibs, setIbs] = useState([])
  const [newTag, setNewTag] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState(null)
  const [list, setList] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)

  useEffect(() => { if (can('IB Details Card')) get('ibs/options/').then(setIbs).catch(() => {}) }, [can])
  useEffect(() => { if (form.country) get('cities/', { country: form.country, limit: 500 }).then((r) => setCities(r.results)); else setCities([]) }, [form.country])

  const codes = lists.countries.filter((c) => c.phone_code).map((c) => ({ id: c.phone_code, name: `${c.phone_code} ${c.name}` }))
  const fields = [
    { name: 'user_type', label: 'User Type', type: 'select', options: [{ id: 'Client', name: 'Client' }] },
    { name: 'open_platform', label: 'Platform', type: 'select', options: lists.platforms, placeholder: 'None' },
    { name: 'manager', label: 'Sales Manager', type: 'select', options: lists.employees }, { name: 'status', label: 'Status', type: 'select', options: [{ id: 'New', name: 'New' }] }, { name: 'first_name', label: 'First Name', required: true }, { name: 'middle_name', label: 'Middle Name' },
    { name: 'last_name', label: 'Last Name', required: true },
    { name: 'country', label: 'Country', type: 'select', options: lists.countries }, { name: 'city', label: 'City', type: 'select', options: cities }, { name: 'source', label: 'Source' },
    { name: 'email', label: 'Email', type: 'email', required: true }, { name: 'phone_code', label: 'Phone Code', type: 'select', options: codes }, { name: 'phone', label: 'Phone Number', type: 'number', required: true },
    { name: 'second_code', label: 'Second Phone Code', type: 'select', options: codes }, { name: 'second_phone', label: 'Second Phone Number', type: 'number' },
    { name: 'ib_parent', label: 'Is Referred By IB', type: 'select', options: ibs, placeholder: 'NO' },
  ]
  async function submit(e) {
    e.preventDefault()
    const found = validate(fields, form)
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const { phone_code: code, second_code: second, ...rest } = form
      const data = Object.fromEntries(Object.entries(rest).filter(([k]) => k !== 'user_type' && k !== 'status'))
      const client = await post('clients/', { ...data, phone: phone(code, form.phone), second_phone: phone(second, form.second_phone) })
      ok('Client created')
      navigate(`/clients/center/${client.id}`)
    } catch (error) { const r = readError(error); setErrors({ ...r.fields, _: r.message }) } finally { setBusy(false) }
  }
  const addTag = async () => { const t = await run(post('tags/', { name: newTag.trim() }), 'Tag added'); if (t) { setNewTag(''); await reloadLookups(); setForm((f) => ({ ...f, tags: [...f.tags, t.id] })) } }

  return (
    <>
      <h2 className="page-title">New Clients</h2>
      <div className="cards-2">
        <form className="card" onSubmit={submit} noValidate>
          <h4>Create New</h4>
          {fields.map((f) => <div className="row-field" key={f.name}><span className="lbl">{f.label}{f.required && <span className="bad"> *</span>}</span><div><Input type={f.type} label={f.label} options={f.options} placeholder={f.placeholder} value={form[f.name]} onChange={(v) => setForm({ ...form, [f.name]: v })} />{errors[f.name] && <p className="error">{errors[f.name]}</p>}</div></div>)}
          {can('New Tag', 2) && <div className="row-field"><span className="lbl">New Tag</span><div className="flex gap-2"><input className="field" aria-label="New tag" value={newTag} onChange={(e) => setNewTag(e.target.value)} /><Button disabled={!newTag.trim()} onClick={addTag}>Add</Button></div></div>}
          <div className="row-field"><span className="lbl">Tags</span><Input type="multi" label="Tags" placeholder="Select" options={lists.tags} value={form.tags} onChange={(tags) => setForm({ ...form, tags })} /></div>
          {errors._ && <p className="error whitespace-pre-line" role="alert">{errors._}</p>}
          <div className="mt-3 text-right"><button type="submit" className="btn btn-lg" disabled={busy}>{busy ? 'Loading...' : 'Submit'}</button></div>
        </form>
        {can('New Client Page - Bulk Import') && <div className="card">
          <DataTable id="lead-lists" title="Import Lists" url="lead-lists/" reload={reload} sizes={[10, 25, 50, 100]} columns={[['id', 'ID'], ['created_at', 'Creation Date'], ['created_by_name', 'Created By'], ['name', 'List Name'], ['clients_count', 'Clients']]}
            tools={<><Button kind="green" onClick={() => run(download('clients/template/', 'clients_template.xlsx'))}>Download Excel Template</Button><Button onClick={() => setImporting(true)}>Import Excel</Button></>}
            actions={(l) => <Button onClick={() => get(`lead-lists/${l.id}/clients/`).then((rows) => setList({ name: l.name, rows }))}>OPEN</Button>} />
          <h4 className="mt-4">{list ? `Clients: ${list.name}` : 'Clients'}</h4>
          <SimpleTable rows={list?.rows ?? []} columns={[['id', 'ID'], ['name', 'Client Name'], ['email', 'Email'], ['phone', 'Phone']]} actions={(c) => <Button onClick={() => navigate(`/clients/center/${c.id}`)}>CLIENT</Button>} />
        </div>}
      </div>
      {importing && <FormModal multipart title="Import Excel" submit="Upload Clients" onClose={() => setImporting(false)} onSubmit={(d) => post('clients/import_excel/', d).then((r) => { setResult(r); bump() })}
        fields={[{ name: 'name', label: 'List Name', required: true }, { name: 'file', label: 'Excel file (.xlsx)', type: 'file', accept: '.xlsx', required: true }, { name: 'manager', label: 'Managed By', type: 'select', options: lists.employees }]} />}
      {result && <Modal title="Import result" wide onClose={() => setResult(null)}><p className="ok">{result.created} clients created.</p>{result.rejected.length > 0 && <><h4 className="bad">Unrecognized data</h4><SimpleTable rows={result.rejected} columns={[['row', 'Row'], ['email', 'Email'], ['reason', 'Reason']]} /></>}</Modal>}
    </>
  )
}
