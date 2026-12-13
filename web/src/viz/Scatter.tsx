import { scaleLinear } from 'd3'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Atlas } from '../data/atlas'
import type { Profession } from '../data/bundle'
import { useView } from '../state/store'
import { formatValue } from '../ui/format'
import type { ColorFn } from './color'
import './scatter.css'

/**
 * Dispersione delle unità professionali su due metriche native delle unità.
 * Le unità senza uno dei due valori non vengono disegnate (non si inventa una posizione):
 * il loro numero è dichiarato. Nessun jitter: valori uguali si sovrappongono e
 * l'opacità ne rivela la densità.
 */
export function Scatter({
  atlas,
  color,
  onHover,
  current,
}: {
  atlas: Atlas
  color: ColorFn
  onHover(p: Profession | null, ev?: React.MouseEvent): void
  current?: string | null
}) {
  const { focus, select, selected } = useView()
  const unitMetrics = useMemo(
    () => Object.values(atlas.bundle.metrics).filter((m) => atlas.bundle.professions.some((p) => p.level === 5 && p.metrics[m.id])),
    [atlas],
  )
  const [xId, setX] = useState(() => (atlas.bundle.metrics.icp_email ? 'icp_email' : unitMetrics[0]?.id))
  const [yId, setY] = useState(() => (atlas.bundle.metrics.icp_autonomia ? 'icp_autonomia' : unitMetrics[1]?.id))
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const xm = atlas.bundle.metrics[xId]
  const ym = atlas.bundle.metrics[yId]
  const inScope = focus ? atlas.units(focus) : atlas.bundle.professions.filter((p) => p.level === 5)
  const all = atlas.bundle.professions.filter((p) => p.level === 5)
  const pts = all.filter((p) => p.metrics[xId] && p.metrics[yId])
  const scopeSet = new Set(inScope.map((p) => p.code))
  const missing = inScope.filter((p) => !(p.metrics[xId] && p.metrics[yId])).length

  const pad = { l: 56, r: 16, t: 12, b: 44 }
  const ext = (id: string) => {
    const m = atlas.bundle.metrics[id]
    if (m.scale) return m.scale
    const vs = pts.map((p) => p.metrics[id].v)
    return [Math.min(...vs), Math.max(...vs)] as [number, number]
  }
  const x = scaleLinear().domain(ext(xId)).nice().range([pad.l, Math.max(pad.l + 10, size.w - pad.r)])
  const y = scaleLinear().domain(ext(yId)).nice().range([Math.max(pad.t + 10, size.h - pad.b), pad.t])

  const picker = (value: string, set: (v: string) => void, label: string) => (
    <label className="ctl">
      <span>{label}</span>
      <select value={value} onChange={(e) => set(e.target.value)}>
        {unitMetrics.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  )

  return (
    <div className="scatter">
      <div className="scatter-ctl">
        {picker(xId, setX, 'Asse orizzontale')}
        {picker(yId, setY, 'Asse verticale')}
        <span className="muted small">
          {focus ? `Evidenziate le ${inScope.length} unità del nodo corrente. ` : ''}
          {missing > 0 && `${missing} unità senza uno dei due valori non sono disegnate.`}
          {(xm?.status === 'aggregated' || ym?.status === 'aggregated' || xm?.status === 'derived' || ym?.status === 'derived') &&
            ' Un asse usa valori ereditati da gruppi ISCO: professioni diverse condividono la stessa coordinata.'}
        </span>
      </div>
      <div className="scatter-plot" ref={ref}>
        {size.w > 0 && (
          <svg width={size.w} height={size.h} role="img" aria-label={`Dispersione: ${xm?.label} contro ${ym?.label}`}>
            {x.ticks(6).map((t) => (
              <g key={`x${t}`}>
                <line x1={x(t)} x2={x(t)} y1={pad.t} y2={size.h - pad.b} stroke="#22262d" />
                <text x={x(t)} y={size.h - pad.b + 16} textAnchor="middle" className="axis-tick">
                  {formatValue(xm, t)}
                </text>
              </g>
            ))}
            {y.ticks(6).map((t) => (
              <g key={`y${t}`}>
                <line x1={pad.l} x2={size.w - pad.r} y1={y(t)} y2={y(t)} stroke="#22262d" />
                <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="axis-tick">
                  {formatValue(ym, t)}
                </text>
              </g>
            ))}
            <text x={(pad.l + size.w - pad.r) / 2} y={size.h - 8} textAnchor="middle" className="axis-title">
              {xm?.label} →
            </text>
            <text transform={`translate(14 ${(pad.t + size.h - pad.b) / 2}) rotate(-90)`} textAnchor="middle" className="axis-title">
              {ym?.label} →
            </text>
            {pts.map((p) => {
              const inS = scopeSet.has(p.code)
              const st = color.style(p)
              const fill = typeof st.background === 'string' && st.background.startsWith('#') ? st.background : '#6b7280'
              const isSel = selected === p.code
              const isCur = current === p.code
              return (
                <circle
                  key={p.code}
                  cx={x(p.metrics[xId].v)}
                  cy={y(p.metrics[yId].v)}
                  r={isSel || isCur ? 7 : 4.5}
                  fill={fill}
                  fillOpacity={inS ? 0.8 : 0.12}
                  stroke={isCur ? '#fff' : isSel ? '#f2a600' : '#121418'}
                  strokeWidth={isSel || isCur ? 2 : 1}
                  className="dot"
                  onMouseMove={(e) => onHover(p, e)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => select(p.code)}
                />
              )
            })}
          </svg>
        )}
      </div>
    </div>
  )
}
