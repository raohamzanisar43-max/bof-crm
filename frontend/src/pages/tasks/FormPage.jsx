import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Input from '../../components/ui/Input'
import { useToast } from '../../components/ui/Toast'
import { get, post, readError } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { validate } from '../../utils/validators'

const ELSEWHERE = { Deposit: '/transactions/new', Withdrawal: '/transactions/new', Transfer: '/transactions/new', Credit: '/transactions/new', Documents: '/documents', Payment: '/clients/center' }

/** CREATE NEW TASK */
export default function FormPage() {
  const lists = useLookups()
  const navigate = useNavigate()
  const { ok } = useToast()
  const [query] = useSearchParams()
  const [v, setV] = useState({ type: 'Internal Public', priority: 'Normal' })
  const [errors, setErrors] = useState({})
  const [accounts, setAccounts] = useState([])
  const preset = query.get('client')
  useEffect(() => { if (preset) get(`clients/${preset}/`).then((c) => setV((x) => ({ ...x, client: { id: c.id, name: c.name } }))) }, [preset])
  const client = v.client?.id
  useEffect(() => { if (client) get('trading-accounts/', { client, limit: 200 }).then((r) => setAccounts(r.results.map((a) => ({ ...a, name: `${a.login} - ${a.platform_name} (${a.currency})` })))); else setAccounts([]) }, [client])
  const moneyTask = ELSEWHERE[v.topic]
  const fields = [
    { name: 'client', label: 'Client', type: 'client', required: true }, { name: 'title', label: 'Title' }, { name: 'topic', label: 'Topic', type: 'select', options: lists.task_topics, required: true, placeholder: 'Select Topic' },
    { name: 'type', label: 'Type', type: 'select', options: lists.task_types, required: true }, { name: 'priority', label: 'Priority', type: 'select', options: lists.task_priorities, required: true }, { name: 'assigned', label: 'Assigned To', type: 'select', options: lists.employees },
    v.topic === 'New Account' && { name: 'account_type', label: 'Account Type', type: 'select', required: true, options: lists.account_types.map((t) => ({ id: t.id, name: `${lists.platforms.find((p) => p.id === t.platform_id)?.name}: ${t.name}` })) },
    v.topic === 'Leverage' && { name: 'account', label: 'Account', type: 'select', options: accounts, required: true }, ['Leverage', 'New Account'].includes(v.topic) && { name: 'leverage', label: 'New Leverage 1:', type: 'number', min: 1, required: v.topic === 'Leverage' },
    v.topic?.startsWith('PAMM') && { name: 'investor_account', label: 'Investor account', type: 'select', required: true, options: accounts.filter((a) => a.platform_kind === 'PAMM') },
    v.topic === 'PAMM Link Request' && { name: 'trader_account', label: 'Trader account ID', type: 'number', required: true },
    v.topic === 'Change Info' && { name: 'field', label: 'Field', type: 'select', required: true, options: ['email', 'phone', 'second_phone', 'address', 'zipcode', 'first_name', 'middle_name', 'last_name'].map((x) => ({ id: x, name: x.replace('_', ' ') })) }, v.topic === 'Change Info' && { name: 'new', label: 'New value', required: true },
    { name: 'note', label: 'Note', type: 'textarea' },
  ].filter(Boolean)
  async function submit(e) {
    e.preventDefault()
    const found = validate(fields, v)
    setErrors(found)
    if (Object.keys(found).length) return
    const payload = Object.fromEntries(['account_type', 'leverage', 'investor_account', 'trader_account', 'field', 'new'].filter((k) => fields.some((f) => f.name === k) && v[k]).map((k) => [k, v[k]]))
    try {
      const task = await post('tasks/', { client, title: v.title || v.topic, topic: v.topic, type: v.type, priority: v.priority, note: v.note ?? '', account: v.topic === 'Leverage' ? v.account : undefined, payload })
      if (v.assigned) await post(`tasks/${task.id}/reassign/`, { assigned_to: v.assigned })
      ok('Task created')
      navigate(`/tasks/center/${task.id}`)
    } catch (error) { const r = readError(error); setErrors({ ...r.fields, _: r.message }) }
  }
  return (
    <>
      <h2 className="page-title">New Task</h2>
      <form className="card" style={{ maxWidth: 640 }} onSubmit={submit} noValidate>
        <h4>Task Information</h4>
        {fields.map((f) => <div className="row-field" key={f.name}><span className="lbl">{f.label}{f.required && <span className="bad"> *</span>}</span><div><Input type={f.type} label={f.label} options={f.options} placeholder={f.placeholder} value={v[f.name]} onChange={(x) => setV({ ...v, [f.name]: x })} />{errors[f.name] && <p className="error">{errors[f.name]}</p>}</div></div>)}
        {moneyTask && <p className="warn my-2">{v.topic} tasks are created together with their request. <Link className="info" to={moneyTask}>Open the right form</Link></p>}
        {errors._ && <p className="error whitespace-pre-line" role="alert">{errors._}</p>}
        <div className="mt-3 text-right"><button type="submit" className="btn btn-lg" disabled={!!moneyTask}>Submit</button></div>
      </form>
    </>
  )
}
