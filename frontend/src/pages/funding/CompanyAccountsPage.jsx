import { useState } from 'react'
import Button from '../../components/ui/Button'
import { EditableField } from '../../components/ui/Input'
import DataTable from '../../components/ui/Table'
import { useToast } from '../../components/ui/Toast'
import { patch } from '../../utils/api'
import { useAuth } from '../../utils/AuthContext'
import { money } from '../../utils/formatters'

/** role "clearing" = Clearing Account page, "company" = Company Wallet page */
export default function CompanyAccountsPage({ role }) {
  const { can } = useAuth()
  const { run } = useToast()
  const [open, setOpen] = useState(null)
  const wallet = role === 'company'
  const columns = wallet ? [['login', 'Login ID'], ['balance', 'Balance', money], ['credit', 'Credit', money], ['equity', 'Equity', money], ['note', 'Note']] : [['login', 'Login ID'], ['balance', 'Balance', money], ['equity', 'Equity', money], ['platform_name', 'Platform']]
  const save = async (note) => { const r = await run(patch(`trading-accounts/${open.id}/`, { note }), 'Saved'); if (r) setOpen(r); return r }
  return (
    <>
      <h2 className="page-title">{wallet ? 'Company Wallet' : 'Clearing Account'}</h2>
      <div className="card"><DataTable id={`${role}-accounts`} title="Account" sizes={[5, 10, 25, 50]} url="trading-accounts/" params={{ role }} reload={open?.note} columns={columns} actions={(a) => <Button onClick={() => setOpen(a)}>OPEN</Button>} /></div>
      {open && <div className="card"><h4>Account {open.login}</h4>{wallet && <EditableField label="Note" value={open.note} readOnly={!can('Server Configuration', 2)} onSave={save} />}
        {wallet ? <DataTable id="wallet-entries" title="FUNDING TRANSACTIONS" url="company-wallet-entries/" params={{ account: open.id }} columns={[['created_at', 'Date'], ['id', 'Transaction ID'], ['type', 'Type'], ['amount', 'Amount', money], ['comment', 'Comment'], ['currency', 'Currency']]} />
          : <DataTable id="clearing-entries" title="FUNDING TRANSACTIONS" url="transactions/" params={{ account: open.id }} columns={[['created_at', 'Date'], ['id', 'Transaction ID'], ['type_name', 'Type'], ['amount_processed', 'Amount', money], ['note', 'Comment'], ['currency', 'Currency']]} />}</div>}
    </>
  )
}
