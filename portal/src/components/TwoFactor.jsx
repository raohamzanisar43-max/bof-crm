import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { post } from '../utils/api'
import { useSession } from '../utils/Session'
import { Button, Card, Field, FormMessage, Status, useForm, useToast } from './ui'

export default function TwoFactor() {
  const { t, me, reload } = useSession()
  const toast = useToast()
  const form = useForm({ code: '' })
  const [setup, setSetup] = useState(null)
  const [image, setImage] = useState('')
  const [stopping, setStopping] = useState(false)
  useEffect(() => { if (setup) QRCode.toDataURL(setup.uri, { margin: 1, width: 200 }).then(setImage).catch(() => setImage('')) }, [setup])
  const start = () => form.submit(async () => setSetup(await post('auth/2fa/', { step: 'start' })))
  const send = (step) => form.submit(async ({ code }) => {
    await post('auth/2fa/', { step, code })
    toast.ok(step === 'enable' ? 'Two-step login is on.' : 'Two-step login is off.')
    form.setValues({ code: '' }); setSetup(null); setStopping(false)
    await reload()
  })
  const code = <Field label={t('Code from your app')} inputMode="numeric" autoComplete="one-time-code" maxLength={6} required {...form.bind('code')} />
  return (
    <Card title={t('Two-step login')} extra={<Status value={me.two_factor ? 'Active' : 'Disabled'} />}>
      <FormMessage form={form} />
      {me.two_factor ? (stopping ? <form className="stack" onSubmit={(e) => { e.preventDefault(); send('disable') }}>{code}<Button type="submit" busy={form.busy}>{t('Turn off')}</Button></form> : <Button kind="plain" disabled={!!me.opened_by} onClick={() => setStopping(true)}>{t('Turn off')}</Button>)
        : setup ? <form className="stack" onSubmit={(e) => { e.preventDefault(); send('enable') }}><p>{t('Scan this with an authenticator app, then enter the code it shows.')}</p>{image && <img src={image} width={200} height={200} alt={t('QR code')} style={{ borderRadius: 10 }} />}<div className="pre" dir="ltr">{setup.secret}</div>{code}<Button type="submit" busy={form.busy}>{t('Turn on')}</Button></form>
          : <><p className="muted">{t('Ask for a code from your phone at every sign-in.')}</p><Button disabled={!!me.opened_by || form.busy} onClick={start}>{t('Turn on')}</Button></>}
    </Card>
  )
}
