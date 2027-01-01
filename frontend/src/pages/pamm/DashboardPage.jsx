import DataTable from '../../components/ui/Table'
import { money } from '../../utils/formatters'

export default function DashboardPage() {
  return <><h2 className="page-title">PAMM Dashboard</h2><div className="card"><DataTable id="pamm-dashboard" title="By Platform" url="pamm-dashboard/" exportable search={false} columns={[['name', 'Name'], ['total_traders', 'Total Traders'], ['trader_accounts', 'Total Trader Accounts'], ['total_investors', 'Total Investors'], ['investor_accounts', 'Total Investor Accounts'], ['open_periods', 'Current Open Periods'], ['total_periods', 'Total Periods'], ['total_fees', 'Total Performance Fees', money], ['fee_transactions', 'Total Performance Fees Transactions']]} /></div></>
}
