import { useEffect, useReducer, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Chart, { PieChart } from '../../components/ui/Chart'
import { MultiSelect, Select } from '../../components/ui/Input'
import Modal, { ConfirmModal, FormModal } from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import { SimpleTable } from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post, readError, saveBlob } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { money, toCsv, toExcelHtml } from '../../utils/formatters'
import WidgetForm, { FilterValue } from './FormPage'

function Widget({ widget, filters, reload }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const body = JSON.stringify({ widget, filters })
  useEffect(() => {
    let live = true
    setData(null); setError('')
    post('reports/preview/', JSON.parse(body)).then((r) => live && setData(r)).catch((e) => live && setError(readError(e).message))
    return () => { live = false }
  }, [body, reload])
  if (error) return <p className="bad whitespace-pre-line">{error}</p>
  if (!data) return <Spinner />
  const save = (kind) => {
    const columns = data.columns ?? [['label', 'Label'], ['value', 'Value']]
    const rows = [columns.map((c) => c[1]), ...data.rows.map((r) => columns.map((c) => r[c[0]]))]
    saveBlob(kind === 'csv' ? new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv' }) : new Blob([toExcelHtml(rows)], { type: 'application/vnd.ms-excel' }), `${widget.title || 'report'}.${kind === 'csv' ? 'csv' : 'xls'}`)
  }
  const tools = <div className="mb-2 flex justify-end gap-2"><Button onClick={() => save('excel')}>Excel</Button><Button onClick={() => save('csv')}>CSV</Button></div>
  if (widget.type === 'card') return <div className="stats"><b>{widget.aggregate === 'count' ? data.value : money(data.value)}</b></div>
  if (widget.type === 'table') return <>{tools}<div style={{ maxHeight: 480, overflowY: 'auto' }}><SimpleTable columns={data.columns} rows={data.rows.map((r, i) => ({ ...r, id: r.id ?? i }))} /></div></>
  return <>{tools}{widget.type === 'pie' ? <PieChart rows={data.rows} donut={widget.chart === 'donut'} /> : <Chart type={widget.chart} rows={data.rows} series={[{ key: 'value', name: widget.title || 'Value', color: '#458bc4' }]} />}</>
}

function ShareModal({ report, onDone, onClose }) {
  const { employees, departments } = useLookups()
  const { run } = useToast()
  const [rows, setRows] = useState(report.access.map(({ employee, department, level }) => ({ employee, department, level })))
  const part = (key, options, title) => {
    const chosen = rows.filter((r) => r[key])
    return <div className="mb-4"><h4>{title}</h4><MultiSelect label={title} placeholder="Select" value={chosen.map((r) => r[key])} options={options} onChange={(ids) => setRows([...rows.filter((r) => !r[key]), ...ids.map((x) => chosen.find((r) => r[key] === x) ?? { [key]: x, level: 'Read' })])} />
      {chosen.map((r) => <div className="row-field" key={r[key]}><span className="lbl">{options.find((o) => o.id === r[key])?.name}</span><Select aria-label="Access level" value={r.level} options={asOptions(['Read', 'Write'])} onChange={(level) => setRows(rows.map((x) => (x === r ? { ...x, level } : x)))} /></div>)}</div>
  }
  const save = async () => { if (await run(post(`reports/${report.id}/share/`, { access: rows }), 'Access updated')) { onDone(); onClose() } }
  return <Modal title="Manage Access" onClose={onClose} footer={<><Button kind="light lg" onClick={onClose}>Close</Button><Button kind="lg" onClick={save}>Update</Button></>}>{part('employee', employees, 'Employees Access Management')}{part('department', departments, 'Departments Access Management')}</Modal>
}

export default function DetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { run, fail } = useToast()
  const [report, setReport] = useState(null)
  const [sources, setSources] = useState([])
  const [editing, setEditing] = useState(false)
  const [modal, setModal] = useState(null)
  const [filters, setFilters] = useState({})
  const [reload, bump] = useReducer((n) => n + 1, 0)
  const load = () => get(`reports/${id}/`).then(setReport).catch(fail)
  useEffect(() => { load(); get('reports/sources/').then(setSources).catch(fail) }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!report) return <Spinner />
  const write = report.access_level !== 'Read', owner = report.access_level === 'Owner'
  const save = async (body) => { const r = await run(patch(`reports/${id}/`, body), 'Saved'); if (r) setReport(r) }
  const widgets = report.widgets
  const put = (w) => save({ widgets: widgets.some((x) => x.id === w.id) ? widgets.map((x) => (x.id === w.id ? w : x)) : [...widgets, w] })
  const move = (i, by) => { const next = [...widgets]; [next[i], next[i + by]] = [next[i + by], next[i]]; save({ widgets: next }) }
  const active = (source) => widgets.filter((w) => w.type === 'filter' && w.source === source && filters[w.id]?.value).map((w) => ({ field: w.field, ...filters[w.id] }))
  return (
    <>
      <div className="card-head"><h2 className="page-title"><Link to="/reports">Reports</Link> / {report.name}</h2>
        <div className="flex flex-wrap gap-2"><Button onClick={bump}>Refresh All</Button>{write && <Button kind="amber" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</Button>}{write && <Button onClick={() => setModal('rename')}>Rename</Button>}<Button onClick={() => setModal('copy')}>Duplicate</Button>
          <Button onClick={() => run(post(`reports/${id}/favorite/`, { favorite: !report.is_favorite })).then(load)}>{report.is_favorite ? 'Unfavorite' : 'Favorite'}</Button>{owner && <><Button onClick={() => setModal('share')}>Manage Access</Button><Button kind="red" onClick={() => setModal('delete')}>Delete</Button></>}<Button onClick={() => window.print()}>PDF</Button></div></div>
      <div className="flex flex-wrap" style={{ margin: '0 -8px' }}>
        {widgets.map((w, i) => (
          <div key={w.id} style={{ width: `${w.size}%`, minWidth: 260, padding: '0 8px' }}><div className="card">
            <div className="card-head"><h4>{w.title || (w.type === 'filter' ? sources.find((s) => s.id === w.source)?.fields.find((f) => f.id === w.field)?.name : 'Untitled')}</h4>{editing && <span className="flex gap-1"><Button kind="light" title="Move left" disabled={!i} onClick={() => move(i, -1)}>←</Button><Button kind="light" title="Move right" disabled={i === widgets.length - 1} onClick={() => move(i, 1)}>→</Button><Button kind="light" icon="edit" title="Edit widget" onClick={() => setModal({ widget: w })} /><Button kind="light" className="bad" icon="trash" title="Delete widget" onClick={() => save({ widgets: widgets.filter((x) => x.id !== w.id) })} /></span>}</div>
            {w.type === 'filter' ? <div className="flex gap-2"><FilterValue kind={sources.find((s) => s.id === w.source)?.fields.find((f) => f.id === w.field)?.kind} filter={filters[w.id] ?? {}} onChange={(c) => setFilters({ ...filters, [w.id]: { ...filters[w.id], ...c } })} /></div> : <Widget widget={w} filters={active(w.source)} reload={reload} />}
          </div></div>
        ))}
      </div>
      {!widgets.length && !editing && <p className="card text-center">This report is empty. {write && 'Press Edit to add the first widget.'}</p>}
      {editing && <div className="text-center"><Button kind="green lg" onClick={() => setModal({ widget: null, add: true })}>Add Widget</Button></div>}
      {(modal?.widget || modal?.add) && <WidgetForm widget={modal.widget} sources={sources} onSave={put} onClose={() => setModal(null)} />}
      {modal === 'rename' && <FormModal title="Rename report" initial={{ name: report.name }} onClose={() => setModal(null)} onSubmit={save} fields={[{ name: 'name', label: 'Name', required: true }]} />}
      {modal === 'copy' && <FormModal title="Duplicate report" initial={{ name: `${report.name} (copy)` }} onClose={() => setModal(null)} onSubmit={(d) => post(`reports/${id}/duplicate/`, d).then((r) => navigate(`/reports/${r.id}`))} fields={[{ name: 'name', label: 'Name', required: true }]} />}
      {modal === 'share' && <ShareModal report={report} onDone={load} onClose={() => setModal(null)} />}
      {modal === 'delete' && <ConfirmModal danger confirm="Delete" text={`Delete the report ${report.name}?`} onClose={() => setModal(null)} onConfirm={() => del(`reports/${id}/`).then(() => navigate('/reports'))} />}
    </>
  )
}
