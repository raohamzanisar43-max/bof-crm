import { Link } from 'react-router-dom'
import { useSession } from '../../utils/Session'
import { Icon, Popover } from '../ui'

export const Logo = () => { const { config } = useSession(); return <Link to="/" className="logo"><img src="/logo.png" alt={config.company_name || 'Client Portal'} /></Link> }

/** Language and light/dark, also on the sign-in pages */
export function Preferences() {
  const { config, lang, setLanguage, theme, toggleTheme, t } = useSession()
  return (
    <>
      <Popover label={t('Language')} button={<><Icon name="translate" />{lang.toUpperCase()}</>}>{config.languages.map((l) => <button type="button" key={l.id} lang={l.code} aria-current={l.code === lang} onClick={() => setLanguage(l.code)}>{l.full_name}{l.code === lang && <Icon name="check" />}</button>)}</Popover>
      <button type="button" className="tool" aria-label={t('Toggle dark mode')} onClick={toggleTheme}><Icon name={theme === 'dark' ? 'weather-night' : 'white-balance-sunny'} /></button>
    </>
  )
}
