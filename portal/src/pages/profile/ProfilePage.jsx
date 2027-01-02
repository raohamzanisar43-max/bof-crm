import { useState } from 'react'
import { Link } from 'react-router-dom'
import PasswordRules from '../../components/PasswordRules'
import { Button, Card, Field, FormMessage, Status, useForm, useToast } from '../../components/ui'
import TwoFactor from '../../components/TwoFactor'
import { stepStatus } from '../../components/Verification'
import { patch, post } from '../../utils/api'
import { useSession } from '../../utils/Session'

const SAVED_AT_ONCE = ['telegram_id', 'language', 'time_zone']

function Editable({ name, label, options }) {
  const { t, me, reload, setLanguage, config } = useSession()
  const toast = useToast()
  const form = useForm({ [name]: me[name] ?? '' })
  const [editing, setEditing] = useState(false)
  const waiting = me.waiting.includes(name)
  const save = async () => {
    if (String(form.values[name] ?? '') === String(me[name] ?? '')) { setEditing(false); return }
    await form.submit(async (v) => {
      const answer = await patch('me/', v)
      if (name === 'language') setLanguage(config.languages.find((l) => String(l.id) === String(v.language)).code)
      await reload()
      if (answer.result === 'requested') form.setValues({ [name]: me[name] ?? '' })
      toast.ok(answer.result === 'saved' ? 'Saved' : 'Your change was sent for approval.')
      setEditing(false)
    })
  }
  return <form className="edit" onSubmit={(e) => { e.preventDefault(); if (editing) save(); else setEditing(true) }}><Field label={t(label)} type={options ? 'select' : 'text'} options={options} disabled={!editing} hint={waiting ? t('Waiting for approval') : editing && !SAVED_AT_ONCE.includes(name) ? t('This change needs approval.') : undefined} {...form.bind(name)} /><Button type="submit" kind={editing ? 'small' : 'plain small'} disabled={waiting || !me.can_write || form.busy} style={{ marginBottom: waiting || editing ? 24 : 5 }}>{t(editing ? 'Save' : 'Edit')}</Button></form>
}

const Fixed = ({ label, value }) => <div><span className="muted">{label}</span><br /><b style={{ overflowWrap: 'anywhere' }}>{value || '—'}</b></div>

function Password() {
  const { t, me } = useSession()
  const toast = useToast()
  const form = useForm({})
  const [different, setDifferent] = useState(false)
  const save = async () => {
    if (form.values.new_password !== form.values.confirm) { setDifferent(true); return }
    setDifferent(false)
    if (await form.submit(({ current_password, new_password }) => post('auth/password/', { current_password, new_password }))) { form.setValues({}); toast.ok('Your password was changed. Other devices were signed out.') }
  }
  return <Card title={t('Change Password')}><form className="stack" onSubmit={(e) => { e.preventDefault(); save() }}><FormMessage form={form} /><Field label={t('Current Password')} type="password" autoComplete="current-password" required {...form.bind('current_password')} /><Field label={t('New Password')} type="password" autoComplete="new-password" required {...form.bind('new_password')} /><Field label={t('Confirm Password')} type="password" autoComplete="new-password" required {...form.bind('confirm')} error={different ? 'The two passwords are different.' : ''} /><PasswordRules value={form.values.new_password} /><Button type="submit" disabled={form.busy || !!me.opened_by}>{t('Change Password')}</Button></form></Card>
}

export default function ProfilePage() {
  const { t, me, config } = useSession()
  return (
    <>
      <h1>{t('Edit Profile')}</h1>
      <div className="grid2 start">
        <div className="stack" style={{ gap: 18 }}>
          <Card title={t('Personal Info')}><Fixed label={t('Client ID')} value={me.id} /><Editable name="first_name" label="First Name" /><Editable name="middle_name" label="Middle Name" /><Editable name="last_name" label="Last Name" /></Card>
          <Card title={t('Contact Information')}><Fixed label={t('Email')} value={me.email} /><Editable name="phone" label="Phone Number" /><Editable name="second_phone" label="2nd Phone Number" /><Editable name="telegram_id" label="Telegram ID" /><Editable name="time_zone" label="Time Zone" options={config.time_zones.map((z) => ({ id: z, name: z }))} /></Card>
        </div>
        <div className="stack" style={{ gap: 18 }}>
          <Card title={t('Location & Language')}><Fixed label={t('Country')} value={me.country} /><Fixed label={t('City')} value={me.city} /><Editable key={me.language} name="language" label="Language" options={config.languages.map((l) => ({ id: l.id, name: l.full_name }))} /></Card>
          <Card title={t(me.verified ? 'Your profile is verified' : 'Your profile is not verified')}><ul className="list">{me.verification.map((s) => <li key={s.name}><b>{t(s.name)}</b><span className="row"><Status value={stepStatus(s)} />{!s.ok && s.status !== 'PENDING' && <Link className="btn small" to={s.name === 'Questionnaire' ? '/questionnaire' : `/documents?add=${encodeURIComponent(s.name)}`}>{t('Complete')}</Link>}</span></li>)}</ul></Card>
          <Password />
          <TwoFactor />
        </div>
      </div>
    </>
  )
}
