import { Card, Empty, Icon } from '../components/ui'
import { useSession } from '../utils/Session'

export default function PlatformsPage() {
  const { t, config } = useSession()
  const url = /^https?:\/\//.test(config.trading_url) ? config.trading_url : ''
  return <><h1>{t('Trading Platform')}</h1><div className="grid2"><Card title={config.company_name}>{url ? <a className="btn" style={{ justifySelf: 'start' }} href={url} target="_blank" rel="noreferrer">{t('Open Platform')}<Icon name="open-in-new" size={16} /></a> : <Empty>{t('The trading platform is not available yet.')}</Empty>}</Card></div></>
}
