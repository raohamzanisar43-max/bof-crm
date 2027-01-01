import { Link } from 'react-router-dom'
import { Button, Empty, Field, FormMessage, Modal, useForm, useToast } from '../../components/ui'
import { formData, post } from '../../utils/api'
import { money } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

const same = (a, b) => String(a) === String(b)
const fits = (method, account) => !method.currency || !account || method.currency === account.currency

/** kind: deposit | withdraw | transfer */
export default function MoneyForm({ kind, funds, accounts, onClose, onDone, onCreate }) {
  const { t } = useSession()
  const toast = useToast()
  const real = accounts.filter((a) => !a.is_demo && a.status === 'Active')
  const form = useForm({ [kind === 'deposit' ? 'to_account' : 'from_account']: real.length === 1 ? real[0].id : '' })
  const v = form.values
  const source = real.find((a) => same(a.id, v.from_account))
  const target = real.find((a) => same(a.id, v.to_account))
  const option = (a) => ({ id: a.id, name: `${a.login} · ${a.type_name} · ${money(kind === 'deposit' ? a.balance : a.available, a.currency)}` })
  const methods = funds.deposit_methods.filter((m) => fits(m, target))
  const method = methods.find((m) => same(m.id, v.method))
  const wallets = funds.payment_methods.filter((m) => fits(m, source))
  const targets = real.filter((a) => a !== source && (!source || a.currency === source.currency))
  const title = t({ deposit: 'Deposit', withdraw: 'Withdraw', transfer: 'Transfer' }[kind])
  const blocked = !real.length ? <>{t('Open a trading account first.')}<Button onClick={onCreate}>{t('Create Account')}</Button></>
    : kind === 'withdraw' && funds.needs_verification ? <>{t('Your profile must be verified before you can withdraw.')}<Link className="btn" to="/profile">{t('Verify my profile')}</Link></>
      : kind === 'withdraw' && !funds.payment_methods.length ? <>{t('You need an approved payment method before you can withdraw.')}<Link className="btn" to="/payment-details?add=1">{t('Add New Payment Method')}</Link></>
        : kind === 'deposit' && !funds.deposit_methods.length ? t('Deposits are not available right now. Contact us.')
          : kind === 'transfer' && real.length < 2 ? <>{t('You need two accounts to make a transfer.')}<Button onClick={onCreate}>{t('Create Account')}</Button></> : null
  const send = () => form.submit(async (values) => { await post(`${kind}/`, kind === 'deposit' ? formData(values) : values); toast.ok('Your request was sent. No money moves until it is approved.'); onDone() })
  return (
    <Modal title={title} onClose={onClose}>{blocked ? <Empty>{blocked}</Empty> : (
      <form className="stack" onSubmit={(e) => { e.preventDefault(); send() }}>
        <FormMessage form={form} />
        {kind !== 'deposit' && <Field label={t('From account')} type="select" required options={real.map(option)} {...form.bind('from_account')} />}
        {kind !== 'withdraw' && <Field label={t('To account')} type="select" required options={(kind === 'deposit' ? real : targets).map(option)} {...form.bind('to_account')} />}
        {kind === 'deposit' && <Field label={t('Payment method')} type="select" required options={methods} {...form.bind('method')} />}
        {method && <div className="pre">{method.instructions || t('Payment details for this method are not set up yet. Contact us before you send money.')}</div>}
        {kind === 'withdraw' && <Field label={t('Payment method')} type="select" required options={wallets.map((m) => ({ id: m.id, name: `${m.type_name} ${m.account}` }))} hint={source && !wallets.length ? t('You have no approved method in this currency.') : undefined} {...form.bind('payment_method')} />}
        <Field label={`${t('Amount')}${(source ?? target) ? ` (${(source ?? target).currency})` : ''}`} type="number" inputMode="decimal" min="0.01" step="0.01" required hint={source ? `${t('Available')}: ${money(source.available, source.currency)}` : undefined} {...form.bind('amount')} />
        {kind === 'deposit' && <><Field label={t('Payment reference')} required={method?.deposit_required.includes('tx_id')} maxLength={120} hint={t('The transfer reference or blockchain transaction ID')} {...form.bind('tx_id')} /><Field label={t('Proof of payment')} type="file" required={method?.deposit_required.includes('transfer_copy')} hint={t('JPEG, PNG or PDF, up to 10 MB')} {...form.bind('transfer_copy')} /></>}
        <Button type="submit" busy={form.busy}>{t(form.busy ? 'Loading...' : 'Send request')}</Button>
      </form>
    )}</Modal>
  )
}
