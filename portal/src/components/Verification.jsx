import { Link } from 'react-router-dom'
import { useSession } from '../utils/Session'
import { Card, Status } from './ui'

const HELP = {
  ID: 'A color copy of one valid, government issued photo ID: passport, national ID or driving licence.',
  'Proof of Address': 'A utility bill, card statement or bank statement from the last three months that shows your full name and address. Send every page.',
  Questionnaire: 'We need some information about your finances and trading experience to verify your profile.',
}

export const stepStatus = (step) => ({ INCOMPLETE: 'Not Started', 'NOT STARTED': 'Not Started', PENDING: 'Pending', APPROVED: 'Approved' }[step.status] ?? 'Expired')

export default function Verification({ steps }) {
  const { t } = useSession()
  return <div className="grid3">{steps.map((s) => <Card key={s.name} title={t(s.name)} extra={<Status value={stepStatus(s)} />}><p className="muted">{t(HELP[s.name] ?? 'Upload this document to verify your profile.')}</p>{!s.ok && s.status !== 'PENDING' && <Link className="btn" style={{ justifySelf: 'start' }} to={s.name === 'Questionnaire' ? '/questionnaire' : `/documents?add=${encodeURIComponent(s.name)}`}>{t('Complete Now')}</Link>}</Card>)}</div>
}
