import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button'
import { EditableField } from '../../components/ui/Input'
import Modal, { FormModal } from '../../components/ui/Modal'
import Spinner from '../../components/ui/Spinner'
import Tabs from '../../components/ui/Tabs'
import { useToast } from '../../components/ui/Toast'
import { get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'
import { asOptions } from '../../utils/constants'
import { statusClass } from '../../utils/formatters'
import Crud from './Crud'

const TABS = [['company', 'Company'], ['payments', 'Payment Methods'], ['access', 'Access'], ['recaptcha', 'ReCAPTCHA'], ['portal', 'Portal'], ['emails', 'Email Templates'], ['geo', 'Geo - Locations'], ['markup', 'Markup'], ['kyc', 'KYC']]
const ACTIVE = asOptions(['Active', 'Inactive']), ON = [{ id: true, name: 'Enabled' }, { id: false, name: 'Disabled' }]
const STATUS = ['status', 'Status', (v) => <b className={statusClass(v)}>{v}</b>]
// title, subtitle, [[key, label, type, options]]
const SECTIONS = {
  company: [
    ['Basic Information', '', [['company_name', 'Name:']]], ['Session', "Settings related to employees' sessions", [['session_life_time', 'Timeout (Sec)', 'number'], ['session_check_interval', 'Timeout Check (Sec)', 'number']]],
    ['Automated Reports', 'Note: If you need to specify more than one email address, please separate them with commas.', [['rebate_issues_email', 'Rebates Issues', 'textarea'], ['pamm_split_notification_to', 'PSplit Notification', 'textarea'], ['ops_issues_email', 'Operations Issues', 'textarea']]], ['Tasks', 'Settings related to tasks', [['max_allowed_pending_tasks', 'Max allowed Pending', 'number']]],
  ],
  access: [
    ['Verification Before Registration', '', [['verification_before_reg_enabled', 'Enabled:', 'select', ACTIVE], ['registration_verification_time', 'Resent Code Limit Time (Sec):', 'number'], ['registration_verification_attempts', 'Resend Code Limit Attempts:', 'number'], ['registration_verification_disable_link', 'Click to verify disable after (Sec):', 'number']]],
  ],
  recaptcha: [
    ['Keys', '', [['recaptcha_public_key', 'Public Key'], ['recaptcha_private_key', 'Private Key', 'password']]], ['Status', '', [['recaptcha_global_status', 'Global Status', 'select', ACTIVE], ['recaptcha_portal_status', 'Portal Status', 'select', ACTIVE], ['recaptcha_crm_status', 'CRM Status', 'select', ACTIVE]]],
    ['Portal Settings', '', [['recaptcha_portal_registration_status', 'Registration Page', 'select', ACTIVE], ['recaptcha_portal_reset_password_status', 'Reset Password Page', 'select', ACTIVE], ['recaptcha_portal_login_status', 'Login', 'select', ACTIVE], ['recaptcha_portal_attempts', 'Enable After', 'number'], ['recaptcha_portal_login_interval', 'Interval', 'number'], ['recaptcha_portal_reset', 'Reset After', 'number']]],
    ['CRM Settings', '', [['recaptcha_crm_reset_password_status', 'Reset Password Page', 'select', ACTIVE], ['recaptcha_crm_login_status', 'Login', 'select', ACTIVE], ['recaptcha_crm_attempts', 'Enable After', 'number'], ['recaptcha_crm_login_interval', 'Interval', 'number'], ['recaptcha_crm_reset', 'Reset After', 'number']]],
  ],
  portal: [
    ['Others', '', [['reg_default_language', 'Default registration language', 'select', asOptions(['ar', 'en', 'es'])]]], ['Portal Password Requirements', '', [['length', 'Length:'], ['small', 'Small Letters:'], ['capital', 'Capital Letters:'], ['special', 'Special Characters'], ['numbers', 'Numbers']].map(([k, l]) => [`portal_password_requirements_${k}`, l, 'number'])],
    ['Portal Hide Create Account Columns', '', [['min_deposit', 'Min Deposit'], ['commission', 'Commission'], ['spread', 'Spread'], ['leverage', 'Leverage'], ['contract_size', 'Contract Size']].map(([k, l]) => [`hide_${k}_portal`, l, 'bool'])],
  ],
  chat: [['Chat Configuration', 'Replace the Group ID inside the script with the text {group_id}, so it can work on whitelabels.', [['chat_name_txt', 'Name:'], ['chat_script', 'Script:', 'textarea'], ['chat_grp_id', 'Group ID:'], ['chat_language', 'Language:', 'select', 'languages'], ['chat_country', 'Country:', 'select', 'countries'], ['chat_enabled_btn', 'Enable On All WLs:', 'bool']]]],
}
const IMAGES = [
  [1, 'Logo with name:', 'W:240px H:60px - PNG format - Max 200kb, Usage: for crm navigation big logo'], [2, 'Logo icon only:', 'W:55px H:60px - PNG format - Max 200kb, Usage: for crm navigation small logo'], [3, 'Logo with name:', 'W:600px H:200px - PNG format - Max 200kb, Usage: for logo in email Signature'],
  [4, 'Logo with name:', 'W:280px H:100px - JPG format - Max 200kb, Usage: Export application logo'], [5, 'Logo with name:', 'W:600px H:200px - PNG format - Max 200kb, Usage: for Login Pages and email header'], [6, 'Logo Icon:', 'W:600px H:200px - PNG format - Max 200kb, Usage: for browser Icon'],
  [7, 'Logo with name (Dark Mode):', "W:280px H:100px - PNG format - Max 200kb, Usage: portal login page in dark mode. Optional"], [8, 'Background Image (portal sign-in pages):', 'Rectangular, min 800px on the shorter side, JPG or PNG, Max 2MB'],
]

export default function ConfigPage() {
  const lists = useLookups()
  const { can, reload: reloadLookups } = useAuth()
  const { run } = useToast()
  const [tab, setTab] = useState('company')
  const [s, setS] = useState(null)
  const [languages, setLanguages] = useState([])
  const [images, setImages] = useState([])
  const [preview, setPreview] = useState(null)
  const [emailTab, setEmailTab] = useState('types')
  const [geo, setGeo] = useState('regions')
  const [draft, setDraft] = useState(null) // unsaved changes of the registration form
  const write = can('Config', 2)
  const loadImages = () => get('company-images/').then((r) => setImages(r.results))
  useEffect(() => { get('settings/').then(setS); get('languages/').then((r) => setLanguages(r.results)); loadImages() }, [])
  if (!s) return <Spinner />
  const save = (key) => async (v) => { const r = await run(patch('settings/', { [key]: v }), 'Saved'); if (r) setS(r); return r }
  const row = ([key, label, type, options]) => <EditableField key={key} label={label} type={type} value={s[key]} display={type === 'password' ? s[key] || '' : undefined} options={type === 'bool' ? ON : typeof options === 'string' ? lists[options] : options} readOnly={!write} onSave={save(key)} />
  const cards = (name) => <div className="cards-2">{SECTIONS[name].map(([title, note, rows]) => <div className="card" key={title}><h4>{title}</h4>{note && <p>{note}</p>}{rows.map(row)}</div>)}</div>
  const upload = async (slot, file) => { if (!file) return; const form = new FormData(); form.append('slot', slot); form.append('file', file); if (await run(post('company-images/', form), 'Image saved')) { loadImages(); reloadLookups() } }
  const countries = lists.countries
  return (
    <>
      <h2 className="page-title" style={{ textTransform: 'none' }}>Configuration</h2>
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {SECTIONS[tab] && cards(tab)}
      {tab === 'company' && <>
        <div className="cards-2">
          <div className="card"><h4>Languages (Clients)</h4>{languages.map((l) => <EditableField key={l.id} label={l.full_name} type="bool" options={ON} value={l.enabled} readOnly={!write} onSave={async (v) => { const r = await run(patch(`languages/${l.id}/`, { enabled: v }), 'Saved'); if (r) setLanguages(languages.map((x) => (x.id === l.id ? r : x))); return r }} />)}</div>
        </div>
        <div className="card"><h4>All Required Images</h4><p>All the images are required to proceed with the crm setup process</p><div className="cards-2">{IMAGES.map(([slot, label, note]) => { const image = images.find((i) => i.slot === slot); return <div className="row-field" key={slot}><span className="lbl">{label}<span className="block text-xs font-normal">Requirements: {note}</span></span><div className="val">{write && <input type="file" accept="image/png,image/jpeg" aria-label={`${label} ${slot}`} onChange={(e) => upload(slot, e.target.files[0])} />}{image && <Button onClick={() => setPreview(image.file)}>Preview</Button>}</div></div> })}</div></div>
      </>}
      {tab === 'payments' && <Crud id="payment-methods" title="Payment Methods" url="document-types/" params={{ form_type: 'payment' }} addLabel="Add New" toggle reorder onChange={reloadLookups} columns={[['id', 'ID'], ['name', 'Name'], ['form_type', 'Type'], ['sub_type', 'Sub-Type'], ['ordering', 'Ordering'], STATUS, ['used_as', 'Used For']]} initial={{ used_as: 'Deposit', test_mode: false, notify_ops_by_email: false, ordering: 1, required_fields: [] }}
        fields={[{ name: 'name', label: 'Payment Name', required: true }, { name: 'sub_type', label: 'Payment Sub Type', required: true }, { name: 'ordering', label: 'Payment Order', type: 'number', min: 0, required: true }, { name: 'used_as', label: 'User For', type: 'select', options: asOptions(['Deposit', 'Withdrawal', 'Both']), required: true }, { name: 'test_mode', label: 'For Test', type: 'bool' }, { name: 'notify_ops_by_email', label: 'Notify Ops By Email', type: 'bool' }, { name: 'required_fields', label: 'Required Fields', type: 'multi', placeholder: 'None', options: asOptions(['iban', 'holder_name', 'bank_name', 'bank_address', 'swift', 'account_number', 'wallet_address', 'network_name', 'tx_id', 'transfer_copy']) }]} />}
      {tab === 'access' && <Crud id="blacklisted-ips" title="Blacklisted IPs" url="blacklisted-ips/" addLabel="Add New" columns={[['ip', 'IP'], ['created_at', 'Creation Date'], ['last_portal_attempt', 'Last Portal Attempt Date'], ['last_crm_attempt', 'Last CRM Attempt Date'], ['side', 'Blacklist Side']]} initial={{ side: 'both' }} fields={[{ name: 'ip', label: 'IP', required: true }, { name: 'side', label: 'Blacklist Side', type: 'select', options: asOptions(['portal', 'crm', 'both']), required: true }]} />}
      {tab === 'portal' && <div className="card"><h4>Registration Form</h4>{(draft ?? s.registration_form).map((f, i) => { const change = (k) => (v) => setDraft((draft ?? s.registration_form).map((x, n) => (n === i ? { ...x, [k]: v } : x))); return <div className="row-field" key={f.name}><span className="lbl">{f.name.replaceAll('_', ' ')}</span><div className="val"><label><input type="checkbox" disabled={!write} checked={f.enabled} onChange={(e) => change('enabled')(e.target.checked)} /> Enabled</label><label><input type="checkbox" disabled={!write} checked={f.required} onChange={(e) => change('required')(e.target.checked)} /> Required</label></div></div> })}
        {write && <div className="mt-3 flex justify-end gap-2"><Button kind="amber" disabled={!draft} onClick={() => setDraft(null)}>RESET</Button><Button disabled={!draft} onClick={async () => { if (await save('registration_form')(draft)) setDraft(null) }}>UPDATE</Button></div>}</div>}
      {tab === 'emails' && <><Tabs tabs={[['types', 'Email Templates'], ['defaults', 'Email Defaults'], ['config', 'Email Config']]} value={emailTab} onChange={setEmailTab} />
        {emailTab === 'types' && <Crud id="email-types" title="Email Types" url="email-types/" addLabel="Add New Type" toggle duplicate onChange={reloadLookups} columns={[['id', 'ID'], ['name', 'Type'], STATUS, ['trigger', 'Trigger']]} initial={{ trigger: 'Manual - Sales' }} fields={[{ name: 'name', label: 'Type', required: true }, { name: 'trigger', label: 'Trigger', type: 'select', options: asOptions(['Auto', 'Manual - Sales']), required: true }, { name: 'language', label: 'Language', type: 'select', options: lists.languages }, { name: 'subject', label: 'Subject' }, { name: 'body', label: 'Body', type: 'textarea', help: 'You can use {first_name}, {last_name}, {full_name} and {email}.' }]} />}
        {emailTab === 'defaults' && <Crud id="email-defaults" title="Email Defaults" url="email-defaults/" addLabel="Add Default" columns={[['id', 'Id'], ['name', 'Defaults'], ['description', 'Description']]} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'value', label: 'Value', type: 'textarea' }, { name: 'description', label: 'Description' }]} />}
        {emailTab === 'config' && <div className="card"><h4>Email config</h4>{row(['edit_email_config', 'Send Emails', 'select', asOptions(['Enabled', 'Disabled'])])}</div>}</>}
      {tab === 'geo' && <><Tabs tabs={[['regions', 'Regions'], ['countries', 'Countries'], ['cities', 'Cities']]} value={geo} onChange={setGeo} />
        {geo === 'regions' && <Crud id="regions" title="Regions" url="regions/" addLabel="Add Region" onChange={reloadLookups} columns={[['id', 'ID'], ['name', 'Name'], ['total_countries', 'Total Countries']]} fields={[{ name: 'name', label: 'Name', required: true }]} />}
        {geo === 'countries' && <Crud id="countries" title="Countries" url="countries/" addLabel="Add Country" toggle removable={false} onChange={reloadLookups} columns={[['id', 'ID'], ['name', 'Name'], ['symbol', 'Symbol'], ['enabled', 'Active'], ['phone_code', 'Phone Code'], ['region', 'Region'], ['total_cities', 'Total Cities']]} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'symbol', label: 'Symbol' }, { name: 'phone_code', label: 'Phone Code' }, { name: 'region', label: 'Region', type: 'select', options: lists.regions.map((r) => ({ id: r.name, name: r.name })), required: true }]} />}
        {geo === 'cities' && <Crud id="cities" title="Cities" url="cities/" addLabel="Add City" columns={[['id', 'ID'], ['name', 'Name'], ['country_name', 'Country'], ['region', 'Region']]} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'country', label: 'Country', type: 'select', options: countries, required: true }]} />}</>}
      {tab === 'markup' && <><div className="card"><h4>Symbols</h4>{row(['softfx_symbols_suffix', 'Suffix:'])}</div><MarkupTable groups={lists.groups} platforms={lists.platforms} /></>}
      {tab === 'kyc' && <Crud id="kyc-rules" title="KYC Flows" url="kyc-rules/" addLabel="Add New Rule" toggle onChange={reloadLookups} columns={[['id', 'Rule ID'], ['name', 'Name'], ['country_names', 'Countries'], ['is_special_link', 'Special Link'], STATUS, ['created_at', 'Creation Date']]} initial={{ countries: [], requirements: [], is_special_link: false }} fields={[{ name: 'name', label: 'Name', required: true }, { name: 'countries', label: 'Countries', type: 'multi', options: countries }, { name: 'requirements', label: 'Requirements', type: 'multi', placeholder: 'Select', required: true, options: asOptions(['ID', 'Proof of Address', 'Questionnaire', 'Sumsub']) }, { name: 'is_special_link', label: 'Special Link', type: 'bool' }]} />}
      {preview && <Modal title="Image Preview" onClose={() => setPreview(null)}><img src={preview} alt="Uploaded company file" style={{ maxWidth: '100%' }} /></Modal>}
    </>
  )
}

function MarkupTable({ groups, platforms }) {
  const [symbols, setSymbols] = useState([])
  useEffect(() => { get('symbols/', { limit: 2000 }).then((r) => setSymbols(r.results.map((s) => ({ id: s.id, name: `${platforms.find((p) => p.id === s.platform)?.name}: ${s.name}` })))).catch(() => {}) }, [platforms])
  const { ok } = useToast()
  const [bulk, setBulk] = useState(null)
  const groupOptions = groups.map((g) => ({ id: g.id, name: `${platforms.find((p) => p.id === g.platform_id)?.name}: ${g.name}` }))
  const extra = (done) => <>
    <Button onClick={() => setBulk({ byGroup: false, done })}>UPDATE ALL</Button>
    <Button onClick={() => setBulk({ byGroup: true, done })}>UPDATE ALL BY GROUP</Button>
  </>
  const update = (d) => post('symbol-markups/bulk/', {
    markup_value: d.markup_value, ...(d.pip_cost !== '' && d.pip_cost != null && { pip_cost: d.pip_cost }), ...(bulk.byGroup ? { group: d.group } : { all: true }),
  }).then((r) => { ok(`${r.updated} rows updated`); bulk.done() })
  return <>
    {bulk && <FormModal title={bulk.byGroup ? 'Update all by group' : 'Update all'} submit="UPDATE" onClose={() => setBulk(null)} onSubmit={update} fields={[
      ...(bulk.byGroup ? [{ name: 'group', label: 'Group', type: 'select', options: groupOptions, required: true }] : []),
      { name: 'markup_value', label: 'Markup Value', type: 'number', required: true, help: bulk.byGroup ? 'Replaces the value on every row of this group.' : 'Replaces the value on every row of the table.' },
      { name: 'pip_cost', label: 'Pip cost', type: 'number', help: 'Leave empty to keep the current pip costs.' }]} />}
    <Crud extra={extra} id="symbol-markups" title="Symbols" url="symbol-markups/" feature="Symbols Markup" addLabel="Add Markup" columns={[['platform_name', 'Platform'], ['symbol_name', 'Symbol'], ['group_name', 'Group'], ['markup_value', 'Markup Value'], ['pip_cost', 'Pip cost'], ['edited_by_name', 'Last Edit By']]} initial={{ markup_value: 0, pip_cost: 0 }} fields={[{ name: 'symbol', label: 'Symbol', type: 'select', options: symbols, required: true }, { name: 'group', label: 'Group', type: 'select', options: groupOptions, required: true }, { name: 'markup_value', label: 'Markup Value', type: 'number', required: true }, { name: 'pip_cost', label: 'Pip cost', type: 'number', required: true }]} />
  </>
}
