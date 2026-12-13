import { extent, line, scaleLinear } from 'd3'
import { useState } from 'react'

const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 })

/** Serie temporale compatta con tooltip a mirino. Un solo asse, nessun riempimento. */
export function Sparkline({ points }: { points: { t: string; v: number }[] }) {
  const W = 320
  const H = 70
  const pad = { l: 4, r: 4, t: 8, b: 16 }
  const [hover, setHover] = useState<number | null>(null)
  const x = scaleLinear().domain([0, points.length - 1]).range([pad.l, W - pad.r])
  const [lo, hi] = extent(points, (d) => d.v) as [number, number]
  const y = scaleLinear().domain([lo * 0.97, hi * 1.03]).range([H - pad.b, pad.t])
  const d = line<{ t: string; v: number }>()
    .x((_, i) => x(i))
    .y((p) => y(p.v))(points)!
  const h = hover !== null ? points[hover] : null
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="spark"
      role="img"
      aria-label={`Serie ${points[0].t}–${points[points.length - 1].t}: da ${nf.format(points[0].v)} a ${nf.format(points[points.length - 1].v)} migliaia`}
      onMouseMove={(e) => {
        const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
        const i = Math.round(x.invert(((e.clientX - r.left) / r.width) * W))
        setHover(Math.max(0, Math.min(points.length - 1, i)))
      }}
      onMouseLeave={() => setHover(null)}
    >
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#474747" />
      <path d={d} fill="none" stroke="#338ced" strokeWidth={2} />
      {points.map((p, i) => (
        <text key={p.t} x={x(i)} y={H - 3} fontSize={9} fill="#9c9c9c" textAnchor="middle">
          {i === 0 || i === points.length - 1 || i === hover ? p.t : ''}
        </text>
      ))}
      {h && hover !== null && (
        <g>
          <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="#666" strokeDasharray="2 2" />
          <circle cx={x(hover)} cy={y(h.v)} r={4} fill="#338ced" stroke="#121418" strokeWidth={2} />
          <text x={Math.min(x(hover) + 6, W - 70)} y={pad.t + 4} fontSize={10} fill="#efefef">
            {nf.format(h.v * 1000)}
          </text>
        </g>
      )}
    </svg>
  )
}
