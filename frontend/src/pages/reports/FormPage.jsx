import { useState } from 'react'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'
import Modal from '../../components/ui/Modal'
import { asOptions } from '../../utils/constants'

const TYPES = [{ id: 'table', name: 'Table' }, { id: 'chart', name: 'Chart - Graph' }, { id: 'pie', name: 'Pie Chart - Layered Pie' }, { id: 'card', name: 'Card' }, { id: 'filter', name: 'Filter' }]
const SIZES = [100, 75, 67, 50, 33, 25].map((x) => ({ id: x, name: `${x}% Width` }))
export const OPERATORS = { text: ['=', 'contains', 'starts', 'ends'], number: ['=', '>', '>=', '<', '<='], date: ['='], boolean: ['='] }

/** Widget builder: data source, type, size, columns or mapping, filters. */
export default function WidgetForm({ widget, sources, onSave, onClose }) {
  const [w, setW] = useState(widget ?? { type: null, source: null, size: 100, title: '', columns: [], filters: [], chart: 'bar', aggregate: 'count', period: 'Monthly', limit: 100 })
  const set = (key) => (v) => setW((old) => ({ ...old, [key]: v, ...(key === 'source' && { columns: [], filters: [], group: null, value: null, sort: null }) }))
  const fields = sources.find((s) => s.id === w.source)?.fields ?? []
  const row = (key, label, type, options, placeholder) => <div className="row-field" key={key}><span className="lbl">{label}</span><Input type={type} label={label} options={options} placeholder={placeholder} value={w[key]} onChange={set(key)} /></div>
  const grouped = ['chart', 'pie'].includes(w.type)
  const numbers = fields.filter((f) => f.kind === 'number')
  const valid = w.type && w.source && (w.type !== 'table' || w.columns.length) && (!grouped || w.group) && (w.type !== 'filter' || w.field) && (!(grouped || w.type === 'card') || w.aggregate === 'count' || w.value)
  const editFilter = (i, change) => set('filters')(w.filters.map((f, n) => (n === i ? { ...f, ...change } : f)))
  return (
    <Modal wide title={widget ? 'Edit Widget' : 'Add Widget'} onClose={onClose} footer={<><Button kind="red lg" onClick={onClose}>Cancel</Button><Button kind="green lg" disabled={!valid} onClick={() => { onSave({ ...w, id: w.id ?? crypto.randomUUID() }); onClose() }}>{widget ? 'Edit' : 'Add'}</Button></>}>
      <h4>Data Settings</h4>{row('source', 'Data Source', 'select', sources)}
      <h4 className="mt-4">Widget Settings</h4>{row('type', 'Type', 'select', TYPES, 'Select Type')}{row('size', 'Size', 'select', SIZES)}{row('title', 'Title')}
      {w.type === 'table' && <>{row('columns', 'Columns', 'multi', fields, 'Select')}{row('sort', 'Sort by', 'select', fields.flatMap((f) => [{ id: f.id, name: `${f.name} (Asc)` }, { id: `-${f.id}`, name: `${f.name} (Desc)` }]), 'Newest first')}{row('limit', 'Rows', 'number')}</>}
      {(grouped || w.type === 'card') && <>{row('aggregate', 'Calculation', 'select', asOptions(['count', 'sum', 'avg', 'min', 'max']))}{w.aggregate !== 'count' && row('value', 'Value (Y-Axis)', 'select', numbers)}</>}
      {grouped && <>{row('group', w.type === 'pie' ? 'Slicing' : 'X-Axis', 'select', fields)}{fields.find((f) => f.id === w.group)?.kind === 'date' && row('period', 'Time Grouping', 'select', asOptions(['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly']))}{row('chart', 'Chart style', 'select', w.type === 'pie' ? asOptions(['pie', 'donut']) : asOptions(['bar', 'line', 'area']))}</>}
      {w.type === 'filter' && row('field', 'Filter field', 'select', fields)}
      {w.type && w.type !== 'filter' && w.source && <><div className="card-head mt-4"><h4>Filters</h4><Button onClick={() => set('filters')([...w.filters, { field: fields[0].id, op: '=', value: '' }])}>Add filter</Button></div>
        {w.filters.map((f, i) => { const kind = fields.find((x) => x.id === f.field)?.kind; return <div className="mb-2 flex gap-2" key={i}><Input type="select" label="Field" options={fields} value={f.field} onChange={(v) => editFilter(i, { field: v, op: '=', value: '' })} /><FilterValue kind={kind} filter={f} onChange={(c) => editFilter(i, c)} /><Button kind="red" title="Remove filter" onClick={() => set('filters')(w.filters.filter((_, n) => n !== i))}>×</Button></div> })}</>}
    </Modal>
  )
}

const PERIODS = ['All Time', 'Current Day', 'Last 7 Days', 'Last 31 Days', 'Last 365 Days', 'This Week', 'Last Week', 'This Month', 'Last Month', 'This Year', 'Last Year']

export function FilterValue({ kind, filter, onChange }) {
  if (kind === 'date') return <Input type="select" label="Period" options={asOptions(PERIODS)} value={filter.value || 'All Time'} onChange={(value) => onChange({ value })} />
  if (kind === 'boolean') return <Input type="select" label="Value" placeholder="All" options={asOptions(['Yes', 'No'])} value={filter.value} onChange={(value) => onChange({ value })} />
  return <><Input type="select" label="Operator" options={asOptions(OPERATORS[kind] ?? ['='])} value={filter.op ?? '='} onChange={(op) => onChange({ op })} /><Input type={kind === 'number' ? 'number' : 'text'} label="Value" value={filter.value} onChange={(value) => onChange({ value })} /></>
}
