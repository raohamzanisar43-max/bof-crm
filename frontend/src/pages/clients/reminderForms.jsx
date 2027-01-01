import { useState } from 'react'
import { FormModal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/Toast'
import { patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'

const zones = (list) => list.map((z) => ({ id: z, name: z }))
const split = (r) => ({ date: r.reminder_date, time: r.reminder_time })

/** Create or edit. `client` presets the client, `reminder` switches to edit. */
export function ReminderModal({ client, reminder, onDone, onClose }) {
  const { employees, time_zones: tz, lookups } = useLookups()
  const { user } = useAuth()
  const { ok } = useToast()
  const initial = reminder ? { ...reminder, client: { id: reminder.client, name: reminder.client_name }, ...split(reminder) } : { client, remind_to: user.id, time_zone: 'UTC' }
  const save = ({ date, time, ...d }) => {
    const body = { client: d.client?.id ?? d.client, remind_to: d.remind_to, remind_at: `${date}T${time}`, time_zone: d.time_zone, topic: d.topic ?? '', note: d.note ?? '', ...(reminder && { outcome_status: d.outcome_status ?? null }) }
    return (reminder ? patch(`reminders/${reminder.id}/`, body) : post('reminders/', body)).then(() => { ok('Reminder saved'); onDone() })
  }
  return (
    <FormModal title={reminder ? `Reminder #${reminder.id}` : 'Create new Reminder'} initial={initial} onSubmit={save} onClose={onClose} fields={[
      { name: 'client', label: 'Client', type: 'client', required: true }, { name: 'remind_to', label: 'Remind To', type: 'select', options: employees, required: true },
      { name: 'date', label: 'Reminder Date', type: 'date', required: true }, { name: 'time', label: 'Reminder Time (UTC)', type: 'time', required: true },
      { name: 'time_zone', label: 'Timezone of the client', type: 'select', options: [{ id: 'UTC', name: 'UTC' }, ...zones(tz)] }, { name: 'topic', label: 'Topic' },
      ...(reminder ? [{ name: 'outcome_status', label: 'Outcome Status', type: 'select', options: lookups.filter((l) => l.kind === 'outcome_status') }] : []), { name: 'note', label: 'Note', type: 'textarea' },
    ]} />
  )
}

export function CompleteModal({ reminder, onDone, onClose }) {
  const { lookups, time_zones: tz } = useLookups()
  const { ok } = useToast()
  const [next, setNext] = useState(false)
  const kind = (k) => lookups.filter((l) => l.kind === k)
  return (
    <FormModal title={`Reminder ID #${reminder.id}`} submit="Mark as Completed" onClose={onClose}
      onSubmit={({ date, time, ...d }) => post(`reminders/${reminder.id}/complete/`, { ...d, ...(next && { next_remind_at: `${date}T${time}` }) }).then(() => { ok('Reminder completed'); onDone() })}
      fields={[
        { name: 'comment', label: 'Leave Comment', type: 'textarea' }, { name: 'outcome_type', label: 'Outcome', type: 'select', options: kind('outcome_type') },
        { name: 'outcome_status', label: 'Outcome Status', type: 'select', options: kind('outcome_status'), required: true }, { name: 'outcome', label: 'Outcome note', type: 'textarea' },
        ...(next ? [{ name: 'date', label: 'Date', type: 'date', required: true }, { name: 'time', label: 'Time (UTC)', type: 'time', required: true }, { name: 'next_time_zone', label: 'Timezone', type: 'select', options: zones(tz) }, { name: 'next_note', label: 'Note', type: 'textarea' }] : []),
      ]}>
      <p><b>Client Info:</b> {reminder.client_name} ({reminder.client}) | {reminder.email} | {reminder.phone}</p>
      <label><input type="checkbox" checked={next} onChange={(e) => setNext(e.target.checked)} /> Set New Reminder</label>
    </FormModal>
  )
}
