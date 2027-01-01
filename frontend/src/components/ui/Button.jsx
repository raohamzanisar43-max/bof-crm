// Material Design Icons, the same set as the old CRM
const ICONS = {
  screen: 'monitor-dashboard', alarm: 'alarm-light', id: 'card-account-details-outline', check: 'clipboard-check-outline', tree: 'vector-triangle', gear: 'cog', chart: 'finance',
  home: 'card-account-details-outline', doc: 'finance', edit: 'pencil-outline', trash: 'delete-outline', tick: 'check', bell: 'bell', user: 'account-outline', menu: 'menu',
  refresh: 'refresh', right: 'chevron-right', down: 'chevron-down', eye: 'eye-outline',
}

export function Icon({ name, size = 18 }) {
  return <i className={`mdi mdi-${ICONS[name] ?? name}`} style={{ fontSize: size, lineHeight: 1 }} aria-hidden="true" />
}

/** kind: green | red | amber | light | lg, space separated. Pass `icon` + `title` for icon buttons. */
export default function Button({ kind = '', icon, children, className = '', ...rest }) {
  const classes = kind.split(' ').filter(Boolean).map((k) => `btn-${k}`).join(' ')
  return (
    <button type="button" className={`btn ${classes} ${className}`} aria-label={children ? undefined : rest.title} {...rest}>
      {icon && <Icon name={icon} size={13} />}
      {children}
    </button>
  )
}
