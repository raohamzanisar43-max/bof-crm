import { useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { EditableField } from '../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { del, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'

function TagDetail({ tag, onChange, onDeleted }) {
  const { run, ok } = useToast()
  const { can } = useAuth()
  const [row, setRow] = useState(tag)
  const [picked, setPicked] = useState([])
  const [modal, setModal] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const save = (field) => async (v) => { const r = await run(patch(`tags/${row.id}/`, { [field]: v }), 'Saved'); if (r) { setRow(r); onChange() } return r }
  const done = (r) => { ok(`${r.updated} clients updated`); bump(); onChange() }
  const write = can('New Tag', 2)
  return (
    <>
      <h3 className="page-title">Tag: {row.name}</h3>
      <div className="cards-2">
        <div className="card"><h4>Tag Details</h4>
          <EditableField label="Name" value={row.name} readOnly={!write} onSave={save('name')} /><EditableField label="Group" value={row.group_name} readOnly={!write} onSave={save('group_name')} />
          <EditableField label="Color" type="color" value={row.color} readOnly={!write} onSave={save('color')} />
          {write && <Button onClick={() => save('color')(`#${Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')}`)}>Random</Button>}
        </div>
        {write && <div className="card"><h4>Action Bar</h4><div className="flex flex-wrap gap-2"><Button kind="red" onClick={() => setModal('delete')}>Delete</Button><Button onClick={() => save('show_by_default')(!row.show_by_default)}>{row.show_by_default ? 'Hide Tag By Default' : 'Show Tag By Default'}</Button><Button kind="green" onClick={() => setModal('add')}>Add Clients</Button></div></div>}
      </div>
      <div className="card"><DataTable id="tag-clients" title="Clients" url="clients/" params={{ tags: row.id }} reload={reload} selectable={write} onSelect={setPicked}
        columns={[['id', 'ID', null, { sort: 'id' }], ['first_name', 'First Name'], ['last_name', 'Last Name'], ['manager_name', 'Sales Manager'], ['created_at', 'Date Added'], ['tag_names', 'Tags']]}
        tools={<><Button onClick={bump}>Refresh now</Button>{picked.length > 0 && <Button kind="red" onClick={() => run(post(`tags/${row.id}/clients/`, { ids: picked, add: false })).then((r) => r && done(r))}>Bulk Remove Tag ({picked.length})</Button>}</>} actions={(c) => <Link className="btn" to={`/clients/center/${c.id}`}>CLIENT</Link>} /></div>
      {modal === 'add' && <FormModal title="Add Clients" onClose={() => setModal(null)} onSubmit={(d) => post(`tags/${row.id}/clients/`, { ids: [d.client], add: true }).then(done)} fields={[{ name: 'client', label: 'Client', type: 'client', required: true }]} />}
      {modal === 'delete' && <ConfirmModal danger confirm="Delete" text={`Delete the tag ${row.name}? It disappears from ${row.clients_count ?? 0} clients.`} onClose={() => setModal(null)} onConfirm={() => del(`tags/${row.id}/`).then(onDeleted)} />}
    </>
  )
}

export default function TagsPage() {
  const { can, reload: reloadLookups } = useAuth()
  const { employees } = useLookups()
  const { ok } = useToast()
  const [tab, setTab] = useState('mine')
  const [open, setOpen] = useState(null)
  const [creating, setCreating] = useState(false)
  const [picked, setPicked] = useState([])
  const [moving, setMoving] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const tabs = [['mine', 'My Tags'], ...(can('Department Tags') ? [['department', 'Department Tags']] : []), ...(can('All Tags') ? [['all', 'All Tags'], ['logs', 'Logs']] : [])]
  const changed = () => { bump(); reloadLookups() }
  const date = ['created_at', 'Creation Date', null, { sort: 'created_at' }], count = ['clients_count', 'NB of Clients', null, { sort: 'clients_count' }]
  const owner = [['owner', 'Operator Id'], ['owner_name', 'Operator Name']]
  return (
    <>
      <Tabs tabs={tabs} value={tab} onChange={(t) => { setTab(t); setOpen(null) }} />
      <div className="card">
        {tab === 'logs' ? <DataTable id="tag-logs" title="All Logs" url="tag-logs/" columns={[['id', 'id'], ['created_at', 'Date'], ['created_by_name', 'Created By'], ['note', 'Note']]} />
          : <DataTable key={tab} id="tags" title={tab === 'mine' ? 'Tags List' : tabs.find((t) => t[0] === tab)[1]} url="tags/" params={{ scope: tab }} reload={reload} selectable={can('New Tag', 2)} onSelect={setPicked}
            tools={<>{can('New Tag', 2) && <Button kind="green" onClick={() => setCreating(true)}>Add New Tag</Button>}<Button icon="refresh" onClick={bump}>REFRESH NOW</Button>{picked.length > 0 && <Button kind="amber" onClick={() => setMoving(true)}>Reassign Tags ({picked.length})</Button>}</>}
            columns={[['id', 'ID', null, { sort: 'id' }], ['name', 'Tag', (v, r) => <span className="badge" style={{ background: r.color }}>{v}</span>, { sort: 'name' }], ...(tab === 'mine' ? [] : owner), date, count]} actions={(t) => <Button onClick={() => setOpen(t)}>OPEN</Button>} />}
      </div>
      {open && <TagDetail key={open.id} tag={open} onChange={changed} onDeleted={() => { setOpen(null); changed() }} />}
      {creating && <FormModal title="Add New Tag" submit="Add" onClose={() => setCreating(false)} onSubmit={(d) => post('tags/', d).then(() => { ok('Tag created'); changed() })} initial={{ color: '#458bc4' }} fields={[{ name: 'name', label: 'Tag Name', required: true }, { name: 'color', label: 'Color', type: 'color' }]} />}
      {moving && <FormModal title="Reassign Tags" onClose={() => setMoving(false)} onSubmit={(d) => post('tags/reassign/', { ids: picked, owner: d.owner }).then((r) => { ok(`${r.updated} tags reassigned`); changed() })} fields={[{ name: 'owner', label: 'Employee', type: 'select', options: employees, required: true }]} />}
    </>
  )
}
