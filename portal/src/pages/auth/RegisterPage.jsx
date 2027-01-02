import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Captcha from '../../components/Captcha'
import PasswordRules from '../../components/PasswordRules'
import { Button, Field, FormMessage, useForm } from '../../components/ui'
import { post } from '../../utils/api'
import { useSession } from '../../utils/Session'
import { AuthPage } from './SignIn'

const LABELS = { first_name: 'First Name', last_name: 'Last Name', country: 'Country', phone: 'Phone Number', language: 'Language', telegram_id: 'Telegram ID', promo_code: 'Promo Code' }

/** The fields come from the CRM: Config > Portal > Registration Form. Links: /register?ib=CODE or ?sales=CODE */
export default function RegisterPage() {
  const { t, config, signIn, lang } = useSession()
  const [params] = useSearchParams()
  const link = { ib: params.get('ib') ?? '', sales: params.get('sales') ?? '' }
  const form = useForm({ language: config.languages.find((l) => l.code === lang)?.id ?? '' })
  const [sent, setSent] = useState(false)
  const [turn, setTurn] = useState(0)
  const counted = useRef(false)
  useEffect(() => { if ((link.ib || link.sales) && !counted.current) { counted.current = true; post('link-click/', link).catch(() => {}) } }) // eslint-disable-line react-hooks/exhaustive-deps
  const options = { country: config.countries, language: config.languages.map((l) => ({ id: l.id, name: l.full_name })) }
  const country = config.countries.find((c) => String(c.id) === String(form.values.country))
  const askCode = async () => { if (await form.submit((v) => post('auth/email-code/', { email: v.email, captcha: v.captcha }))) setSent(true); setTurn((n) => n + 1) }
  const send = async () => {
    if (config.email_code && !sent) { await askCode(); return }
    if (!await form.submit(async (v) => signIn(await post('auth/register/', { ...v, ...link })))) setTurn((n) => n + 1)
  }
  return (
    <AuthPage wide title={t('Create an account')} onSubmit={send}>
      <FormMessage form={form} />
      <div className="grid2 start">
        {config.registration_form.map((f) => <Field key={f.name} label={t(LABELS[f.name] ?? f.name)} required={f.required} type={options[f.name] ? 'select' : 'text'} options={options[f.name]} inputMode={f.name === 'phone' ? 'tel' : undefined} placeholder={f.name === 'phone' ? country?.phone_code : undefined} {...form.bind(f.name)} />)}
        <Field label={t('Email')} type="email" autoComplete="username" required {...form.bind('email')} />
        <div className="stack"><Field label={t('Password')} type="password" autoComplete="new-password" required {...form.bind('password')} /><PasswordRules value={form.values.password} /></div>
      </div>
      {sent && <><p role="status">{t('We sent a code to {email}.', { email: form.values.email })}</p><Field label={t('Verification code')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus {...form.bind('code')} /></>}
      {config.captcha.registration && <Captcha turn={turn} {...form.bind('captcha')} />}
      <Button type="submit" busy={form.busy}>{t(config.email_code && !sent ? 'Send verification code' : 'Create an account')}</Button>
      {sent && <button type="button" className="link" disabled={form.busy} onClick={askCode}>{t('Send a new code')}</button>}
      <p className="muted">{t('Already a client?')} <Link className="link" to="/login">{t('Sign in')}</Link></p>
    </AuthPage>
  )
}
