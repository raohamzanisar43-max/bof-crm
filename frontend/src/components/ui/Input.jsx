import { useEffect, useId, useRef, useState } from 'react'
import { get } from '../../utils/api'
import { isoDate } from '../../utils/formatters'
import Button from './Button'

const toText = (v) => (v === null || v === undefined ? '' : String(v))

export function Select({ options = [], value, onChange, placeholder, className = '', ...rest }) {
  const pick = (text) => onChange(text === '' ? null : options.find((o) => toText(o.id) === text)?.id ?? null)
  return (
    <select className={`field ${className}`} value={toText(value)} onChange={(e) => pick(e.target.value)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={`${o.id}-${o.name}`} value={toText(o.id)}>{o.name}</option>)}
    </select>
  )
}

export function MultiSelect({ options = [], value = [], onChange, placeholder = 'All', label = placeholder }) {
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const chosen = (value ?? []).map(toText)
  const shown = options.filter((o) => !chosen.includes(toText(o.id)) && o.name.toLowerCase().includes(search.toLowerCase())).slice(0, 100)
  return (
    <div ref={box} className="relative w-full" onBlur={(e) => !box.current.contains(e.relatedTarget) && setOpen(false)}>
      <div className="field flex flex-wrap gap-1">
        {options.filter((o) => chosen.includes(toText(o.id))).map((o) => (
          <span key={o.id} className="badge">
            <button type="button" aria-label={`Remove ${o.name}`} onClick={() => onChange(value.filter((v) => toText(v) !== toText(o.id)))}>×</button> {o.name}
          </span>
        ))}
        <input className="min-w-[60px] flex-1 bg-transparent outline-none" aria-label={label} placeholder={chosen.length ? '' : placeholder} value={search}
          onFocus={() => setOpen(true)} onChange={(e) => { setSearch(e.target.value); setOpen(true) }} />
      </div>
      {open && shown.length > 0 && (
        <div className="menu" style={{ left: 0, maxHeight: 220, overflowY: 'auto' }}>
          {shown.map((o) => <button key={o.id} type="button" onClick={() => { onChange([...(value ?? []), o.id]); setSearch('') }}>{o.name}</button>)}
        </div>
      )}
    </div>
  )
}

/** Search box that returns a client. `label` is the text of the current value. */
export function ClientSelect({ value, label, onChange, params, placeholder = 'Search Client' }) {
  const [text, setText] = useState('')
  const [found, setFound] = useState(null)
  const box = useRef(null)
  const byId = /^\d+$/.test(text)
  useEffect(() => {
    if (!byId && text.length < 4) { setFound(null); return undefined }
    let live = true
    const timer = setTimeout(() => get('clients/search/', { q: text, field: byId ? 'id' : '', condition: byId ? '=' : 'contains', ...params })
      .then((rows) => live && setFound(rows)).catch(() => live && setFound([])), 300)
    return () => { live = false; clearTimeout(timer) }
  }, [text, byId]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} className="relative w-full" onBlur={(e) => !box.current.contains(e.relatedTarget) && setFound(null)}>
      {value
        ? <div className="field flex justify-between"><span>{label || `Client ${value}`}</span><button type="button" aria-label="Clear client" onClick={() => onChange(null)}>×</button></div>
        : <input className="field" aria-label={placeholder} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />}
      {!value && text && !byId && text.length < 4 && <p className="error">Minimum of 4 Characters is required!</p>}
      {found && (
        <div className="menu" style={{ left: 0, maxHeight: 240, overflowY: 'auto' }}>
          {found.map((c) => <button key={c.id} type="button" onClick={() => { onChange(c); setText(''); setFound(null) }}>{c.name} ({c.id})<br /><small>{c.email}</small></button>)}
          {!found.length && <p className="px-4 py-1">No results</p>}
        </div>
      )}
    </div>
  )
}

const DAY = 86400000
const RANGES = {
  Today: (d) => [d, d], Yesterday: (d) => [new Date(d - DAY), new Date(d - DAY)], 'Last 7 Days': (d) => [new Date(d - 6 * DAY), d], 'Last 30 Days': (d) => [new Date(d - 29 * DAY), d],
  'This Month': (d) => [new Date(d.getFullYear(), d.getMonth(), 1), d], 'Last Month': (d) => [new Date(d.getFullYear(), d.getMonth() - 1, 1), new Date(d.getFullYear(), d.getMonth(), 0)],
}

/** value: { from, to } (empty = all time) */
export function DateRange({ value = {}, onChange }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const choose = (range) => { onChange(range); setDraft(range); setOpen(false) }
  return (
    <div className="relative">
      <button type="button" className="field field-auto" onClick={() => setOpen(!open)}>{value.from ? `${value.from} <> ${value.to}` : 'All Time'}</button>
      {open && (
        <div className="menu">
          {Object.entries(RANGES).map(([name, fn]) => <button key={name} type="button" onClick={() => choose(Object.fromEntries(['from', 'to'].map((k, i) => [k, isoDate(fn(new Date())[i])])))}>{name}</button>)}
          <button type="button" onClick={() => choose({})}>All Time</button>
          <div className="grid gap-2 border-t px-4 py-2">
            <label>From <input type="date" className="field" value={draft.from || ''} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></label>
            <label>To <input type="date" className="field" value={draft.to || ''} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></label>
            <Button disabled={!draft.from || !draft.to || draft.from > draft.to} onClick={() => choose(draft)}>Submit</Button>
          </div>
        </div>
      )}
    </div>
  )
}

/** One control for every field type used by FormModal and EditableField. */
export default function Input({ type = 'text', value, onChange, options, label, placeholder, ...rest }) {
  if (type === 'select') return <Select aria-label={label} value={value} onChange={onChange} options={options} placeholder={placeholder ?? 'Select'} {...rest} />
  if (type === 'bool') return <Select aria-label={label} value={value} onChange={onChange} options={options ?? [{ id: true, name: 'YES' }, { id: false, name: 'NO' }]} {...rest} />
  if (type === 'multi') return <MultiSelect label={label} value={value ?? []} onChange={onChange} options={options} placeholder={placeholder} />
  if (type === 'client') return <ClientSelect value={value?.id ?? value} label={value?.name} onChange={onChange} {...rest} />
  if (type === 'textarea') return <textarea aria-label={label} className="field" rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />
  if (type === 'checkbox') return <input type="checkbox" aria-label={label} checked={!!value} onChange={(e) => onChange(e.target.checked)} {...rest} />
  if (type === 'file') return <input type="file" aria-label={label} className="field" onChange={(e) => onChange(e.target.files[0] ?? null)} {...rest} />
  return <input type={type} aria-label={label} className="field" placeholder={placeholder} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest} />
}

/** Label + value + pencil. Same interaction as every settings row of the old CRM: edit, SAVE, CANCEL. */
export function EditableField({ label, hint, value, display, type, options, onSave, readOnly, ...rest }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  const [busy, setBusy] = useState(false)
  const id = useId()
  const text = display ?? (type === 'multi' ? (options ?? []).filter((o) => (value ?? []).includes(o.id)).map((o) => o.name).join(', ')
    : options || type === 'bool' ? (options ?? [{ id: true, name: 'YES' }, { id: false, name: 'NO' }]).find((o) => o.id === value)?.name : value)
  const save = async () => {
    setBusy(true)
    const saved = await onSave(draft)
    setBusy(false)
    if (saved !== undefined && saved !== false) setEditing(false)
  }
  return (
    <div className="row-field">
      <span className="lbl" id={id}>{label}{hint && <span className="hint block">{hint}</span>}</span>
      <div className="val">
        {editing ? (
          <>
            <Input type={type} label={label} options={options} value={draft} onChange={setDraft} {...rest} />
            <Button kind="green" disabled={busy} onClick={save}>{busy ? 'Loading...' : 'SAVE'}</Button>
            <Button kind="red" disabled={busy} onClick={() => setEditing(false)}>CANCEL</Button>
          </>
        ) : (
          <>
            {type === 'color' ? <span style={{ background: value, width: 50, height: 14, border: '1px solid #ccc' }} title={value} /> : <span className="shown">{text === undefined || text === null || text === '' ? 'N/A' : String(text)}</span>}
            {!readOnly && <Button className="btn-pencil" icon="edit" title={`Edit ${label}`} onClick={() => { setDraft(value); setEditing(true) }} />}
          </>
        )}
      </div>
    </div>
  )
}

export function Info({ label, children, className = '' }) {
  return <div className="row-field"><span className="lbl">{label}</span><span className={`val ${className}`}>{children === undefined || children === null || children === '' ? 'N/A' : children}</span></div>
}
