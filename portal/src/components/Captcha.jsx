import { useEffect, useRef } from 'react'
import { useSession } from '../utils/Session'

let loading
const load = () => {
  loading ??= new Promise((done, failed) => {
    const script = document.createElement('script')
    script.src = 'https://www.google.com/recaptcha/api.js?render=explicit'
    script.async = true
    script.onload = () => window.grecaptcha.ready(() => done(window.grecaptcha))
    script.onerror = () => { loading = undefined; script.remove(); failed(new Error('blocked')) }
    document.head.append(script)
  })
  return loading
}

/** Google ReCAPTCHA v2. Change `turn` after every attempt: a token works once. */
export default function Captcha({ onChange, error, turn }) {
  const { config, theme, t } = useSession()
  const box = useRef(null)
  const change = useRef(onChange)
  useEffect(() => { change.current = onChange })
  useEffect(() => {
    let active = true
    const node = document.createElement('div')
    box.current.replaceChildren(node)
    change.current('')
    load().then((google) => { if (active) google.render(node, { sitekey: config.captcha_key, theme, callback: (token) => change.current(token), 'expired-callback': () => change.current('') }) })
      .catch(() => { if (active) node.textContent = t('The robot check could not be loaded. Turn off your ad blocker and reload the page.') })
    return () => { active = false }
  }, [config.captcha_key, theme, turn]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div><div ref={box} style={{ minHeight: 78 }} />{error && <small className="error" role="alert">{t(error)}</small>}</div>
}
