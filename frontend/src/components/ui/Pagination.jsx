export default function Pagination({ page, pages, onChange }) {
  const near = [...new Set([1, 2, 3, 4, 5, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages && (pages <= 7 || p <= (page < 5 ? 5 : 1) || Math.abs(p - page) <= 1 || p === pages)).sort((a, b) => a - b)
  return (
    <nav className="pages" aria-label="Pages">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button>
      {near.map((p, i) => (
        <span key={p}>
          {i > 0 && p - near[i - 1] > 1 && <button type="button" disabled>…</button>}
          <button type="button" className={p === page ? 'on' : ''} aria-current={p === page ? 'page' : undefined} onClick={() => onChange(p)}>{p}</button>
        </span>
      ))}
      <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button>
    </nav>
  )
}
