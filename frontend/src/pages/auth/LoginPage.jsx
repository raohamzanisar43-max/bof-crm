import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { readError } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'

export default function LoginPage() {
  const { user, login } = useAuth()
  const location = useLocation()
  const [form, setForm] = useState({ username: '', password: '', code: '' })
  const [needsCode, setNeedsCode] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to={location.state?.from?.pathname ?? '/'} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try { await login(form) } catch (err) {
      const waiting = !!err.response?.data?.needs_code
      setNeedsCode(waiting)
      setError(waiting && !form.code ? '' : readError(err).fields?.detail ?? readError(err).message)
    } finally { setBusy(false) }
  }
  const input = (name, label, props) => <label className="block">{label}<input className="field" value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...props} /></label>
  return (
    <div className="min-h-screen p-4">
      <form onSubmit={submit} className="login">
        <img src="/logo.png" alt="BoF Asset Management" />
        {input('username', 'Username', { placeholder: 'Username', autoComplete: 'username', required: true, autoFocus: true })}
        {input('password', 'Password', { type: 'password', placeholder: 'Enter your password', autoComplete: 'current-password', required: true })}
        {needsCode && input('code', 'Authentication code', { inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6, required: true })}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn mt-8 !rounded py-2 !text-sm !shadow-none" disabled={busy}>{busy ? 'Loading...' : 'Sign In'}</button>
      </form>
    </div>
  )
}
