import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { readError } from '../../utils/api'
import { validate } from '../../utils/validators'
import Button from './Button'
import Input from './Input'

export default function Modal({ title, onClose, wide, footer, children }) {
  const box = useRef(null)
  useEffect(() => {
    const before = document.activeElement
    box.current.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key !== 'Tab') return
      const items = [...box.current.querySelectorAll('button:not(:disabled),input,select,textarea,a[href]')]
      const edge = e.shiftKey ? items[0] : items.at(-1)
      if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? items.at(-1) : items[0])?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); before?.focus?.() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className="overlay">
      <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`modal ${wide ? 'wide' : ''}`}>
        <header><h4>{title}</h4><button type="button" aria-label="Close" onClick={onClose} style={{ fontSize: 22 }}>×</button></header>
        <div>{children}</div>
        {footer && <footer>{footer}</footer>}
      </section>
    </div>, document.body)
}

/**
 * fields: [{ name, label, type, options, required, min, show: (values) => bool }]
 * onSubmit(values) returns a promise. Files switch the request to FormData when `multipart` is set.
 */
export function FormModal({ title, fields, initial = {}, submit = 'Submit', multipart, wide, onSubmit, onClose, children }) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const shown = fields.map((f) => (typeof f === 'function' ? f(values) : f)).filter((f) => f && (!f.show || f.show(values)))

  async function send(event) {
    event.preventDefault()
    const found = validate(shown, values)
    setErrors(found)
    if (Object.keys(found).length) return
    let data = Object.fromEntries(shown.map((f) => [f.name, f.type === 'client' ? values[f.name]?.id ?? values[f.name] : values[f.name]]).filter(([, v]) => v !== undefined))
    data = { ...Object.fromEntries(Object.entries(initial).filter(([k]) => !shown.some((f) => f.name === k))), ...data }
    if (multipart) {
      const form = new FormData()
      Object.entries(data).forEach(([k, v]) => v !== null && v !== '' && form.append(k, v))
      data = form
    }
    setBusy(true)
    try {
      await onSubmit(data)
      onClose()
    } catch (error) {
      const { message, fields: server } = readError(error)
      const known = shown.some((f) => server[f.name])
      setErrors({ ...server, ...(known ? {} : { _: message }) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form onSubmit={send} className="grid gap-3" noValidate>
        {children}
        {shown.map((f) => (
          <div key={f.name}>
            <div className="mb-1 font-semibold">{f.label}{f.required && <span className="bad"> *</span>}</div>
            <Input {...inputProps(f)} label={f.label} value={values[f.name]} onChange={(v) => { setValues({ ...values, [f.name]: v }); f.onPick?.(v) }} />
            {f.help && <small>{f.help}</small>}
            {errors[f.name] && <p className="error" role="alert">{errors[f.name]}</p>}
          </div>
        ))}
        {errors._ && <p className="error whitespace-pre-line" role="alert">{errors._}</p>}
        <div className="flex justify-end gap-2">
          <Button kind="red lg" onClick={onClose}>Cancel</Button>
          <button type="submit" className="btn btn-lg" disabled={busy}>{busy ? 'Loading...' : submit}</button>
        </div>
      </form>
    </Modal>
  )
}

const inputProps = ({ type, options, placeholder, params, accept }) => ({ type, options, placeholder, ...(params && { params }), ...(accept && { accept }) })

/** typed: text the user must type before the action is allowed */
export function ConfirmModal({ title = 'Please confirm', text, typed, danger, confirm = 'Confirm', onConfirm, onClose }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const go = async () => {
    setBusy(true)
    try { await onConfirm(value); onClose() } catch (e) { setError(readError(e).message); setBusy(false) }
  }
  return (
    <Modal title={title} onClose={onClose} footer={<><Button kind="light lg" onClick={onClose}>Cancel</Button><Button kind={danger ? 'red lg' : 'lg'} disabled={busy || (typed && value !== typed)} onClick={go}>{confirm}</Button></>}>
      <p className="whitespace-pre-line">{text}</p>
      {typed && <label className="mt-3 block">Type <b>{typed}</b> to continue<input className="field mt-1" value={value} onChange={(e) => setValue(e.target.value)} /></label>}
      {error && <p className="error mt-2" role="alert">{error}</p>}
    </Modal>
  )
}
