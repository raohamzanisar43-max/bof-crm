import { useSearchParams } from 'react-router-dom'
import { Button, Card, Field, FormMessage, Loaded, Modal, Status, Table, useForm, useLoad, useToast } from '../../components/ui'
import { download, formData, post } from '../../utils/api'
import { dateTime } from '../../utils/formatters'
import { useSession } from '../../utils/Session'

function Upload({ types, wanted, onClose, onDone }) {
  const { t, config, reload } = useSession()
  const toast = useToast()
  const form = useForm({ type: types.find((x) => x.name === wanted)?.id ?? '' })
  const type = types.find((x) => String(x.id) === String(form.values.type))
  const identity = ['ID', 'Passport', 'Driving Licence'].includes(type?.name)
  const need = (name) => !!type?.required_fields.includes(name)
  const send = () => form.submit(async (v) => { await post('documents/', formData(v)); toast.ok('Your document was sent for review.'); await reload(); onDone() })
  return (
    <Modal title={t('Upload Document')} onClose={onClose}><form className="stack" onSubmit={(e) => { e.preventDefault(); send() }}>
      <FormMessage form={form} />
      <Field label={t('Document type')} type="select" required options={types.map((x) => ({ id: x.id, name: t(x.name) }))} {...form.bind('type')} />
      {type && <><Field label={t('Title')} maxLength={150} required={need('title')} {...form.bind('title')} />
        {(identity || need('document_number')) && <Field label={t('Document number')} maxLength={80} required={need('document_number')} {...form.bind('document_number')} />}
        {(identity || need('expiry_date')) && <Field label={t('Expiration Date')} type="date" required={need('expiry_date')} {...form.bind('expiry_date')} />}
        {(identity || need('country_of_issue')) && <Field label={t('Country of issue')} type="select" options={config.countries} required={need('country_of_issue')} {...form.bind('country_of_issue')} />}
        {(type.name === 'Proof of Address' || need('address')) && <Field label={t('Address')} maxLength={255} required={need('address')} {...form.bind('address')} />}
        {need('last_4_digits') && <Field label={t('Last 4 digits')} maxLength={4} inputMode="numeric" required {...form.bind('last_4_digits')} />}
        <Field label={t(identity ? 'Front side' : 'File')} type="file" required hint={t('JPEG, PNG or PDF, up to 10 MB')} {...form.bind('file')} />
        {(identity || need('back_file')) && <Field label={t('Back side')} type="file" required={need('back_file')} {...form.bind('back_file')} />}</>}
      <Button type="submit" disabled={!type || form.busy}>{t(form.busy ? 'Loading...' : 'Upload')}</Button>
    </form></Modal>
  )
}

export default function DocumentsPage() {
  const { t, me } = useSession()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const from = useLoad('documents/')
  const wanted = params.get('add')
  const save = (r, side) => download(`documents/${r.id}/file/`, side && { side }).catch(toast.fail)
  const columns = [
    { key: 'id', label: 'ID' }, { key: 'type_name', label: t('Type'), show: (r) => t(r.type_name) }, { key: 'status', label: t('Status'), show: (r) => <Status value={r.status} /> }, { key: 'title', label: t('Title'), wrap: true },
    { key: 'created_at', label: t('Date Submitted'), show: (r) => dateTime(r.created_at, me.time_zone, false) }, { key: 'expiry_date', label: t('Expiration Date'), show: (r) => dateTime(r.expiry_date) },
    { key: 'attachments', label: t('Attachment(s)'), sort: false, show: (r) => <span className="row"><Button kind="plain small" icon="download" onClick={() => save(r)}>{t(r.has_back ? 'Front side' : 'Download')}</Button>{r.has_back && <Button kind="plain small" icon="download" onClick={() => save(r, 'back')}>{t('Back side')}</Button>}</span> },
  ]
  return (
    <>
      <div className="title"><h1>{t('Documents')}</h1><span className="end"><Button kind="green" disabled={!me.can_write} onClick={() => setParams({ add: '1' })}>{t('Add New Document')}</Button></span></div>
      <Loaded from={from}>{({ types, documents }) => { const active = (d) => ['Pending', 'Approved'].includes(d.status); return <><Card title={t('Active Documents')}><Table columns={columns} rows={documents.filter(active)} /></Card><Card title={t('Inactive Documents')}><Table columns={columns} rows={documents.filter((d) => !active(d))} /></Card>{wanted && me.can_write && <Upload types={types} wanted={wanted} onClose={() => setParams({})} onDone={() => { setParams({}); from.load() }} />}</> }}</Loaded>
    </>
  )
}
