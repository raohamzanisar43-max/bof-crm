import { useEffect, useReducer, useState } from 'react'
import Button from '../../../components/ui/Button'
import { Select } from '../../../components/ui/Input'
import Modal, { FormModal } from '../../../components/ui/Modal'
import DataTable from '../../../components/ui/Table'
import { useToast } from '../../../components/ui/Toast'
import { get, post } from '../../../utils/api'
import { useAuth, useLookups } from '../../../utils/AuthContext'

export default function CommunicationsTab({ client }) {
  const { can } = useAuth()
  const { email_types: types } = useLookups()
  const { run, ok } = useToast()
  const [mail, setMail] = useState(null)
  const [draft, setDraft] = useState(null)
  const [template, setTemplate] = useState(null)
  const [templates, setTemplates] = useState([])
  const [reload, bump] = useReducer((n) => n + 1, 0)
  useEffect(() => { if (can('Config')) get('email-types/', { limit: 200 }).then((r) => setTemplates(r.results)).catch(() => {}) }, [can])
  const compose = () => { const t = templates.find((x) => x.id === template); setDraft({ client: client.id, email_type: template ?? undefined, subject: t?.subject ?? '', body: t?.body ?? '' }) }
  return (
    <div className="card">
      <DataTable id="communications" title="All Communications" url="communications/" params={{ client: client.id }} reload={reload}
        columns={[['subject', 'Subject'], ['created_at', 'Created At'], ['initiated_by_name', 'Initiated By'], ['from_email', 'From'], ['sent', 'Sent'], ['sent_number', 'Sent Number']]}
        tools={<><Select className="field-auto" aria-label="Email type" placeholder="Load Template" value={template} options={types} onChange={setTemplate} />
          {can('Send Email To Client') && <Button kind="green" onClick={compose}>Add New Email</Button>}{can('Send Welcome Email') && <Button onClick={() => run(post(`clients/${client.id}/welcome/`), 'Welcome email sent').then(bump)}>SEND WELCOME EMAIL</Button>}</>}
        actions={(r) => <><Button onClick={() => setMail(r)}>VIEW</Button>{can('CC - Resend Email') && <Button kind="amber" onClick={() => run(post(`communications/${r.id}/resend/`), 'Email sent again').then(bump)}>RESEND</Button>}</>} />
      {mail && <Modal title={mail.subject} wide onClose={() => setMail(null)}><p><b>CC:</b> {mail.cc || '-'} <b>BCC:</b> {mail.bcc || '-'}</p><pre className="mt-3 whitespace-pre-wrap font-sans">{mail.body}</pre></Modal>}
      {draft && <FormModal multipart wide title="Add New Email" submit="Send Email" initial={draft} onClose={() => setDraft(null)} onSubmit={(d) => post('communications/', d).then((r) => { (r.sent ? ok('Email sent') : ok('Saved, but the mail server did not accept it')); bump() })}
        fields={[{ name: 'cc', label: 'CC' }, { name: 'bcc', label: 'BCC' }, { name: 'subject', label: 'Email Subject', required: true }, { name: 'body', label: 'Text of the email', type: 'textarea', required: true, help: 'You can use {first_name}, {last_name}, {full_name} and {email}.' }, { name: 'attachment', label: 'Attachment', type: 'file', accept: '.jpg,.jpeg,.png,.pdf' }]} />}
    </div>
  )
}
