import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { get, readError } from '../../utils/api'
import { tone } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

export const Icon = ({ name, size = 18, flip }) => <i className={`mdi mdi-${name} ${flip ? 'flip' : ''}`} style={{ fontSize: size, lineHeight: 1 }} aria-hidden="true" />

export function Button({ kind = '', icon, busy, children, ...rest }) {
  return <button type="button" className={`btn ${kind}`} disabled={busy} {...rest}>{icon && <Icon name={icon} size={16} />}{children}</button>
}

export const Spinner = () => { const { t } = useSession(); return <div className="spin" role="status" aria-label={t('Loading...')} /> }

export function Status({ value }) { const { t } = useSession(); return <span className={`pill ${tone(value)}`}>{t(value)}</span> }

export function Card({ title, extra, children }) {
  return <section className="card">{(title || extra) && <header><h2>{title}</h2>{extra}</header>}<div className="body">{children}</div></section>
}

export const Empty = ({ children }) => <div className="empty">{children}</div>

/** const { data, error, load } = useLoad('accounts/') */
export function useLoad(url, params) {
  const key = JSON.stringify(params ?? null)
  const [state, setState] = useState({ data: null, error: '' })
  const latest = useRef(0)
  const load = useCallback(async () => {
    const turn = ++latest.current
    try {
      const data = await get(url, JSON.parse(key) ?? undefined)
      if (turn === latest.current) setState({ data, error: '' })
    } catch (e) {
      if (turn === latest.current) setState((s) => ({ ...s, error: readError(e).message || Object.values(readError(e).fields)[0] || '' }))
    }
  }, [url, key])
  useEffect(() => { load() }, [load])
  return { ...state, load }
}

export function Loaded({ from, children }) {
  const { t } = useSession()
  if (from.data) return children(from.data)
  if (from.error) return <Empty><p className="error" role="alert">{t(from.error)}</p><Button kind="plain" onClick={from.load}>{t('Try again')}</Button></Empty>
  return <Spinner />
}

/** type: text | password | date | email | select | textarea | file. options: [{ id, name }] */
export function Field({ label, value, onChange, error, required, type = 'text', options, hint, placeholder, ...rest }) {
  const { t } = useSession()
  const id = useId()
  const shared = { id, className: 'input', required, 'aria-invalid': !!error, 'aria-describedby': error || hint ? `${id}-note` : undefined, ...rest }
  const change = (e) => onChange(type === 'file' ? e.target.files[0] : e.target.value)
  return (
    <div className="field">
      <label htmlFor={id} style={{ fontWeight: 600, fontSize: 13 }}>{label}{required && <i className="error" style={{ fontStyle: 'normal' }}> *</i>}</label>
      {type === 'select' ? <select {...shared} value={value ?? ''} onChange={change}><option value="">{placeholder ?? t('Select')}</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        : type === 'file' ? <input {...shared} type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={change} />
          : <input {...shared} type={type} value={value ?? ''} placeholder={placeholder} onChange={change} dir={['email', 'password'].includes(type) ? 'ltr' : 'auto'} />}
      {(error || hint) && <small id={`${id}-note`} className={error ? 'error' : 'muted'} role={error ? 'alert' : undefined}>{error ? t(error) : hint}</small>}
    </div>
  )
}

/** Values, errors and sending of one form. */
export function useForm(initial = {}) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  const names = useRef(new Set())
  return {
    values, errors, message, busy, setValues,
    bind: (name) => { names.current.add(name); return { value: values[name], error: errors[name], onChange: (v) => { setValues((old) => ({ ...old, [name]: v })); setErrors((old) => ({ ...old, [name]: undefined })) } } },
    async submit(work) {
      if (sending.current) return false // a double click never sends twice
      sending.current = true
      setBusy(true); setErrors({}); setMessage('')
      try { await work(values); return true } catch (e) {
        const { message: text, fields } = readError(e)
        setErrors(fields)
        const other = Object.entries(fields).filter(([name]) => !names.current.has(name)).map(([, v]) => v) // never swallow an error
        setMessage(text || other.join(' ') || 'Check the fields below.')
        return false
      } finally { sending.current = false; setBusy(false) }
    },
  }
}

export function FormMessage({ form }) { const { t } = useSession(); return form.message ? <p className="error" role="alert">{t(form.message)}</p> : null }

export function Modal({ title, onClose, children }) {
  const { t } = useSession()
  const ref = useRef(null)
  const id = useId()
  useEffect(() => { const node = ref.current; if (!node.open) node.showModal(); return () => node.close() }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <header><h2 id={id}>{title}</h2><button type="button" onClick={onClose} aria-label={t('Close')}><Icon name="close" size={22} /></button></header>
      <div className="body">{children}</div>
    </dialog>
  )
}

export function Popover({ label, button, wide, children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [open])
  return <div className="pop" ref={ref}><button type="button" className="tool" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>{button}</button>{open && <div className={`menu ${wide ? 'wide' : ''}`} onClick={wide ? undefined : () => setOpen(false)}>{children}</div>}</div>
}

/** columns: [{ key, label, show?(row), sort?: false, wrap? }] */
export function Table({ columns, rows, size = 10, search = true }) {
  const { t } = useSession()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState({ key: '', up: true })
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(size)
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase()
    const list = words ? rows.filter((r) => columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(words))) : [...rows]
    if (sort.key) list.sort((a, b) => String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), 'en', { numeric: true }) * (sort.up ? 1 : -1))
    return list
  }, [rows, query, sort, columns])
  const pages = Math.max(1, Math.ceil(shown.length / perPage))
  const at = Math.min(page, pages - 1)
  const visible = shown.slice(at * perPage, (at + 1) * perPage)
  return (
    <>
      <div className="pager"><span className="muted">{t('Showing {a} to {b} of {n} entries', { a: shown.length ? at * perPage + 1 : 0, b: at * perPage + visible.length, n: shown.length })}</span>
        {search && <label className="row">{t('Search')}:<input className="input" type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} /></label>}</div>
      <div className="table-wrap"><table>
        <thead><tr>{columns.map((c) => <th key={c.key} aria-sort={sort.key === c.key ? (sort.up ? 'ascending' : 'descending') : undefined}>{c.sort === false ? <span>{c.label}</span> : <button type="button" onClick={() => setSort({ key: c.key, up: sort.key === c.key ? !sort.up : true })}>{c.label}<Icon size={13} name={sort.key !== c.key ? 'unfold-more-horizontal' : sort.up ? 'chevron-up' : 'chevron-down'} /></button>}</th>)}</tr></thead>
        <tbody>{visible.map((row) => <tr key={row.id}>{columns.map((c) => <td key={c.key} className={c.wrap ? 'wrap' : 'num'}>{c.show ? c.show(row) : row[c.key] || '—'}</td>)}</tr>)}
          {!visible.length && <tr><td colSpan={columns.length}><Empty>{t('No data available in table')}</Empty></td></tr>}</tbody>
      </table></div>
      <div className="pager"><label className="row">{t('Show')}<select className="input" value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(0) }}>{[5, 10, 25, 50, 100].map((n) => <option key={n}>{n}</option>)}</select>{t('entries')}</label>
        <div className="row"><Button kind="plain small" disabled={at === 0} onClick={() => setPage(at - 1)}>{t('Previous')}</Button><span className="num">{at + 1} / {pages}</span><Button kind="plain small" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>{t('Next')}</Button></div></div>
    </>
  )
}

const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)
let next = 0
export function ToastProvider({ children }) {
  const { t } = useSession()
  const [items, setItems] = useState([])
  const push = useCallback((text, bad) => {
    const id = ++next
    setItems((list) => [...list, { id, text, bad }])
    setTimeout(() => setItems((list) => list.filter((x) => x.id !== id)), bad ? 7000 : 4000)
  }, [])
  const value = useMemo(() => ({
    ok: (text) => push(text, false),
    fail: (e) => { const { message, fields } = readError(e); push(message || Object.values(fields).join('\n'), true) },
  }), [push])
  return <ToastContext.Provider value={value}>{children}<div className="toasts" aria-live="polite">{items.map((x) => <div key={x.id} className={`toast ${x.bad ? 'bad' : ''}`}>{t(x.text)}</div>)}</div></ToastContext.Provider>
}
