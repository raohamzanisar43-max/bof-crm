import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, Field, FormMessage, Icon, Loaded, Status, useForm, useLoad, useToast } from '../../components/ui'
import { post } from '../../utils/api'
import { useSession } from '../../utils/Session'

const STEPS = [['personal', 'Personal Information'], ['funding', 'Funding Information'], ['experience', 'Trading Experience']]

function Step({ name, data, onSaved, last }) {
  const { t, config, me } = useSession()
  const form = useForm(data.answers[name])
  const input = (q) => <Field key={q.key} label={t(q.label)} type={q.type === 'country' ? 'select' : q.type} required={q.required} maxLength={q.type === 'text' ? 255 : undefined} disabled={data.locked || !me.can_write} options={q.type === 'country' ? config.countries.map((c) => ({ id: c.name, name: c.name })) : q.options.map((o) => ({ id: o, name: t(o) }))} {...form.bind(q.key)} />
  const questions = data.questions[name]
  const us = questions.filter((q) => q.key.startsWith('us_'))
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); form.submit(async (answers) => onSaved(await post('questionnaire/', { section: name, answers }))) }}>
      <FormMessage form={form} /><div className="grid2 start">{questions.filter((q) => !us.includes(q)).map(input)}</div>
      {us.length > 0 && <><h3>{t('US Citizenship Information')}</h3><div className="grid2 start">{us.map(input)}</div></>}
      {!data.locked && <Button type="submit" disabled={form.busy || !me.can_write} style={{ justifySelf: 'start' }}>{t(last ? 'Save and submit' : 'Save and continue')}</Button>}
    </form>
  )
}

function Steps({ first, reloadPage }) {
  const { t, reload } = useSession()
  const toast = useToast()
  const [data, setData] = useState(first)
  const [step, setStep] = useState(() => Math.max(0, STEPS.findIndex(([k]) => !first.done.includes(k))))
  const saved = async (next) => {
    setData(next)
    const missing = STEPS.findIndex(([k]) => !next.done.includes(k))
    if (missing >= 0) { setStep(missing); window.scrollTo(0, 0); return }
    if (step < 2) { setStep(step + 1); return }
    await post('questionnaire/', { submit: true })
    toast.ok('Your questionnaire was sent for review.')
    reload(); reloadPage()
  }
  return (
    <Card><div className="tabs" role="tablist">{STEPS.map(([key, label], i) => <button key={key} type="button" role="tab" aria-selected={i === step} className={i === step ? 'on' : ''} onClick={() => setStep(i)}>{t(label)} <Icon size={15} name={data.done.includes(key) ? 'check-circle-outline' : 'alert-circle-outline'} /></button>)}</div><Step key={STEPS[step][0]} name={STEPS[step][0]} data={data} last={step === 2} onSaved={saved} /></Card>
  )
}

export default function QuestionnairePage() {
  const { t } = useSession()
  const from = useLoad('questionnaire/')
  return <><div className="title"><h1>{t('Questionnaire Application Form')}</h1>{from.data && <Status value={from.data.status} />}<Link className="btn end" to="/">{t('Dashboard')}</Link></div><Loaded from={from}>{(data) => <Steps key={data.status} first={data} reloadPage={from.load} />}</Loaded></>
}
