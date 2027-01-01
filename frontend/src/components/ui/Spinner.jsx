export default function Spinner({ text = 'Loading...' }) {
  return <p role="status" className="py-6 text-center">{text}</p>
}
