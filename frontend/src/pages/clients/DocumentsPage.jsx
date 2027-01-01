import { useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { Select } from '../../components/ui/Input'
import { FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { post } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { statusClass } from '../../utils/formatters'

const TABS = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected/Canceled'], ['expired', 'Expired'], ['expiring', 'Expiring Soon']]
export const DOCUMENT_COLUMNS = [
  ['task', 'Task ID'], ['client', 'Client ID', null, { sort: 'client' }], ['status', 'Document Status', (v) => <span className={statusClass(v)}>{v}</span>, { sort: 'status' }], ['task_status', 'Task Status'], ['client_name', 'Client Name'],
  ['company', 'Company'], ['expiry_date', 'Expiry Date', null, { sort: 'expiry_date' }], ['diff_days', 'Diff Days', (_, d) => (d.expiry_date ? Math.ceil((new Date(d.expiry_date) - Date.now()) / 86400000) : '')], ['type_name', 'Type'], ['title', 'Title'], ['created_at', 'Created Date', null, { sort: 'created_at' }],
]

export function NewDocumentModal({ client, onDone, onClose }) {
  const { document_types: types, countries } = useLookups()
  const { ok } = useToast()
  const documents = types.filter((t) => t.form_type === 'document')
  const needs = (v, name) => !!documents.find((t) => t.id === v.type)?.required_fields?.includes(name)
  return (
    <FormModal multipart title="Add New Document" initial={{ client }} onClose={onClose} onSubmit={(d) => post('documents/', d).then(() => { ok('Document uploaded'); onDone() })} fields={[
      { name: 'client', label: 'Client', type: 'client', required: true }, { name: 'type', label: 'Type', type: 'select', options: documents, required: true, placeholder: 'Select Type' }, { name: 'title', label: 'Document Title' },
      { name: 'document_number', label: 'Document Number' }, { name: 'expiry_date', label: 'Expiry Date', type: 'date' }, { name: 'country_of_issue', label: 'Country of Issue', type: 'select', options: countries },
      (v) => ({ name: 'country', label: 'Country', type: 'select', options: countries, required: needs(v, 'country') }), (v) => ({ name: 'address', label: 'Address', required: needs(v, 'address') }),
      { name: 'file', label: 'File (JPEG, PNG or PDF, max 10 MB)', type: 'file', accept: '.jpg,.jpeg,.png,.pdf', required: true }, { name: 'back_file', label: 'Back side', type: 'file', accept: '.jpg,.jpeg,.png,.pdf' },
    ]} />
  )
}

export default function DocumentsPage() {
  const { document_types: types } = useLookups()
  const [tab, setTab] = useState('all')
  const [type, setType] = useState(null)
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const title = TABS.find((t) => t[0] === tab)[1]
  return (
    <>
      <h2 className="page-title">Documents List <Button kind="green" onClick={() => setAdding(true)}>NEW DOCUMENT</Button></h2>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      <div className="card">
        <DataTable key={tab} id="documents" title={`${title} Documents`} url="documents/" config exportable reload={reload} columns={DOCUMENT_COLUMNS}
          params={{ tab, type: type ?? undefined }}
          filters={<><Select className="field-auto" aria-label="Type" placeholder="All Types" value={type} options={types.filter((t) => t.form_type === 'document')} onChange={setType} /></>}
          actions={(d) => <>{d.task && <Link className="btn" to={`/tasks/center/${d.task}`}>TASK</Link>}<Link className="btn" to={`/clients/center/${d.client}?tab=documents`}>CLIENT</Link></>} />
      </div>
      {adding && <NewDocumentModal onDone={bump} onClose={() => setAdding(false)} />}
    </>
  )
}
