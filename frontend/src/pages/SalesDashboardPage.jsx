import { useEffect, useState } from 'react'
import Chart from '../components/ui/Chart'
import { MultiSelect, Select } from '../components/ui/Input'
import { useToast } from '../components/ui/Toast'
import { get } from '../utils/api'
import { useLookups } from '../utils/AuthContext'
import { asOptions } from '../utils/constants'

export default function SalesDashboardPage() {
  const { employees, departments, currencies, client_statuses: cs, lead_statuses: ls } = useLookups()
  const { fail } = useToast()
  const [scope, setScope] = useState({ operator: null, department: null })
  const [data, setData] = useState(null)
  const [chart, setChart] = useState({ period: 'Daily', currency: 'USD' })
  const [moneyRows, setMoneyRows] = useState([])
  const [statuses, setStatuses] = useState(['Trader', 'Funded', 'Verified'])
  const [conversion, setConversion] = useState([])

  useEffect(() => { get('sales-dashboard/', scope).then(setData).catch(fail) }, [scope, fail])
  useEffect(() => { get('sales-dashboard/money/', { ...scope, ...chart }).then(setMoneyRows).catch(fail) }, [scope, chart, fail])
  useEffect(() => { get('sales-dashboard/conversion/', { ...scope, statuses: statuses.join(',') }).then(setConversion).catch(fail) }, [scope, statuses, fail])
  const all = [...new Map([...ls, ...cs].map((s) => [s.id, s])).values()]
  const d = data ?? {}
  return (
    <>
      <div className="card-head">
        <h2 className="page-title">Sales Dashboard</h2>
        <div className="flex gap-2">
          <Select className="field-auto" aria-label="Operator" placeholder="All Operators" value={scope.operator} options={employees.map((e) => ({ id: e.id, name: `${e.name} (${e.id})` }))} onChange={(operator) => setScope({ ...scope, operator })} />
          <Select className="field-auto" aria-label="Department" placeholder="All Departments" value={scope.department} options={departments} onChange={(department) => setScope({ ...scope, department })} />
        </div>
      </div>
      <h3 className="page-title">Overview</h3>
      <div className="card stats">
        <div><b className="warn">{d.new_reminders ?? 0}</b><span>New Reminders for Today</span></div>
        <div><b className="ok">{d.follow_up_reminders ?? 0}</b><span>Follow Up Reminders for Today</span></div>
        <div><b className="bad">{d.missed_reminders ?? 0}</b><span>Past Reminders Missed</span></div>
        <div><span>Clients Assigned Today</span><b className="info">{d.assigned_today ?? 0}</b><small>Total Clients Assigned : {d.assigned_total ?? 0}</small></div>
      </div>
      <div className="cards-2">
        <div className="card">
          <h4>Sales Deposits &amp; Withdrawals Bar Chart</h4>
          <div className="my-2 flex justify-end gap-2">
            <Select className="field-auto" aria-label="Period" value={chart.period} options={asOptions(['Daily', 'Weekly', 'Monthly'])} onChange={(period) => setChart({ ...chart, period })} />
            <Select className="field-auto" aria-label="Currency" value={chart.currency} options={currencies.map((c) => ({ id: c.name, name: c.name }))} onChange={(currency) => setChart({ ...chart, currency })} />
          </div>
          <Chart rows={moneyRows} series={[{ key: 'deposits', name: 'Deposits' }, { key: 'withdrawals', name: 'Withdrawals' }]} />
        </div>
        <div className="card">
          <h4>Sales Conversion Bar Chart</h4>
          <div className="my-2"><MultiSelect label="Statuses" value={statuses} options={all} onChange={setStatuses} /></div>
          <Chart rows={conversion} series={[{ key: 'count', name: '# of Clients', color: '#458bc4' }]} />
        </div>
      </div>
    </>
  )
}
