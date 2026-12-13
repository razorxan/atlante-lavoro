import { useEffect, useRef, useState } from 'react'
import type { Atlas } from '../data/atlas'
import type { Profession } from '../data/bundle'
import { useView } from '../state/store'
import type { ColorFn } from '../viz/color'
import { formatValue } from './format'

/**
 * Vista ad albero equivalente alla treemap (WAI-ARIA tree): frecce su/giù per muoversi,
 * destra/sinistra per espandere/chiudere, Invio per aprire la scheda.
 * Mostra in chiaro gli stessi valori che la mappa codifica con area e colore.
 */
export function TreeView({ atlas, color }: { atlas: Atlas; color: ColorFn }) {
  const { focus, select, selected, setFocus } = useView()
  const [open, setOpen] = useState<Set<string>>(() => new Set(focus ? atlas.ancestors(focus).map((p) => p.code) : []))
  const [active, setActive] = useState<string | null>(null)
  const ref = useRef<HTMLUListElement>(null)

  // Sincronizzazione con la mappa: il fuoco corrente è aperto e attivo nell'albero
  useEffect(() => {
    if (!focus) return
    setOpen((s) => new Set([...s, ...atlas.ancestors(focus).map((p) => p.code)]))
    setActive(focus)
  }, [focus, atlas])

  const roots = atlas.children.get(null) ?? []
  // Elenco piatto dei nodi visibili, nell'ordine di lettura
  const visible: Profession[] = []
  const walk = (ps: Profession[]) => {
    for (const p of ps) {
      visible.push(p)
      if (open.has(p.code)) walk(atlas.children.get(p.code) ?? [])
    }
  }
  walk(roots)
  const current = active ?? visible[0]?.code

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(`[data-code="${CSS.escape(current ?? '')}"]`)?.focus()
  }, [current])

  // Aprire un nodo nell'albero lo porta anche a fuoco nella mappa; chiuderlo risale al genitore
  const toggle = (code: string, v?: boolean) => {
    const opening = v ?? !open.has(code)
    setOpen((s) => {
      const n = new Set(s)
      if (opening) n.add(code)
      else n.delete(code)
      return n
    })
    setFocus(opening ? code : (atlas.byCode.get(code)?.parent ?? null))
  }

  const onKey = (e: React.KeyboardEvent, p: Profession) => {
    const i = visible.findIndex((x) => x.code === p.code)
    const hasKids = (atlas.children.get(p.code) ?? []).length > 0
    switch (e.key) {
      case 'ArrowDown':
        setActive(visible[Math.min(i + 1, visible.length - 1)].code)
        break
      case 'ArrowUp':
        setActive(visible[Math.max(i - 1, 0)].code)
        break
      case 'ArrowRight':
        if (hasKids && !open.has(p.code)) toggle(p.code, true)
        else if (hasKids) setActive(atlas.children.get(p.code)![0].code)
        break
      case 'ArrowLeft':
        if (open.has(p.code)) toggle(p.code, false)
        else if (p.parent) setActive(p.parent)
        break
      case 'Enter':
      case ' ':
        select(p.code)
        break
      default:
        return
    }
    e.preventDefault()
  }

  const occ = atlas.bundle.metrics.occupati
  return (
    <div className="treeview">
      <div className="tv-head" aria-hidden>
        <span>Professione</span>
        <span>Occupati</span>
        <span>{color.metric?.label ?? (color.domain ? 'Compatibilità (0–100)' : '')}</span>
      </div>
      <ul role="tree" aria-label="Gerarchia delle professioni CP2021" ref={ref}>
        {visible.map((p) => {
          const hasKids = (atlas.children.get(p.code) ?? []).length > 0
          const v = color.metric ? p.metrics[color.metric.id] : undefined
          return (
            <li
              key={p.code}
              role="treeitem"
              data-code={p.code}
              aria-level={p.level}
              aria-expanded={hasKids ? open.has(p.code) : undefined}
              aria-selected={selected === p.code}
              tabIndex={p.code === current ? 0 : -1}
              className="tv-row"
              style={{ paddingLeft: 8 + (p.level - 1) * 18 }}
              onKeyDown={(e) => onKey(e, p)}
              onClick={() => {
                setActive(p.code)
                if (hasKids) toggle(p.code)
                else select(p.code)
              }}
            >
              <span className="tv-name">
                <span className="tv-caret" aria-hidden>
                  {hasKids ? (open.has(p.code) ? '▾' : '▸') : '·'}
                </span>
                <span className="tm-code">{p.code}</span> {p.name}
              </span>
              <span className="tv-num">{p.metrics.occupati ? formatValue(occ, p.metrics.occupati) : '—'}</span>
              <span className="tv-num">
                {color.metric ? (
                  <>
                    <span className="tv-swatch" style={color.style(p)} aria-hidden />
                    {formatValue(color.metric, v)}
                  </>
                ) : color.domain ? (
                  <>
                    <span className="tv-swatch" style={color.style(p)} aria-hidden />
                    {(() => {
                      const sc = color.value(p)
                      return sc === undefined ? '—' : Math.round(((sc + 1) / 2) * 100)
                    })()}
                  </>
                ) : null}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
