import { useReducer, useState } from 'react'
import Button from '../../../components/ui/Button'
import { ConfirmModal, FormModal } from '../../../components/ui/Modal'
import DataTable from '../../../components/ui/Table'
import { useToast } from '../../../components/ui/Toast'
import { del, patch, post } from '../../../utils/api'
import { useAuth } from '../../../utils/AuthContext'
import { REMINDER_COLUMNS } from '../RemindersPage'
import { CompleteModal, ReminderModal } from '../reminderForms'

export default function CommentsTab({ client }) {
  const { can } = useAuth()
  const { ok } = useToast()
  const [modal, setModal] = useState(null)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const close = () => setModal(null)
  const done = (text) => () => { ok(text); bump() }
  const text = [{ name: 'text', label: 'Comment', type: 'textarea', required: true }]
  const columns = REMINDER_COLUMNS.filter((c) => !['client', 'client_name', 'email', 'phone', 'client_type', 'tags'].includes(c[0]))
  return (
    <>
      <div className="card"><DataTable id="client-comments" title="All Comments" url="comments/" params={{ client: client.id }} reload={reload} columns={[['id', 'ID'], ['created_at', 'Creation Date'], ['created_by_name', 'Created by'], ['text', 'Comment', (v) => <span className="whitespace-pre-wrap">{v}</span>]]}
        tools={can('Comments New') && <Button kind="green" onClick={() => setModal({ kind: 'comment' })}>New Comment</Button>}
        actions={(r) => <>{can('CC: Comments Edit') && <Button kind="light" icon="edit" title="Edit comment" onClick={() => setModal({ kind: 'editComment', r })} />}{can('CC: Comments Delete') && <Button kind="light" className="bad" icon="trash" title="Delete comment" onClick={() => setModal({ kind: 'deleteComment', r })} />}</>} /></div>
      <div className="card"><DataTable id="client-pending-reminders" title="Pending Reminders" url="reminders/" params={{ client: client.id, status: 'Pending' }} reload={reload} columns={columns}
        tools={can('CC: Reminders New') && <Button kind="green" onClick={() => setModal({ kind: 'reminder' })}>New Reminder</Button>}
        actions={(r) => <>{can('CC: Reminders Edit') && <><Button kind="light" icon="edit" title="Edit reminder" onClick={() => setModal({ kind: 'editReminder', r })} /><Button kind="light" className="ok" icon="tick" title="Complete reminder" onClick={() => setModal({ kind: 'complete', r })} /></>}{can('CC: Reminders Delete') && <Button kind="light" className="bad" icon="trash" title="Delete reminder" onClick={() => setModal({ kind: 'deleteReminder', r })} />}</>} /></div>
      <div className="card"><DataTable id="client-closed-reminders" title="Closed Reminders" url="reminders/" params={{ client: client.id, status: 'Completed' }} reload={reload} columns={columns} /></div>
      {modal?.kind === 'comment' && <FormModal title="New Comment" fields={text} onClose={close} onSubmit={(d) => post('comments/', { ...d, client: client.id }).then(done('Comment added'))} />}
      {modal?.kind === 'editComment' && <FormModal title="Edit Comment" fields={text} initial={{ text: modal.r.text }} onClose={close} onSubmit={(d) => patch(`comments/${modal.r.id}/`, d).then(done('Saved'))} />}
      {modal?.kind === 'deleteComment' && <ConfirmModal danger confirm="Delete" text="Delete this comment?" onClose={close} onConfirm={() => del(`comments/${modal.r.id}/`).then(bump)} />}
      {modal?.kind === 'reminder' && <ReminderModal client={{ id: client.id, name: client.name }} onDone={bump} onClose={close} />}
      {modal?.kind === 'editReminder' && <ReminderModal reminder={modal.r} onDone={bump} onClose={close} />}
      {modal?.kind === 'complete' && <CompleteModal reminder={modal.r} onDone={bump} onClose={close} />}
      {modal?.kind === 'deleteReminder' && <ConfirmModal danger confirm="Delete" text={`Delete reminder #${modal.r.id}?`} onClose={close} onConfirm={() => del(`reminders/${modal.r.id}/`).then(bump)} />}
    </>
  )
}
