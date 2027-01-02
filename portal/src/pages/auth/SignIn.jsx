import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Logo, Preferences } from '../../components/layout/Preferences'
import { Button, Field, FormMessage, Spinner, useForm } from '../../components/ui'
import Captcha from '../../components/Captcha'
import PasswordRules from '../../components/PasswordRules'
import { post } from '../../utils/api'
import { useSession } from '../../utils/Session'

export function AuthPage({ title, children, wide, onSubmit }) {
  return <div className="auth"><div className="topbar"><span style={{ marginInlineEnd: 'auto' }} /><Preferences /></div><form className={wide ? 'wide' : ''} onSubmit={(e) => { e.preventDefault(); onSubmit?.() }}><Logo /><h1>{title}</h1>{children}</form></div>
}

export function LoginPage() {
  const { t, signIn, config } = useSession()
  const { state } = useLocation()
  const form = useForm({ email: '', password: '' })
  const [captcha, setCaptcha] = useState(config.captcha.login)
  const [needsCode, setNeedsCode] = useState(false)
  const [turn, setTurn] = useState(0)
  const send = () => form.submit(async (v) => {
    try { await signIn(await post('auth/login/', v)) } catch (e) {
      const data = e.response?.data ?? {}
      const yes = (x) => String(x) === 'True' || x === true // the API sends these inside an error, as text
      if (yes(data.needs_captcha) || data.captcha) setCaptcha(true)
      if (yes(data.needs_code)) setNeedsCode(true)
      setTurn((n) => n + 1)
      if (yes(data.needs_code) && !v.code) return // asked for the first time: not an error
      throw e
    }
  })
  return (
    <AuthPage title={t('Sign in')} onSubmit={send}>
      {state?.done && <p className="pill ok">{t('Your password was changed. Sign in.')}</p>}
      <FormMessage form={form} />
      <Field label={t('Email')} type="email" autoComplete="username" required autoFocus {...form.bind('email')} />
      <Field label={t('Password')} type="password" autoComplete="current-password" required {...form.bind('password')} />
      {needsCode && <Field label={t('Code from your app')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required autoFocus {...form.bind('code')} />}
      {captcha && config.captcha_key && <Captcha turn={turn} {...form.bind('captcha')} />}
      <Link className="link" to="/forgot-password">{t('Forgot password?')}</Link>
      <Button type="submit" busy={form.busy}>{t('Sign in')}</Button>
      {config.registration_open && <p className="muted">{t('No account yet?')} <Link className="link" to="/register">{t('Create an account')}</Link></p>}
    </AuthPage>
  )
}

export function ForgotPage() {
  const { t, config } = useSession()
  const form = useForm({ email: '' })
  const [sent, setSent] = useState(false)
  const [turn, setTurn] = useState(0)
  const send = async () => { if (await form.submit((v) => post('auth/forgot/', v))) setSent(true); else setTurn((n) => n + 1) }
  return (
    <AuthPage title={t('Forgot password?')} onSubmit={send}>
      {sent ? <p role="status">{t('If this email belongs to a client, a link is on its way.')}</p> : <><p className="muted">{t('We will email you a link to choose a new password.')}</p><FormMessage form={form} /><Field label={t('Email')} type="email" autoComplete="username" required {...form.bind('email')} />{config.captcha.reset_password && <Captcha turn={turn} {...form.bind('captcha')} />}<Button type="submit" busy={form.busy}>{t('Send link')}</Button></>}
      <Link className="link" to="/login">{t('Back to sign in')}</Link>
    </AuthPage>
  )
}

export function ResetPage() {
  const { t } = useSession()
  const go = useNavigate()
  const [params] = useSearchParams()
  const form = useForm({ password: '' })
  const save = async () => { if (await form.submit((v) => post('auth/reset/', { ...v, id: params.get('id'), token: params.get('token') }))) go('/login', { replace: true, state: { done: true } }) }
  return (
    <AuthPage title={t('Choose a new password')} onSubmit={save}>
      <FormMessage form={form} /><Field label={t('New Password')} type="password" autoComplete="new-password" required {...form.bind('password')} /><PasswordRules value={form.values.password} /><Button type="submit" busy={form.busy}>{t('Save')}</Button><Link className="link" to="/forgot-password">{t('Send a new link')}</Link>
    </AuthPage>
  )
}

/** Opened by "View Client Portal" in the CRM */
export function CrmViewPage() {
  const { t, signIn } = useSession()
  const [params] = useSearchParams()
  const [state, setState] = useState('wait')
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    post('auth/crm-view/', { token: params.get('token') }).then(signIn).then(() => setState('ok')).catch(() => setState('bad'))
  }, [params, signIn])
  if (state === 'ok') return <Navigate to="/" replace />
  return state === 'wait' ? <Spinner /> : <AuthPage title={t('This link has expired')}><p>{t('This link has expired. Open the portal from the CRM again.')}</p></AuthPage>
}
