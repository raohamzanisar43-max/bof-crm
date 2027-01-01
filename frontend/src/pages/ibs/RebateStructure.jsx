import { useEffect, useState } from 'react'
import { SimpleTable } from '../../components/ui/Table'
import { get, readError } from '../../utils/api'

export function RebateStructure({ account }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { get('rebates/structure/', { account }).then(setData).catch((e) => setError(readError(e).message)) }, [account])
  if (error) return <p className="bad">{error}</p>
  if (!data) return <p>Loading...</p>
  return (
    <div className="grid gap-5">
      <div><h4>Campaign Details</h4><p>{data.campaign || 'The direct IB has no campaign.'}</p></div>
      <div><h4>IB Tree</h4><SimpleTable rows={data.ib_tree} columns={[['level', 'Level'], ['id', 'IB ID'], ['name', 'IB Name']]} empty="This client has no IB" /></div>
      <div><h4>Rebates Structure</h4><SimpleTable rows={data.rows.map((r, i) => ({ ...r, id: i, ...Object.fromEntries(data.ib_tree.map((b) => [`ib${b.id}`, r.ibs[b.name] ?? 0])) }))} columns={[['symbol', 'Symbol'], ['group', 'Group'], ['rule', 'Rule'], ['total', 'Total'], ...data.ib_tree.map((b) => [`ib${b.id}`, `${b.name} (${b.id})`])]} /></div>
    </div>
  )
}
