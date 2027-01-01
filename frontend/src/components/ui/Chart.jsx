import { useState } from 'react'

const COLORS = ['#4fc55b', '#d57171', '#458bc4', '#e2ab3b', '#8e6bbf', '#2c3e48']
const short = (v) => Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })

/** rows: [{ label, ...numbers }], series: [{ key, name, color }], type: bar | line | area | stacked | hbar */
export default function Chart({ rows = [], series, type = 'bar', height = 260 }) {
  const [hover, setHover] = useState(null)
  if (!rows.length) return <p className="py-10 text-center">No data available</p>
  const W = 640, L = 62, B = 34, T = 10, H = height
  const value = (r, s) => Number(r[s.key]) || 0
  const stacked = type === 'stacked'
  const tops = stacked ? rows.map((r) => series.reduce((t, s) => t + value(r, s), 0)) : rows.flatMap((r) => series.map((s) => value(r, s)))
  let max = Math.max(0, ...tops), min = Math.min(0, ...tops)
  if (max === min) max = 1
  const y = (v) => T + ((max - v) / (max - min)) * (H - T - B)
  const step = (W - L - 8) / rows.length
  const ticks = [0, 1, 2, 3, 4].map((i) => min + ((max - min) * i) / 4)
  const every = Math.ceil(rows.length / 8)
  const color = (s, i) => s.color ?? COLORS[i % COLORS.length]
  const lines = type === 'line' || type === 'area'
  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chart of ${series.map((s) => s.name).join(' and ')}`} width="100%">
        {ticks.map((t) => <g key={t}><line x1={L} x2={W} y1={y(t)} y2={y(t)} stroke="#e3e6e8" /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#797979">{short(t)}</text></g>)}
        {lines && series.map((s, i) => {
          const points = rows.map((r, n) => `${L + step * (n + 0.5)},${y(value(r, s))}`)
          return <g key={s.key}>{type === 'area' && <polygon points={`${L + step / 2},${y(0)} ${points.join(' ')} ${L + step * (rows.length - 0.5)},${y(0)}`} fill={color(s, i)} opacity=".2" />}<polyline points={points.join(' ')} fill="none" stroke={color(s, i)} strokeWidth="2" /></g>
        })}
        {rows.map((r, n) => {
          let base = 0
          const width = Math.min(60, (step * 0.7) / (stacked ? 1 : series.length))
          return (
            <g key={n} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(null)}>
              <rect x={L + step * n} y={T} width={step} height={H - T - B} fill={hover === n ? '#00000008' : 'transparent'} />
              {!lines && series.map((s, i) => {
                const v = value(r, s), from = stacked ? base : 0
                base += v
                const x = L + step * (n + 0.5) - (stacked ? width / 2 : (width * series.length) / 2 - i * width)
                return <rect key={s.key} x={x} width={Math.max(1, width - 1)} y={Math.min(y(from), y(from + v))} height={Math.max(0.5, Math.abs(y(from) - y(from + v)))} fill={r.color ?? color(s, i)} />
              })}
              {n % every === 0 && <text x={L + step * (n + 0.5)} y={H - B + 16} textAnchor="middle" fontSize="11" fill="#797979">{String(r.label).slice(0, 14)}</text>}
            </g>
          )
        })}
      </svg>
      {series.length > 1 && <figcaption className="flex justify-center gap-4">{series.map((s, i) => <span key={s.key}><span style={{ background: color(s, i), display: 'inline-block', width: 12, height: 3, verticalAlign: 'middle' }} /> {s.name}</span>)}</figcaption>}
      {hover !== null && <div className="card absolute right-2 top-2 m-0 p-2 text-xs" style={{ pointerEvents: 'none' }}><b>{rows[hover].label}</b>{series.map((s, i) => <div key={s.key} style={{ color: color(s, i) }}>{s.name}: {short(value(rows[hover], s))}</div>)}</div>}
    </figure>
  )
}

export function PieChart({ rows = [], donut }) {
  const total = rows.reduce((t, r) => t + Math.max(0, Number(r.value)), 0)
  if (!total) return <p className="py-10 text-center">No data available</p>
  let at = 0
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <svg viewBox="-1 -1 2 2" width="200" role="img" aria-label="Pie chart" style={{ transform: 'rotate(-90deg)' }}>
        {rows.map((r, i) => {
          const part = Math.max(0, Number(r.value)) / total, a = at * 2 * Math.PI, b = (at + part) * 2 * Math.PI
          at += part
          const fill = COLORS[i % COLORS.length]
          return part > 0.9999 ? <circle key={r.label} r="1" fill={fill} /> : <path key={r.label} fill={fill} d={`M0 0L${Math.cos(a)} ${Math.sin(a)}A1 1 0 ${part > 0.5 ? 1 : 0} 1 ${Math.cos(b)} ${Math.sin(b)}Z`} />
        })}
        {donut && <circle r=".55" fill="#fff" />}
      </svg>
      <ul>{rows.map((r, i) => <li key={r.label}><span style={{ background: COLORS[i % COLORS.length], display: 'inline-block', width: 10, height: 10 }} /> {r.label}: {short(r.value)}</li>)}</ul>
    </div>
  )
}
