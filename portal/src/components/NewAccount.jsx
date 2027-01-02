import { useState } from 'react'
import { post } from '../utils/api'
import { money } from '../utils/formatters'
import { useSession } from '../utils/Session'
import { Button, Empty, Field, FormMessage, Loaded, Modal, useForm, useLoad, useToast } from './ui'

export default function NewAccount({ onClose, onDone }) {
  const { t } = useSession()
  const toast = useToast()
  const list = useLoad('account-types/')
  const form = useForm({ account_type: '', leverage: '', accepted: false })
  const [open, setOpen] = useState(null)
  const types = (list.data ?? []).flatMap((p) => p.types)
  const type = types.find((x) => x.id === form.values.account_type)
  const choose = (x) => form.setValues({ account_type: x.id, leverage: x.default_leverage ?? '', accepted: false })
  const send = async () => {
    await form.submit(async (v) => {
      const answer = await post('accounts/', { ...v, leverage: v.leverage || undefined })
      toast.ok(answer.result === 'opened' ? t('Account {login} is open.', { login: answer.login }) : 'Your request was sent. You can follow it under Requests.')
      onDone()
    })
  }
  return (
    <Modal title={t('Create Trading Account')} onClose={onClose}>
      <Loaded from={list}>{(platforms) => (platforms.length ? (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); send() }}>
          <FormMessage form={form} />
          {platforms.map((p, i) => { const shown = open === null ? i === 0 : open === p.id; return <div key={p.id} className="stack"><button type="button" className="row between link" aria-expanded={shown} onClick={() => setOpen(shown ? -1 : p.id)}>{p.name}<span>{shown ? '−' : '+'}</span></button>{shown && p.types.map((x) => <label key={x.id} className="check"><input type="radio" name="type" checked={type?.id === x.id} onChange={() => choose(x)} /><span><b>{x.name}</b>{x.is_demo && ` (${t('Demo')})`}<br /><span className="muted">{x.currency}{x.min_deposit !== undefined && !x.is_demo && ` · ${t('Min Deposit')} ${money(x.min_deposit, x.currency)}`}{x.spread && ` · ${t('Spread')} ${x.spread}`}{x.commission && ` · ${t('Commission')} ${x.commission}`}</span>{x.description && <span className="muted"><br />{x.description}</span>}</span></label>)}</div> })}
          {type?.leverages.length > 1 && !type.hide_leverage && <Field label={t('Leverage')} type="select" options={type.leverages.map((n) => ({ id: n, name: `1:${n}` }))} required {...form.bind('leverage')} />}
          {type?.disclosure && <><div className="pre">{type.disclosure.text || t('Read the disclosure before you continue.')} {/^https?:/.test(type.disclosure.link) && <a className="link" href={type.disclosure.link} target="_blank" rel="noreferrer">{t('Open the disclosure')}</a>}</div><label className="check"><input type="checkbox" required checked={form.values.accepted} onChange={(e) => form.bind('accepted').onChange(e.target.checked)} />{t('I have read and accept the disclosure.')}</label></>}
          <Button type="submit" disabled={!type || form.busy}>{t('Create Account')}</Button>
        </form>
      ) : <Empty>{t('No account types are available for your profile. Contact us.')}</Empty>)}</Loaded>
    </Modal>
  )
}
