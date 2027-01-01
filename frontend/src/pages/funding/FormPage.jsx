import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Input from '../../components/ui/Input'
import { useToast } from '../../components/ui/Toast'
import { get, post, readError } from '../../utils/api'
import { useLookups } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'
import { validate } from '../../utils/validators'

const KINDS = [{ id: 'deposit', name: 'Deposit' }, { id: 'withdrawal', name: 'Withdrawal' }, { id: 'transfer', name: 'Transfer' }, { id: 'credit', name: 'Credit' }]
const name = (a) => `${a.login} | ${a.platform_name} | ${a.type_name} | ${money(a.available)} ${a.currency}`

/** Used by the New Transaction page and by the Funding tab of a client. */
export function TransactionForm({ client: fixed, onDone }) {
  const { transaction_types: types, document_types: documents } = useLookups()
  const { ok } = useToast()
  const [v, setV] = useState({ client: fixed ? { id: fixed.id, name: fixed.name } : null, kind: 'deposit', notify_client: true })
  const [accounts, setAccounts] = useState([])
  const [others, setOthers] = useState([])
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const load = (client, save) => (client ? get('trading-accounts/', { client, is_demo: false, limit: 200 }).then((r) => save(r.results.filter((a) => a.enabled).map((a) => ({ ...a, name: name(a) })))) : save([]))
  const clientId = v.client?.id, toClient = v.to_client?.id
  useEffect(() => { load(clientId, setAccounts) }, [clientId])
  useEffect(() => { load(toClient, setOthers) }, [toClient])
  const set = (key) => (x) => setV((old) => ({ ...old, [key]: x, ...(key === 'client' && { from_account: null, to_account: null }), ...(key === 'kind' && { type: null, method: null, from_account: null, to_account: null, to_client: null }), ...(key === 'type' && { to_client: null, to_account: null }) }))

  const byLogin = async (login) => { // "Account number" finds the client for you
    setV((old) => ({ ...old, login }))
    if (!login) return
    const r = await get('trading-accounts/', { search: login, linked: 1, limit: 20 }).catch(() => null)
    const hit = r?.results.find((a) => a.login === String(login))
    if (hit) setV((old) => ({ ...old, client: { id: hit.client, name: hit.client_name }, ...(old.kind === 'deposit' || old.kind === 'credit' ? { to_account: hit.id } : { from_account: hit.id }) }))
  }

  const subtypes = types.filter((t) => t.kind === v.kind)
  const type = types.find((t) => t.id === v.type)
  const other = type?.name === 'Transfer to Other Client'
  const methods = documents.filter((d) => d.form_type === 'payment' && (d.used_as === 'Both' || d.used_as === (v.kind === 'deposit' ? 'Deposit' : 'Withdrawal')))
  const source = accounts.find((a) => a.id === v.from_account), target = (other ? others : accounts).find((a) => a.id === v.to_account)
  const convert = source && target && source.currency !== target.currency
  const fields = [
    !fixed && { name: 'login', label: 'Account number', type: 'number', onChange: byLogin }, !fixed && { name: 'client', label: 'Client Name', type: 'client', required: true },
    { name: 'kind', label: 'Transaction Type', type: 'select', options: KINDS, required: true }, { name: 'notify_client', label: 'Notify Client', type: 'checkbox', after: 'Send an email to the client' },
    { name: 'type', label: 'Transaction Sub-Type', type: 'select', options: subtypes, required: true },
    v.kind === 'deposit' && { name: 'method', label: 'Deposit From', type: 'select', options: methods, required: true }, ['withdrawal', 'transfer'].includes(v.kind) && { name: 'from_account', label: 'From Account', type: 'select', options: accounts, required: true },
    v.kind === 'withdrawal' && { name: 'method', label: 'Withdraw To', type: 'select', options: methods, required: true }, other && { name: 'to_client', label: 'To Client', type: 'client', required: true },
    ['deposit', 'transfer', 'credit'].includes(v.kind) && { name: 'to_account', label: 'To Account', type: 'select', options: (other ? others : accounts).filter((a) => a.id !== v.from_account), required: true },
    { name: 'amount_requested', label: `Amount${source ?? target ? ` (${(source ?? target).currency})` : ''}`, type: 'number', min: 0.01, required: true }, convert && { name: 'amount_processed', label: `Amount received (${target.currency})`, type: 'number', min: 0.01, required: true },
    ['deposit', 'withdrawal'].includes(v.kind) && { name: 'tx_id', label: 'TX ID' }, v.kind === 'deposit' && { name: 'transfer_copy', label: 'Transfer copy', type: 'file', accept: '.jpg,.jpeg,.png,.pdf' }, { name: 'note', label: 'CRM Note' }, { name: 'platform_note', label: 'Platform Note' },
  ].filter(Boolean)

  async function submit(e) {
    e.preventDefault()
    const found = validate(fields, v)
    setErrors(found)
    if (Object.keys(found).length) return
    const form = new FormData()
    const body = { client: clientId, ...Object.fromEntries(fields.filter((f) => !['login', 'client', 'kind'].includes(f.name)).map((f) => [f.name, f.name === 'to_client' ? toClient : v[f.name]])) }
    Object.entries(body).forEach(([k, x]) => x !== null && x !== undefined && x !== '' && form.append(k, x))
    setBusy(true)
    try { const r = await post('transactions/', form); ok(`Request created. Task #${r.task} is waiting for approval.`); onDone(r) } catch (error) { const r = readError(error); setErrors({ ...r.fields, _: r.message }) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} noValidate>
      {fields.map((f) => <div className="row-field" key={f.name}><span className="lbl">{f.label}{f.required && <span className="bad"> *</span>}</span><div><Input type={f.type} label={f.label} options={f.options} accept={f.accept} value={v[f.name]} onChange={f.onChange ?? set(f.name)} /> {f.after}{errors[f.name] && <p className="error">{errors[f.name]}</p>}</div></div>)}
      {errors._ && <p className="error whitespace-pre-line" role="alert">{errors._}</p>}
      <div className="mt-3 text-right"><button type="submit" className="btn btn-lg" disabled={busy}>{busy ? 'Loading...' : 'Submit'}</button></div>
    </form>
  )
}

export default function FormPage() {
  const navigate = useNavigate()
  return <><h2 className="page-title">New Transaction</h2><div className="card" style={{ maxWidth: 560 }}><h4 className="mb-3">Add New Transaction</h4><TransactionForm onDone={(r) => navigate(`/tasks/center/${r.task}`)} /></div></>
}
