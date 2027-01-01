import { useEffect, useReducer, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import { EditableField, Info } from '../../../components/ui/Input'
import { ConfirmModal, FormModal } from '../../../components/ui/Modal'
import { SimpleTable } from '../../../components/ui/Table'
import { useToast } from '../../../components/ui/Toast'
import { get, post } from '../../../utils/api'
import { useAuth, useLookups } from '../../../utils/AuthContext'
import { asOptions } from '../../../utils/constants'
import { money, na, yesNo } from '../../../utils/formatters'

export const TOTAL_COLUMNS = [['currency', 'CURRENCY'], ['balance', 'TOTAL BALANCE', money], ['equity', 'TOTAL EQUITY', money], ['floating_pl', 'TOTAL FLOATING PL', money], ['credit', 'TOTAL CREDIT', money], ['deposits', 'TOTAL DEPOSIT', money], ['withdrawals', 'TOTAL WITHDRAWALS', money]]

function Timeline({ client, reload }) {
  const [rows, setRows] = useState([])
  const [count, setCount] = useState(0)
  useEffect(() => { get('activity-logs/', { client: client.id, limit: 30 }).then((r) => { setRows(r.results); setCount(r.count) }).catch(() => {}) }, [client.id, reload])
  const more = () => get('activity-logs/', { client: client.id, limit: 30, offset: rows.length }).then((r) => setRows([...rows, ...r.results]))
  return (
    <div className="card"><h4>TIMELINE</h4>
      <ol style={{ maxHeight: 420, overflowY: 'auto', borderLeft: '2px solid #dde3e7', paddingLeft: 14 }}>{rows.map((r) => <li key={r.id} className="mb-3"><b>{r.created_at}</b><br /><small>By {r.created_by_name}</small><p>{r.note}</p></li>)}</ol>
      {rows.length < count && <Button kind="light" onClick={more}>Load More</Button>}
    </div>
  )
}

export default function ProfileTab({ client: c, save, setClient, reload }) {
  const lists = useLookups()
  const { can, user } = useAuth()
  const { run, ok } = useToast()
  const navigate = useNavigate()
  const [totals, setTotals] = useState([])
  const [kyc, setKyc] = useState([])
  const [extra, setExtra] = useState({ documents: [], comments: [], reminders: [], mails: [], ibs: [], campaigns: [], cities: [], rcities: [] })
  const [confirm, setConfirm] = useState(null)
  const [password, setPassword] = useState(false)
  const [comment, setComment] = useState('')
  const [stamp, bump] = useReducer((n) => n + 1, 0)

  useEffect(() => {
    const quiet = (p, key, pick = (r) => r.results) => p.then((r) => setExtra((e) => ({ ...e, [key]: pick(r) }))).catch(() => {})
    get(`clients/${c.id}/totals/`).then(setTotals).catch(() => {})
    get(`clients/${c.id}/kyc/`).then(setKyc).catch(() => {})
    if (can('Document')) quiet(get('documents/', { client: c.id, tab: 'approved', limit: 5 }), 'documents')
    quiet(get('comments/', { client: c.id, limit: 3 }), 'comments')
    quiet(get('reminders/', { client: c.id, limit: 50, ordering: '-remind_at' }), 'reminders')
    quiet(get('communications/', { client: c.id, limit: 1 }), 'mails')
    if (can('IB Details Card')) quiet(get('ibs/options/'), 'ibs', (r) => r.filter((x) => x.id !== c.id))
    if (can('Campaigns')) quiet(get('campaigns/', { limit: 500 }), 'campaigns')
  }, [c.id, stamp, can])
  useEffect(() => { if (c.country) get('cities/', { country: c.country, limit: 500 }).then((r) => setExtra((e) => ({ ...e, cities: r.results }))) }, [c.country])
  useEffect(() => { if (c.r_country) get('cities/', { country: c.r_country, limit: 500 }).then((r) => setExtra((e) => ({ ...e, rcities: r.results }))) }, [c.r_country])

  const act = async (action, body, message) => { const r = await run(post(`clients/${c.id}/${action}/`, body), message); if (r?.id === c.id) setClient(r); bump(); return r }
  const write = can('Client Portal Credentials', 2)
  const F = (name, label, type, options, readOnly) => <EditableField key={name} label={label} type={type} options={options} value={c[name]} readOnly={readOnly ?? !write} onSave={async (v) => { const r = await save(name)(v); if (r) bump(); return r }} />
  const phone = (name, label) => <div className="row-field" key={name}><span className="lbl">{label}</span><div className="val"><EditablePhone client={c} name={name} write={write} save={save} /></div></div>
  const pending = extra.reminders.find((r) => r.status === 'Pending')
  const last = extra.reminders.find((r) => r.status !== 'Pending')
  const sales = lists.lookups.filter((l) => l.kind === 'sales_status')
  const openPortal = async () => { const r = await run(post(`clients/${c.id}/portal/`)); if (r) window.open(r.url, '_blank', 'noopener') }
  const addComment = async () => { if (await run(post('comments/', { client: c.id, text: comment }), 'Comment added')) { setComment(''); bump() } }

  return (
    <>
      {c.deleted && <p className="banner" style={{ background: '#d57171' }}>This profile is deleted</p>}
      {c.disabled && <p className="banner" style={{ background: '#d57171' }}>This profile is disabled</p>}
      {c.is_test_profile && <p className="banner" style={{ background: '#e2ab3b' }}>This is a Test Profile</p>}
      <p className="banner" style={{ background: c.verified ? '#4fc55b' : '#d57171' }}>{c.verified ? 'Profile is Verified.' : 'Profile is not Verified.'}</p>
      <div className="card"><SimpleTable columns={TOTAL_COLUMNS} rows={totals.map((t) => ({ ...t, id: t.currency }))} /></div>
      <div className="cards-2">
        <div>
          <h3 className="page-title">Client Data</h3>
          <div className="card"><h4>PERSONAL INFORMATION</h4><Info label="Client ID">{c.id}</Info>{F('first_name', 'First Name')}{F('middle_name', 'Middle Name')}{F('last_name', 'Last Name')}{F('country', 'Country', 'select', lists.countries)}{F('city', 'City', 'select', extra.cities)}
            {F('language', 'Language', 'select', lists.languages)}{F('time_zone', 'Time Zone', 'select', asOptions(lists.time_zones))}{F('company_info', 'Company')}{F('category', 'Category', 'select', asOptions(['Individual', 'Corporate']))}</div>
          <div className="card"><h4>CONTACT INFORMATION</h4>{F('email', 'Email', 'email', undefined, !can('Edit Client Email'))}{F('second_email', '2nd Email', 'email')}{phone('phone', 'Phone')}{phone('second_phone', '2nd Phone')}{F('telegram_id', 'Telegram ID')}{F('promo_code', 'Promo Code')}
            {F('preferred_time_of_day', 'Preferred Time of Day')}{F('skype', 'Skype')}{F('preferred_contact_method', 'Preferred Contact Method')}</div>
          <div className="card"><h4>CLIENT PORTAL ACCESS</h4><Info label="Portal Access" className={c.portal_access ? 'ok' : 'bad'}>{yesNo(c.portal_access)}</Info><Info label="Username">{c.email}</Info>
            <div className="row-field"><span className="lbl">Password</span><div className="val">••••••••{can('Client Portal Access Reset') && <><Button kind="light" icon="edit" title="Change portal password" onClick={() => setPassword(true)} /><Button kind="amber" onClick={() => setConfirm({ text: 'A new portal password is created and emailed to the client.', go: () => act('portal_password', {}, 'Password reset') })}>Reset</Button></>}</div></div>
            <Info label="2nd Factor Authentication Enabled">{yesNo(c.portal_2fa_enabled)}</Info></div>
          <div className="card"><h4>RESIDENTIAL INFORMATION</h4>{F('r_country', 'Country', 'select', lists.countries)}{F('r_city', 'City', 'select', extra.rcities)}{F('address', 'Address')}{F('zipcode', 'zipcode')}</div>
          <Timeline client={c} reload={stamp} />
        </div>
        <div>
          <h3 className="page-title">Internal Data</h3>
          <div className="card"><h4>ACTION BAR</h4><div className="flex flex-wrap gap-2">
            {can('Send Welcome Email') && <Button onClick={() => act('welcome', {}, 'Welcome email sent')}>SEND WELCOME EMAIL</Button>}
            {can('CC: Profile: View Client Portal Button') && <Button onClick={openPortal}>VIEW CLIENT PORTAL</Button>}
            {write && <Button kind="amber" onClick={() => setConfirm({ text: c.wallet_enabled ? 'Hide the wallet of this client?' : 'Enable the wallet of this client?', go: () => save('wallet_enabled')(!c.wallet_enabled) })}>{c.wallet_enabled ? 'DELETE WALLET' : 'CREATE WALLET'}</Button>}
            {write && !c.deleted && <Button kind="red" onClick={() => setConfirm({ danger: true, text: `Delete client ${c.name}? You can restore the profile later.`, go: async () => { await post('clients/bulk/', { ids: [c.id], action: 'delete' }); ok('Client deleted'); reload() } })}>DELETE CLIENT</Button>}
            {write && c.deleted && <Button kind="green" onClick={() => act('restore', {}, 'Client restored')}>RESTORE CLIENT</Button>}
            {user.is_superuser && c.deleted && <Button kind="red" onClick={() => setConfirm({ danger: true, typed: String(c.id), text: 'This permanently removes the client and cannot be undone.', go: async () => { await post(`clients/${c.id}/remove/`); navigate('/clients') } })}>REMOVE FROM CRM</Button>}
            {can('Disable Client') && <Button kind={c.disabled ? 'green' : 'red'} onClick={() => act('disable', { disabled: !c.disabled }, c.disabled ? 'Client enabled' : 'Client disabled')}>{c.disabled ? 'ENABLE CLIENT' : 'DISABLE CLIENT'}</Button>}
            {c.state === 'Lead' && can('Convert Lead To Client') && <Button kind="green" onClick={() => act('convert', {}, 'Lead converted')}>CONVERT TO CLIENT</Button>}
          </div></div>
          <div className="card"><h4>CLIENT SETTINGS</h4>{F('manager', 'Sales Manager', 'select', lists.employees, !can('Edit Sales Manager'))}{F('is_test_profile', 'Test Profile', 'bool')}{F('max_allowed_tasks', 'Max Allowed Tasks', 'number')}
            <Info label="State">{c.state}</Info><Info label="Created">{c.created_at} / {c.creation_method}</Info><Info label="Assigned On">{c.assigned_on}</Info></div>
          <div className="card"><h4>CLIENT JOURNEY</h4><Info label="Client Status">{c.client_status}</Info><Info label="Converted on">{c.converted_on}</Info><Info label="Verified on">{c.verified_on}</Info><Info label="Funded on - First Deposit">{c.first_deposit_at && `${c.first_deposit_at} (${money(c.first_deposit_amount)} ${c.first_deposit_currency})`}</Info>
            <Info label="First login">{c.first_login}</Info><Info label="Last login">{c.last_login}</Info><Info label="Last trade closed">{c.last_trade_closed}</Info></div>
          <div className="card"><h4>LEAD JOURNEY</h4>{F('lead_status', 'Lead Status', 'select', lists.lead_statuses)}<Info label="Has Pending Reminder">{yesNo(!!pending)}</Info>{pending && <><Info label="Reminder To">{pending.remind_to_name}</Info><Info label="Reminder By">{pending.created_by_name}</Info><Info label="Date & Time">{pending.remind_at}</Info><Info label="Note">{pending.note}</Info></>}
            <Info label="Last Reminder:">{last ? `${last.remind_at} ${last.outcome_status_name}` : 'None'}</Info></div>
          <div className="card"><h4>CORPORATE INFORMATION</h4>{F('subsidiary', 'Subsidiary')}{F('client_type', 'Client Type', 'select', asOptions(['IB', 'Whitelabel', 'Individual']))}</div>
          <div className="card"><h4>INTERNAL MANAGEMENT</h4><Info label="Client Status">{c.client_status}</Info>{F('sales_status', 'Sales Status', 'select', sales)}<Info label="Status Set By">{c.sales_status_by}</Info><Info label="Status Set On">{c.sales_status_set_on}</Info>{F('is_trader', 'Is Trader', 'bool')}</div>
          <div className="card"><div className="card-head"><h4 className={c.verified ? 'ok' : 'bad'}>{c.verified ? 'ACCOUNT IS VERIFIED' : 'ACCOUNT IS NOT VERIFIED'}</h4>
            {can('Manual Verification') && <Button kind={c.verified ? 'red' : 'green'} onClick={() => act('verify', { verified: !c.verified }, 'Saved')}>{c.verified ? 'DISABLE MANUAL VERIFICATION' : 'MANUALLY VERIFY'}</Button>}</div>
            {F('kyc_rule', 'KYC Rule', 'select', lists.kyc_rules, !can('Update Client KYC Rule'))}{kyc.map((k) => <Info key={k.name} label={k.name} className={k.ok ? 'ok' : 'bad'}>{k.status}</Info>)}
            {c.verified && <><Info label="VERIFIED BY">{c.verified_by_name}</Info><Info label="VERIFICATION DATE">{c.verified_on}</Info><Info label="VERIFICATION METHOD">{c.verification_method}</Info></>}</div>
          {can('Document') && <div className="card"><div className="card-head"><h4>ACCEPTED DOCUMENTS</h4><Button onClick={() => navigate(`?tab=documents`)}>See All</Button></div>{extra.documents.map((d) => <Info key={d.id} label={d.type_name}>{d.created_at} <a className="info" href={d.file} target="_blank" rel="noreferrer">View</a></Info>)}{!extra.documents.length && <p>None</p>}</div>}
          <div className="card"><h4>TAGS</h4>{F('tags', 'Tags', 'multi', lists.tags)}</div>
          <div className="card"><h4>SPECIAL VARIABLES</h4>{F('dttuk', 'DTTUK', 'bool')}{F('pamm_split', 'Pamm Split', 'bool', [{ id: true, name: 'Enabled' }, { id: false, name: 'Disabled' }])}{F('ib_partner', 'Broker Partner', 'bool')}{F('expert_trader', 'Expert Trader', 'bool', undefined, !can('Trader Experts'))}{F('experts_follower', 'Experts Follower', 'bool', undefined, !can('Trader Follower'))}</div>
          <div className="card"><h4>LATEST COMMUNICATION</h4>{extra.mails[0] ? <Info label={extra.mails[0].subject}>{extra.mails[0].created_at}</Info> : <p>None</p>}</div>
          {can('IB Details Card') && <div className="card"><div className="card-head"><h4>IB DETAILS</h4>{can('IB Details Card', 2) && <Button kind={c.is_ib ? 'red' : 'green'} onClick={() => setConfirm({ danger: c.is_ib, text: c.is_ib ? 'Remove the IB role and the campaign?' : 'Set this client as IB on the default campaign?', go: () => act('set_ib', { is_ib: !c.is_ib }, 'Saved') })}>{c.is_ib ? 'REMOVE IB' : 'SET AS IB'}</Button>}</div>
            <Info label="Is IB">{yesNo(c.is_ib)}</Info>{F('ib_parent', 'Is Referred By IB', 'select', extra.ibs, !can('IB Details Card', 2))}{c.is_ib && F('ib_campaign', 'Campaign', 'select', extra.campaigns, !can('IB Details Card', 2))}{c.is_ib && <><Info label="Active Links">{c.ib_stats.active_links}</Info><Info label="Total Referrals">{c.ib_stats.referrals}</Info><Info label="Referrals This Month">{c.ib_stats.referrals_month}</Info></>}{F('ib_reporting', 'IB Reporting', 'bool', undefined, !can('Enable Reporting'))}{F('ib_can_request', 'Can Request IB', 'bool')}</div>}
          {can('Enable PAMM Trader') && <div className="card"><h4>PAMM</h4>{F('is_pamm_trader', 'PAMM Trader', 'bool', undefined, !can('Enable PAMM Trader', 1))}{c.is_pamm_trader && <>{F('pamm_campaign', 'PAMM Campaign')}{F('performance_fee', 'Performance Fees %', 'number')}</>}</div>}
          <div className="card"><div className="card-head"><h4>COMMENTS</h4><Button onClick={() => navigate('?tab=comments')}>See All</Button></div>
            {can('Comments New') && <><textarea className="field" rows={2} aria-label="New comment" value={comment} onChange={(e) => setComment(e.target.value)} /><Button disabled={!comment.trim()} onClick={addComment}>Submit</Button></>}
            {extra.comments.map((x) => <p key={x.id} className="mt-2"><b>{x.created_by_name}</b> <small>{x.created_at}</small><br />{x.text}</p>)}</div>
        </div>
      </div>
      {confirm && <ConfirmModal {...confirm} onConfirm={confirm.go} onClose={() => setConfirm(null)} />}
      {password && <FormModal title="Change portal password" submit="Save" onClose={() => setPassword(false)} onSubmit={(d) => post(`clients/${c.id}/portal_password/`, d).then(() => ok('Password changed and emailed to the client'))} fields={[{ name: 'password', label: 'New password', type: 'password', required: true }]} />}
    </>
  )
}

function EditablePhone({ client, name, write, save }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const value = client[name]
  if (!editing) return <>{value ? <a className="info" href={`tel:${value.replace(/[^+\d]/g, '')}`}>{value}</a> : na(value)}{write && <Button kind="light" icon="edit" title={`Edit ${name}`} onClick={() => { setDraft(value); setEditing(true) }} />}</>
  return <><input className="field" aria-label={name} value={draft} onChange={(e) => setDraft(e.target.value)} /><Button kind="green" onClick={async () => { if (await save(name)(draft)) setEditing(false) }}>SAVE</Button><Button kind="red" onClick={() => setEditing(false)}>CANCEL</Button></>
}
