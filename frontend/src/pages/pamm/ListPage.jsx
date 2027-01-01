import { Link } from 'react-router-dom'
import DataTable from '../../components/ui/Table'

export default function ListPage() {
  return <><h2 className="page-title">PAMMs Traders</h2><div className="card"><DataTable id="pamm-traders" title="PAMM Traders" url="pamm-traders/" exportable columns={[['id', 'Client ID', null, { sort: 'id' }], ['name', 'Client Name', null, { sort: 'first_name' }], ['country_name', 'Country'], ['email', 'Email', null, { sort: 'email' }], ['phone', 'Phone', null, { sort: 'phone' }], ['performance_fee', 'Performance Fees', null, { sort: 'performance_fee' }], ['investors', 'Total Investors', null, { sort: 'investors' }], ['manager_name', 'Manager']]} actions={(c) => <Link className="btn" to={`/clients/center/${c.id}?tab=pamm`}>CLIENT</Link>} /></div></>
}
