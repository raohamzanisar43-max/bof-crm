import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return <div className="card py-16 text-center"><h2 style={{ fontSize: 40 }}>404</h2><p>This page does not exist.</p><Link className="btn mt-4" to="/">Dashboard</Link></div>
}
