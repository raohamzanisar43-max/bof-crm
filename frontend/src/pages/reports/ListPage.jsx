import { useReducer, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import { FormModal } from '../../components/ui/Modal'
import DataTable from '../../components/ui/Table'
import Tabs from '../../components/ui/Tabs'
import { post } from '../../utils/api'

export default function ListPage() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('all')
  const [adding, setAdding] = useState(false)
  const [reload, bump] = useReducer((n) => n + 1, 0)
  return (
    <>
      <h2 className="page-title">Reports <Button kind="green" onClick={() => setAdding(true)}>New</Button></h2>
      <Tabs tabs={[['all', 'All'], ['me', 'Me'], ['shared', 'Shared']]} value={tab} onChange={setTab} />
      <div className="card"><DataTable key={tab} id="custom-reports" sizes={[5, 10, 25, 50]} url="reports/" params={{ tab }} reload={reload} columns={[['id', 'ID', null, { hidden: true }], ['name', 'Name', null, { sort: 'name' }], ['access_level', 'Access'], ['owner_name', 'Created By'], ['created_at', 'Created At', null, { sort: 'created_at' }], ['is_favorite', '', (v, r) => <button type="button" aria-label={v ? 'Unfavorite' : 'Favorite'} className="warn" onClick={() => post(`reports/${r.id}/favorite/`, { favorite: !v }).then(bump)}>{v ? '★' : '☆'}</button>]]} actions={(r) => <Link className="btn" to={`/reports/${r.id}`}>SELECT</Link>} /></div>
      {adding && <FormModal title="New Report" onClose={() => setAdding(false)} onSubmit={(d) => post('reports/', { ...d, widgets: [] }).then((r) => navigate(`/reports/${r.id}`))} fields={[{ name: 'name', label: 'Report Name', required: true }]} />}
    </>
  )
}
