import { useSession } from '../utils/Session'
import { Icon } from './ui'

export default function PasswordRules({ value = '' }) {
  const { config: { password_rules: rules }, t } = useSession()
  const count = (pattern) => (value.match(pattern) ?? []).length
  const lines = [['Length', rules.length, value.length], ['Small Letters', rules.small, count(/[a-z]/g)], ['Capital Letters', rules.capital, count(/[A-Z]/g)], ['Special Characters (@ # $ % _)', rules.special, count(/[@#$%_]/g)], ['Numbers', rules.numbers, count(/[0-9]/g)]]
  return <ul className="rules">{lines.filter(([, min]) => min > 0).map(([label, min, have]) => <li key={label} className={have >= min ? 'yes' : 'muted'}><Icon size={14} name={have >= min ? 'check-circle' : 'circle-outline'} /> {t(label)}: {min}</li>)}</ul>
}
