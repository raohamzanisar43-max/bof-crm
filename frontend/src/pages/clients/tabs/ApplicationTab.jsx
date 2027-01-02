import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../../components/ui/Button'
import { EditableField } from '../../../components/ui/Input'
import Spinner from '../../../components/ui/Spinner'
import { useToast } from '../../../components/ui/Toast'
import { get, patch, post } from '../../../utils/api'
import { useAuth } from '../../../utils/AuthContext'
import { asOptions } from '../../../utils/constants'

const YN = ['YES', 'NO']
// The same keys as backend/portal/questionnaire.py
const SECTIONS = [
  ['personal', 'Personal Information', [['first_name', 'First name'], ['middle_name', 'Middle name'], ['last_name', 'Last name'], ['joint_first_name', 'Joint first name'], ['joint_last_name', 'Joint last name'], ['phone', 'Primary phone number'], ['second_phone', 'Second phone number'], ['referral', 'Referral'], ['city', 'City'], ['country', 'Country'], ['state', 'State/Province'], ['zipcode', 'Postal/Zip code'], ['education', 'Level of education'], ['us_citizen', 'U.S. citizen or green card', YN], ['us_birthplace', 'U.S. birthplace', YN], ['us_address', 'U.S. address', YN], ['us_instructions', 'U.S. standing instructions', YN], ['us_care_of', 'U.S. in care of address', YN], ['us_attorney', 'U.S. power of attorney', YN], ['date_of_birth', 'Date of birth', 'date'], ['nationality', 'Nationality'], ['address', 'Address'], ['employment_status', 'Employment status', ['Employed', 'Self-employed', 'Retired', 'Student', 'Unemployed']], ['occupation', 'Occupation']]],
  ['funding', 'Funding Information', [['annual_income', 'Annual income'], ['net_worth', 'Net worth'], ['source_of_funds', 'Source of funds', ['Salary', 'Savings', 'Business', 'Investments', 'Inheritance', 'Other']], ['expected_deposit', 'Expected deposit']]],
  ['experience', 'Trading Experience', [['years', 'Years of experience', ['None', 'Less than 1', '1 - 3', 'More than 3']], ['products', 'Products traded'], ['frequency', 'Trading frequency', ['Daily', 'Weekly', 'Monthly', 'Never']], ['risk', 'Understands the risk of leveraged products', ['Yes', 'No']]]],
]

export default function ApplicationTab({ client }) {
  const { can } = useAuth()
  const { run } = useToast()
  const [app, setApp] = useState(undefined)
  const load = useCallback(() => get('applications/', { client: client.id }).then((r) => setApp(r.results[0] ?? null)).catch(() => setApp(null)), [client.id])
  useEffect(() => { load() }, [load])
  if (app === undefined) return <Spinner />
  const write = can('Application', 2)
  if (!app) return <div className="card text-center"><p>Application is not submitted</p>{write && <Button kind="green lg" onClick={async () => { const r = await run(post('applications/', { client: client.id }), 'Application created'); if (r) setApp(r) }}>New Application</Button>}</div>
  const locked = !write || ['Submitted', 'Approved'].includes(app.status)
  const save = (section, key) => async (v) => { const r = await run(patch(`applications/${app.id}/`, { [section]: { ...app[section], [key]: v } }), 'Saved'); if (r) setApp(r); return r }
  return (
    <>
      <div className="card-head"><h3 className="page-title">APPLICATION DETAILS <span className="badge">{app.status}</span></h3>
        <div className="flex gap-2"><Button onClick={() => window.print()}>Export PDF</Button>{app.task && <Link className="btn" to={`/tasks/center/${app.task}`}>TASK</Link>}{!locked && <Button kind="green" onClick={async () => { const r = await run(post(`applications/${app.id}/submit/`), 'Application submitted'); if (r) setApp(r) }}>Submit</Button>}</div></div>
      <div className="cards-2">{SECTIONS.map(([section, title, fields]) => <div className="card" key={section}><h4>{title}</h4>{fields.map(([key, label, type]) => <EditableField key={key} label={label} value={app[section][key]} readOnly={locked} type={Array.isArray(type) ? 'select' : type} options={Array.isArray(type) ? asOptions(type) : undefined} onSave={save(section, key)} />)}</div>)}</div>
    </>
  )
}
