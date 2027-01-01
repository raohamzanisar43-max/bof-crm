import QRCode from 'qrcode'
import { useEffect, useReducer, useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '../../components/ui/Button'
import Modal, { ConfirmModal, FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { del, get, patch, post } from '../../utils/api'
import { useAuth, useLookups } from '../../utils/AuthContext'

export const LINK_OPTIONS = ['Registration', 'Demo Registration', 'IB Registration'].map((x) => ({ id: x, name: x }))

function QrButton({ value }) {
  const [image, setImage] = useState(null)
  return (
    <>
      <Button onClick={() => QRCode.toDataURL(value, { width: 280 }).then(setImage)}>QR</Button>
      {image && <Modal title="QR Code" onClose={() => setImage(null)}><img className="mx-auto" src={image} alt={`QR code for ${value}`} /></Modal>}
    </>
  )
}

export function CopyLink({ value }) {
  const { ok } = useToast()
  return <><QrButton value={value} /> <span title={value} className="inline-block max-w-[240px] truncate align-middle">{value}</span> <Button kind="light" onClick={() => navigator.clipboard.writeText(value).then(() => ok('Link copied'))}>Copy</Button></>
}

export function LinksTable({ client, reload, onChange }) {
  const { can } = useAuth()
  const { kyc_rules: kyc } = useLookups()
  const { run, ok } = useToast()
  const [modal, setModal] = useState(null)
  const [ibs, setIbs] = useState([])
  const write = can('IB Details Card', 2)
  useEffect(() => { if (!client) get('ibs/options/').then(setIbs).catch(() => {}) }, [client])
  const fields = [...(client ? [] : [{ name: 'client', label: 'IB', type: 'select', options: ibs, required: true }]), { name: 'name', label: 'Link Name', required: true }, { name: 'option', label: 'Link', type: 'select', options: LINK_OPTIONS, required: true }, { name: 'is_special', label: 'Special Link', type: 'bool', options: [{ id: true, name: 'Yes' }, { id: false, name: 'No' }] }, { name: 'kyc_rule', label: 'KYC Rule', type: 'select', options: kyc }]
  const save = (d) => (modal.row ? patch(`ib-links/${modal.row.id}/`, d) : post('ib-links/', d)).then(() => { ok('Link saved'); onChange() })
  return (
    <div className="card">
      <DataTable id="ib-links" title="IB Links" url="ib-links/" exportable params={{ client: client?.id }} reload={reload}
        columns={[['id', 'ID', null, { sort: 'id' }], ...(client ? [] : [['client', 'Client ID'], ['client_name', 'Client Name'], ['company', 'Company']]), ['name', 'Link Name', null, { sort: 'name' }], ['link', 'Link', (v) => <CopyLink value={v} />], ['is_special', 'Special Link', null, { hidden: true }], ['created_at', 'Creation Date', null, { sort: 'created_at' }], ['active', 'Is Active'], ['clicks', 'Clicks', null, { sort: 'clicks' }], ['registrations', 'Registrations'], ['funded', 'Funded'], ['kyc_rule_name', 'KYC Rule']]}
        tools={write && client && <Button kind="green" onClick={() => setModal({})}>Add New Link</Button>}
        actions={(l) => <>{!client && <Link className="btn" to={`/clients/center/${l.client}?tab=ib`}>CLIENT</Link>}{write && <><Button kind="light" icon="edit" title="Edit link" onClick={() => setModal({ row: l })} /><Button kind={l.active ? 'amber' : 'green'} onClick={() => run(patch(`ib-links/${l.id}/`, { active: !l.active }), 'Saved').then(onChange)}>{l.active ? 'Deactivate' : 'Activate'}</Button><Button kind="light" className="bad" icon="trash" title="Delete link" onClick={() => setModal({ remove: l })} /></>}</>} />
      {modal && !modal.remove && <FormModal title={modal.row ? 'Edit Link' : 'Add New Link'} initial={modal.row ? Object.fromEntries(['client', 'name', 'option', 'is_special', 'kyc_rule'].map((k) => [k, modal.row[k]])) : { client: client?.id, option: 'Registration', is_special: false }} fields={fields} onSubmit={save} onClose={() => setModal(null)} />}
      {modal?.remove && <ConfirmModal danger confirm="Delete" text={`Delete the link ${modal.remove.name}? It stops working immediately.`} onClose={() => setModal(null)} onConfirm={() => del(`ib-links/${modal.remove.id}/`).then(onChange)} />}
    </div>
  )
}

export default function LinksPage() {
  const [reload, bump] = useReducer((n) => n + 1, 0)
  return <><h2 className="page-title">IB Links</h2><LinksTable reload={reload} onChange={bump} /></>
}
