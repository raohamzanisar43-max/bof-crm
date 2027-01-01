import { Card } from '../components/ui'
import { useSession } from '../utils/Session'

export default function ContactPage() {
  const { t, config } = useSession()
  return <><h1>{t('Contact Us')}</h1><Card title={t('Do not hesitate to contact us.')}><span className="muted">{t('Company Email')}</span>{config.contact_email ? <a className="link" href={`mailto:${config.contact_email}`}>{config.contact_email}</a> : <b>—</b>}</Card></>
}
