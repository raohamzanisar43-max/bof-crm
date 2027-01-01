import { useEffect, useState } from 'react'
import { get, post } from '../../utils/api'
import Button from './Button'
import Modal from './Modal'
import { useToast } from './Toast'

export default function ReorderModal({ title, url, params, onDone, onClose }) {
  const { run } = useToast()
  const [rows, setRows] = useState([])
  useEffect(() => { get(url, { ...params, limit: 500 }).then((r) => setRows(r.results)) }, [url]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = (i, by) => { const next = [...rows]; [next[i], next[i + by]] = [next[i + by], next[i]]; setRows(next) }
  const save = async () => { if (await run(post(`${url}reorder/`, { ids: rows.map((r) => r.id) }), 'Order saved')) { onDone(); onClose() } }
  return (
    <Modal title={title} onClose={onClose} footer={<><Button kind="lg" disabled={!rows.length} onClick={save}>Reorder</Button><Button kind="red lg" onClick={onClose}>Cancel</Button></>}>
      <ol className="grid gap-1">{rows.map((r, i) => <li key={r.id} className="flex items-center gap-2"><span className="flex-1">{i + 1}. {r.name}</span><Button kind="light" title={`Move ${r.name} up`} disabled={!i} onClick={() => move(i, -1)}>↑</Button><Button kind="light" title={`Move ${r.name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>↓</Button></li>)}</ol>
    </Modal>
  )
}
