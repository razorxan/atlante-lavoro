import type { Atlas } from '../data/atlas'
import { useView } from '../state/store'

export function Breadcrumb({ atlas }: { atlas: Atlas }) {
  const { focus, setFocus } = useView()
  const trail = focus ? atlas.ancestors(focus) : []
  const up = (code: string | null) => setFocus(code, { x: 0, y: 0, w: 0.5, h: 0.5, dir: 'out' })
  return (
    <nav className="crumbs" aria-label="Percorso nella gerarchia">
      <button className="crumb" onClick={() => up(null)} aria-current={focus === null ? 'page' : undefined}>
        Tutti gli occupati
      </button>
      {trail.map((p) => (
        <span key={p.code} className="crumb-wrap">
          <span className="crumb-sep" aria-hidden>›</span>
          <button className="crumb" onClick={() => up(p.code)} aria-current={p.code === focus ? 'page' : undefined}>
            <span className="tm-code">{p.code}</span> {p.name}
          </button>
        </span>
      ))}
    </nav>
  )
}
