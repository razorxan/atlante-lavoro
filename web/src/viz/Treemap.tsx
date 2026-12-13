import { hierarchy, treemap, treemapSquarify, type HierarchyRectangularNode } from 'd3'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Atlas } from '../data/atlas'
import { unitWeight } from '../data/atlas'
import type { Profession } from '../data/bundle'
import { useView } from '../state/store'
import type { ColorFn } from './color'
import './treemap.css'

interface Node {
  p: Profession | null
  children?: Node[]
  weight?: number
}

/** Albero fino a due livelli sotto il fuoco; i pesi vengono dalle unità professionali. */
function subtree(atlas: Atlas, focus: string | null, mode: 'occupati' | 'unita'): Node {
  const weightOf = (p: Profession) =>
    atlas.units(p.code).reduce((s, u) => s + unitWeight(atlas, u, mode), 0)
  const kids = atlas.children.get(focus) ?? []
  return {
    p: focus ? atlas.byCode.get(focus)! : null,
    children: kids.map((k) => {
      const gk = atlas.children.get(k.code) ?? []
      return gk.length
        ? { p: k, children: gk.map((g) => ({ p: g, weight: weightOf(g) })) }
        : { p: k, weight: weightOf(k) }
    }),
  }
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

const fmtThousands = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 })

export function Treemap({
  atlas,
  color,
  onHover,
  current,
}: {
  atlas: Atlas
  color: ColorFn
  onHover(p: Profession | null, ev?: React.MouseEvent): void
  /** Professione attuale del profilo: evidenziata insieme ai suoi antenati. */
  current?: string | null
}) {
  const isCurrent = (code: string) => !!current && (current === code || current.startsWith(code + '.'))
  const { focus, areaMode, zoomFrom, setFocus, select, selected } = useView()
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  const stageRef = useRef<HTMLDivElement>(null)

  const root = useMemo(() => {
    if (!w || !h) return null
    const hr = hierarchy<Node>(subtree(atlas, focus, areaMode))
      .sum((d) => d.weight ?? 0)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    return treemap<Node>()
      .tile(treemapSquarify.ratio(1.3))
      .size([w, h])
      .paddingOuter(3)
      .paddingTop((d) => (d.depth === 1 ? 22 : 0))
      .paddingInner(2)
      .round(true)(hr)
  }, [atlas, focus, areaMode, w, h])

  // Zoom semantico: il nuovo livello parte dal rettangolo cliccato ed espande a tutto schermo
  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el || !zoomFrom) return
    const { x, y, w: zw, h: zh, dir } = zoomFrom
    el.style.transition = 'none'
    el.style.opacity = '0.4'
    el.style.transform =
      dir === 'in'
        ? `translate(${x * 100}%, ${y * 100}%) scale(${zw}, ${zh})`
        : `translate(${(-x / zw) * 100}%, ${(-y / zh) * 100}%) scale(${1 / zw}, ${1 / zh})`
    void el.offsetWidth
    el.style.transition = 'transform 420ms cubic-bezier(.2,.7,.2,1), opacity 300ms'
    el.style.transform = 'none'
    el.style.opacity = '1'
  }, [focus, zoomFrom])

  useEffect(() => onHover(null), [focus, onHover])

  if (!root)
    return <div ref={ref} className="tm" />

  const groups = root.children ?? []
  const enter = (n: HierarchyRectangularNode<Node>) => {
    const p = n.data.p!
    const hasKids = (atlas.children.get(p.code) ?? []).length > 0
    if (!hasKids) return select(p.code)
    setFocus(p.code, { x: n.x0 / w, y: n.y0 / h, w: (n.x1 - n.x0) / w, h: (n.y1 - n.y0) / h, dir: 'in' })
  }

  return (
    <div ref={ref} className="tm" role="presentation">
      <div ref={stageRef} className="tm-stage">
        {groups.map((g) => {
          const p = g.data.p!
          const gw = g.x1 - g.x0
          const gh = g.y1 - g.y0
          const leafGroup = !g.children
          const occ = p.metrics.occupati?.v
          return (
            <div
              key={p.code}
              className={`tm-group${leafGroup ? ' tm-leafgroup' : ''}${selected === p.code ? ' is-selected' : ''}${isCurrent(p.code) ? ' is-current' : ''}`}
              style={{ left: g.x0, top: g.y0, width: gw, height: gh, ...(leafGroup ? color.style(p) : {}) }}
              onClick={() => enter(g)}
              onMouseMove={(e) => leafGroup && onHover(p, e)}
              onMouseLeave={() => onHover(null)}
            >
              <div className="tm-group-label" title={p.name}>
                {!leafGroup && gw > 90 && (
                  <button
                    className="tm-info"
                    aria-label={`Apri la scheda di ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      select(p.code)
                    }}
                  >
                    i
                  </button>
                )}
                <span className="tm-code">{p.code}</span> {gw > 70 ? p.name : ''}
                {occ !== undefined && gw > 160 && (
                  <span className="tm-occ"> · {fmtThousands.format(occ * 1000)} occupati</span>
                )}
              </div>
              {g.children?.map((c) => {
                const cp = c.data.p!
                const cw = c.x1 - c.x0
                const ch = c.y1 - c.y0
                return (
                  <div
                    key={cp.code}
                    className={`tm-tile${selected === cp.code ? ' is-selected' : ''}${isCurrent(cp.code) ? ' is-current' : ''}`}
                    style={{ left: c.x0 - g.x0, top: c.y0 - g.y0, width: cw, height: ch, ...color.style(cp) }}
                    onMouseMove={(e) => onHover(cp, e)}
                    onClick={(e) => {
                      e.stopPropagation()
                      // Le unità professionali visibili si aprono direttamente nella scheda
                      if ((atlas.children.get(cp.code) ?? []).length === 0) select(cp.code)
                      else enter(g)
                    }}
                  >
                    {cw > 54 && ch > 26 && (
                      <span className="tm-tile-label" style={{ color: color.ink(cp) }}>
                        {cp.name}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}
