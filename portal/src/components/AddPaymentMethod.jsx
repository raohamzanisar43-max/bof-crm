import { post } from '../utils/api'
import { useSession } from '../utils/Session'
import { Button, Field, FormMessage, Modal, useForm, useToast } from './ui'

// Which of these are shown and required comes from the CRM: Config > Payment Methods > Required Fields
const FIELDS = [['holder_name', 'Bank account holder name'], ['iban', 'IBAN'], ['account_number', 'Bank account number'], ['bank_name', 'Bank name'], ['bank_address', 'Bank address'], ['swift', 'SWIFT / BIC'], ['wallet_address', 'Wallet address'], ['network_name', 'Network name'], ['wallet_holder', 'Wallet holder name']]

export default function AddPaymentMethod({ types, onClose, onDone }) {
  const { t } = useSession()
  const toast = useToast()
  const form = useForm({ type: '' })
  const type = types.find((x) => String(x.id) === String(form.values.type))
  return (
    <Modal title={t('Add New Payment Method')} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); form.submit(async (v) => { await post('payment-methods/', v); toast.ok('Your payment method was sent for review.'); onDone() }) }}>
      <FormMessage form={form} /><Field label={t('Select method')} type="select" required options={types} {...form.bind('type')} />
      {type && FIELDS.filter(([name]) => type.required.includes(name) || type.optional.includes(name)).map(([name, label]) => <Field key={name} label={t(label)} required={type.required.includes(name)} autoComplete="off" {...form.bind(name)} />)}
      {type?.kind === 'crypto' && <p className="pill warn" style={{ whiteSpace: 'normal' }}>{t('Check the address and the network. Crypto sent to a wrong address is lost.')}</p>}
      <Button type="submit" disabled={!type || form.busy}>{t('Save')}</Button>
    </form></Modal>
  )
}
