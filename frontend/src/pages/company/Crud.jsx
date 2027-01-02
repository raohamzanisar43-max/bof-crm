import { useReducer, useState } from 'react'
import Button from '../../components/ui/Button'
import { ConfirmModal, FormModal } from '../../components/ui/Modal'
import ReorderModal from '../../components/ui/ReorderModal'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { del, patch, post } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'

/** Table + add / edit / enable / duplicate / delete dialogs for the small lists of the Configuration page. */
export default function Crud({ id, title, url, params, columns, fields, initial, addLabel, toggle, duplicate, reorder, removable = true, feature = 'Config', extra, onChange }) {
  const { can } = useAuth()
  const { run, ok } = useToast()
  const [modal, setModal] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const write = can(feature, 2)
  const done = () => { bump(); onChange?.() }
  const pick = (row) => Object.fromEntries(fields.map((f) => [f.name, row[f.name]]))
  return (
    <div className="card">
      <DataTable id={id} title={title} url={url} params={params} reload={reload} columns={columns} tools={write && <>{extra?.(done)}{addLabel && <Button kind="green" onClick={() => setModal({ add: true })}>{addLabel}</Button>}{reorder && <Button onClick={() => setModal({ order: true })}>ReOrder</Button>}</>}
        actions={write && ((r) => <><Button kind="light" icon="edit" title="Edit" onClick={() => setModal({ edit: r })} />{toggle && <Button kind={r.enabled ? 'amber' : 'green'} onClick={() => run(patch(`${url}${r.id}/`, { enabled: !r.enabled }), 'Saved').then(done)}>{r.enabled ? 'Disable' : 'Enable'}</Button>}{duplicate && <Button onClick={() => run(post(`${url}${r.id}/duplicate/`), 'Duplicated').then(done)}>Duplicate</Button>}{removable && <Button kind="light" className="bad" icon="trash" title="Delete" onClick={() => setModal({ remove: r })} />}</>)} />
      {(modal?.add || modal?.edit) && <FormModal title={modal.edit ? `Edit: ${modal.edit.name ?? modal.edit.ip ?? modal.edit.chat_name ?? ''}` : addLabel} initial={modal.edit ? pick(modal.edit) : { ...params, ...initial }} fields={fields} onClose={() => setModal(null)} onSubmit={(d) => (modal.edit ? patch(`${url}${modal.edit.id}/`, d) : post(url, d)).then(() => { ok('Saved'); done() })} />}
      {modal?.remove && <ConfirmModal danger confirm="Delete" text={`Delete ${modal.remove.name ?? modal.remove.ip ?? 'this row'}?`} onClose={() => setModal(null)} onConfirm={() => del(`${url}${modal.remove.id}/`).then(done)} />}
      {modal?.order && <ReorderModal title="Reorder" url={url} params={params} onDone={done} onClose={() => setModal(null)} />}
    </div>
  )
}
