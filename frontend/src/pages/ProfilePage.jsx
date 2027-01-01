import { useState } from 'react'
import Button from '../components/ui/Button'
import { EditableField, Info } from '../components/ui/Input'
import { FormModal } from '../components/ui/Modal'
import { useToast } from '../components/ui/Toast'
import { patch } from '../utils/api'
import { useAuth } from '../utils/AuthContext'

export default function ProfilePage() {
  const { user, reload } = useAuth()
  const { run, ok } = useToast()
  const [open, setOpen] = useState(false)
  const field = (name, label, type) => <EditableField label={label} value={user[name]} type={type} onSave={async (v) => { const r = await run(patch('auth/me/', { [name]: v }), 'Saved'); if (r) await reload(); return r }} />
  return (
    <>
      <h2 className="page-title">Edit Profile</h2>
      <div className="cards-2">
        <div className="card"><h4>Basic Info</h4>{field('first_name', 'First Name')}{field('last_name', 'Last Name')}<Info label="Username">{user.username}</Info>
          <div className="row-field"><span className="lbl">Password</span><span><Button onClick={() => setOpen(true)}>Change password</Button></span></div>
          {field('email', 'Email', 'email')}{field('phone', 'Phone Number')}{field('skype', 'Skype')}</div>
        <div className="card"><h4>Extra Info</h4>{field('title', 'Position')}<Info label="Role">{user.role}</Info></div>
      </div>
      {open && <FormModal title="Change password" submit="Save" onClose={() => setOpen(false)} onSubmit={(d) => patch('auth/me/', d).then(() => ok('Password changed'))}
        fields={[{ name: 'current_password', label: 'Current password', type: 'password', required: true }, { name: 'password', label: 'New password', type: 'password', required: true }]} />}
    </>
  )
}
