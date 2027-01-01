import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { del, get, put, readError, saveBlob } from '../../utils/api'
import { toCsv, toExcelHtml } from '../../utils/formatters'
import Button from './Button'
import { asOptions } from '../../utils/constants'
import { Select } from './Input'
import Modal from './Modal'
import Pagination from './Pagination'

/** Plain table for rows that are already loaded. columns: [key, label, render?] */
export function SimpleTable({ columns, rows, empty = 'No data available in table', actions }) {
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead><tr>{actions && <th aria-label="Actions" />}{columns.map(([key, label]) => <th key={key}>{label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => <tr key={row.id ?? i}>{actions && <td>{actions(row)}</td>}{columns.map(([key, , render]) => <td key={key}>{render ? render(row[key], row) : show(row[key])}</td>)}</tr>)}
          {!rows.length && <tr><td colSpan={columns.length + (actions ? 1 : 0)}>{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

const show = (v) => (v === true ? 'YES' : v === false ? 'NO' : v ?? '')

function ConfigModal({ columns, current, onSave, onReset, onClose }) {
  const [list, setList] = useState(() => {
    const known = current.filter((c) => columns.some((x) => x[0] === c.key))
    return [...known, ...columns.filter((x) => !known.some((c) => c.key === x[0])).map((x) => ({ key: x[0], label: x[1], hidden: !!x[3]?.hidden }))]
  })
  const move = (i, by) => { const next = [...list]; [next[i], next[i + by]] = [next[i + by], next[i]]; setList(next) }
  const edit = (i, change) => setList(list.map((c, n) => (n === i ? { ...c, ...change } : c)))
  return (
    <Modal title="Table Configuration" onClose={onClose} footer={<><Button kind="amber lg" onClick={onReset}>Restore to Default</Button><Button kind="lg" onClick={() => onSave(list)}>Save</Button><Button kind="red lg" onClick={onClose}>Cancel</Button></>}>
      <div className="grid gap-1">
        {list.map((c, i) => (
          <div key={c.key} className="flex items-center gap-2">
            <input type="checkbox" aria-label={`Show ${c.label}`} checked={!c.hidden} onChange={(e) => edit(i, { hidden: !e.target.checked })} />
            <input className="field" aria-label="Column title" value={c.label} onChange={(e) => edit(i, { label: e.target.value })} />
            <Button kind="light" title={`Move ${c.label} up`} disabled={!i} onClick={() => move(i, -1)}>↑</Button>
            <Button kind="light" title={`Move ${c.label} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>↓</Button>
          </div>
        ))}
      </div>
    </Modal>
  )
}

/**
 * Server-side table with the features of the old CRM's tables: search, sort, "Show N entries", paging, Config, CSV and EXCEL.
 * columns: [key, label, render?, { sort: 'api_field' | false, hidden, total: 'key in totals' }]
 * `reload` is any value: when it changes the table loads again.
 */
export default function DataTable({
  id, url, params, columns, actions, title, tools, filters, size, sizes = [50, 100, 250, 500], config, exportable, selectable, onSelect, reload, search = true, totals, onCount, rowClass, info = true,
}) {
  const [data, setData] = useState({ count: 0, results: [] })
  const [state, setState] = useState({ page: 1, size: size ?? sizes[0], order: '', search: '' })
  const [status, setStatus] = useState('loading')
  const [saved, setSaved] = useState([])
  const [configuring, setConfiguring] = useState(false)
  const [picked, setPicked] = useState([])
  const typing = useRef()
  const query = JSON.stringify(params ?? {})
  const request = useMemo(() => ({ ...JSON.parse(query), search: state.search || undefined, ordering: state.order || undefined }), [query, state.search, state.order])

  useEffect(() => { if (config) get(`table-configs/${id}/`).then((r) => setSaved(r.columns)).catch(() => {}) }, [id, config])
  useEffect(() => { setState((s) => (s.page === 1 ? s : { ...s, page: 1 })); setPicked([]) }, [query])
  useEffect(() => { onSelect?.(picked) }, [picked]) // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    let live = true
    setStatus('loading')
    get(url, { ...request, limit: state.size, offset: (state.page - 1) * state.size })
      .then((r) => { if (live) { const d = Array.isArray(r) ? { count: r.length, results: r } : r; setData(d); setStatus('ready'); onCount?.(d.count) } })
      .catch((e) => live && setStatus(readError(e).message))
    return () => { live = false }
  }, [url, request, state.page, state.size]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load, reload])

  const visible = useMemo(() => {
    const byKey = Object.fromEntries(columns.map((c) => [c[0], c]))
    if (!saved.length) return columns.filter((c) => !c[3]?.hidden)
    const known = saved.filter((c) => byKey[c.key])
    return [...known.filter((c) => !c.hidden).map((c) => [c.key, c.label, ...byKey[c.key].slice(2)]), ...columns.filter((c) => !known.some((s) => s.key === c[0]) && !c[3]?.hidden)]
  }, [columns, saved])

  async function exportRows(kind) {
    const rows = [visible.map((c) => c[1])]
    for (let offset = 0; ; offset += 500) {
      const part = await get(url, { ...request, limit: 500, offset })
      part.results.forEach((r) => rows.push(visible.map((c) => show(r[c[0]]))))
      if (!part.next || !part.results.length) break
    }
    if (kind === 'csv') saveBlob(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv' }), `${id}.csv`)
    else saveBlob(new Blob([toExcelHtml(rows)], { type: 'application/vnd.ms-excel' }), `${id}.xls`)
  }

  const sortKey = (c) => (c[3]?.sort === false ? null : c[3]?.sort)
  const toggleSort = (key) => setState({ ...state, page: 1, order: state.order === key ? `-${key}` : key })
  const first = data.count ? (state.page - 1) * state.size + 1 : 0
  const ids = data.results.map((r) => r.id)
  const allPicked = ids.length > 0 && ids.every((x) => picked.includes(x))

  return (
    <section>
      {(title || config || exportable || tools) && (
        <div className="card-head">
          <h4>{title}</h4>
          <div className="flex flex-wrap gap-2">
            {tools}
            {exportable && <><Button className="btn-gray" onClick={() => exportRows('excel')}>EXCEL</Button><Button className="btn-gray" onClick={() => exportRows('csv')}>CSV</Button></>}
            {config && <Button onClick={() => setConfiguring(true)}>Config</Button>}
          </div>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        {filters}
        {search && <label className="flex items-center gap-2">Search:<input type="search" className="field field-auto" onChange={(e) => { const text = e.target.value; clearTimeout(typing.current); typing.current = setTimeout(() => setState((s) => ({ ...s, search: text, page: 1 })), 300) }} /></label>}
      </div>
      <div className="table-wrap" aria-busy={status === 'loading'}>
        <table className="tbl">
          <thead>
            <tr>
              {selectable && <th><input type="checkbox" aria-label="Select all" checked={allPicked} onChange={() => setPicked(allPicked ? picked.filter((x) => !ids.includes(x)) : [...new Set([...picked, ...ids])])} /></th>}
              {actions && <th aria-label="Actions" />}
              {visible.map((c) => {
                const key = sortKey(c)
                const on = key && state.order.replace('-', '') === key
                const total = c[3]?.total && totals?.[c[3].total]
                const label = <>{total !== undefined && total !== false && total !== null && <span className="block">[{total}]</span>}{c[1]}</>
                return <th key={c[0]} aria-sort={on ? (state.order[0] === '-' ? 'descending' : 'ascending') : undefined}>{key ? <button type="button" onClick={() => toggleSort(key)}>{label}<i className={on ? 'on' : ''}>{on ? (state.order[0] === '-' ? '↓' : '↑') : '↑↓'}</i></button> : label}</th>
              })}
            </tr>
          </thead>
          <tbody>
            {data.results.map((row) => (
              <tr key={row.id ?? JSON.stringify(row)} className={`${picked.includes(row.id) ? 'picked' : ''} ${rowClass?.(row) ?? ''}`}>
                {selectable && <td><input type="checkbox" aria-label={`Select ${row.id}`} checked={picked.includes(row.id)} onChange={() => setPicked(picked.includes(row.id) ? picked.filter((x) => x !== row.id) : [...picked, row.id])} /></td>}
                {actions && <td>{actions(row)}</td>}
                {visible.map((c) => <td key={c[0]}>{c[2] ? c[2](row[c[0]], row) : show(row[c[0]])}</td>)}
              </tr>
            ))}
            {!data.results.length && <tr><td colSpan={visible.length + (actions ? 1 : 0) + (selectable ? 1 : 0)}>{status === 'loading' ? 'Processing...' : status === 'ready' ? 'No data available in table' : <span className="bad">{status} <Button onClick={load}>Retry</Button></span>}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="table-foot">
        <label className="flex items-center gap-2">Show <Select className="field-auto" value={state.size} options={asOptions(sizes)} onChange={(v) => setState({ ...state, size: v, page: 1 })} /> entries</label>
        {info && <span>Showing {first} to {Math.min(first + state.size - 1, data.count)} of {data.count} entries</span>}
        <Pagination page={state.page} pages={Math.max(1, Math.ceil(data.count / state.size))} onChange={(page) => setState({ ...state, page })} />
      </div>
      {configuring && <ConfigModal columns={columns} current={saved} onClose={() => setConfiguring(false)}
        onSave={(list) => put(`table-configs/${id}/`, { columns: list }).then(() => { setSaved(list); setConfiguring(false) })}
        onReset={() => del(`table-configs/${id}/`).then(() => { setSaved([]); setConfiguring(false) })} />}
    </section>
  )
}
