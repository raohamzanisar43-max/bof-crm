import { useReducer } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import DataTable from '../components/ui/Table'
import { patch } from '../utils/api'

export default function NotificationsPage() {
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const link = (n) => (n.task ? `/tasks/center/${n.task}` : n.client ? `/clients/center/${n.client}` : '/reminders')
  return (
    <>
      <h2 className="page-title">All Notifications</h2>
      <div className="card">
        <DataTable id="notifications" url="notifications/" reload={reload} search={false} columns={[['id', 'ID'], ['kind', 'Type'], ['text', 'Notification'], ['read', 'Read'], ['created_at', 'Date']]}
          actions={(n) => <><Link className="btn" to={link(n)}>OPEN</Link>{!n.read && <Button kind="green" icon="tick" title="Mark as read" onClick={() => patch(`notifications/${n.id}/`, { read: true }).then(bump)} />}</>} />
      </div>
    </>
  )
}
