import { useState } from 'react'
import { post } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import Button from '../ui/Button'
import { Info } from '../ui/Input'
import Modal from '../ui/Modal'
import { useToast } from '../ui/Toast'

export default function SecurityModal({ onClose }) {
  const { user, reload } = useAuth()
  const { run, ok, fail } = useToast()
  const [setup, setSetup] = useState(null)
  const [code, setCode] = useState('')
  const send = async (step, message) => { const r = await run(post('auth/2fa/', { step, code }), message); if (r) { setCode(''); setSetup(null); reload() } }
  const check = async () => { const r = await run(post('auth/2fa/', { step: 'check', code })); if (r) (r.valid ? ok : fail)(r.valid ? 'The code is valid.' : 'The code is not valid.') }
  return (
    <Modal title="Security" onClose={onClose}>
      <Info label="2FA Status" className={user.totp_enabled ? 'ok' : 'bad'}>{user.totp_enabled ? 'Enabled' : 'Disabled'}</Info>
      {setup && <div className="my-3"><h4>2FA App Setup</h4><p>Add this key to your authenticator app, then enter the 6-digit code it shows.</p><code className="break-all">{setup.secret}</code><p><a className="info" href={setup.uri}>Open in the authenticator app</a></p></div>}
      <input className="field my-3" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="Code" aria-label="Authentication code" value={code} onChange={(e) => setCode(e.target.value)} />
      <div className="flex gap-2">
        {setup ? <><Button kind="green lg" disabled={code.length !== 6} onClick={() => send('enable', '2FA is enabled')}>Enable</Button><Button kind="red lg" onClick={() => setSetup(null)}>Cancel</Button></>
          : <Button kind="lg" onClick={async () => setSetup(await run(post('auth/2fa/', { step: 'start' })))}>{user.totp_enabled ? 'ReSetup' : 'Setup'}</Button>}
        {user.totp_enabled && !setup && <><Button kind="lg" disabled={code.length !== 6} onClick={check}>Check</Button><Button kind="red lg" disabled={code.length !== 6} onClick={() => send('disable', '2FA is disabled')}>Disable</Button></>}
      </div>
    </Modal>
  )
}
