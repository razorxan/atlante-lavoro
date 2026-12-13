import type { Atlas } from '../data/atlas'
import type { ColorFn } from '../viz/color'
import { MISSING } from '../viz/color'
import { formatValue } from './format'

export function Legend({ color, atlas, compat }: { color: ColorFn; atlas: Atlas; compat?: boolean }) {
  if (compat)
    return (
      <aside className="legend" aria-label="Legenda del colore">
        <div className="legend-title">Compatibilità con il tuo profilo</div>
        <div className="legend-ramp">
          {color.steps.map((c) => (
            <span key={c} style={{ background: c }} />
          ))}
        </div>
        <div className="legend-ends">
          <span>opposta alle preferenze</span>
          <span>in linea</span>
        </div>
        <div className="legend-missing">
          <span style={{ background: 'repeating-linear-gradient(135deg, #121418 0 4px, #2a2f37 4px 6px)' }} /> esclusa dai
          vincoli
        </div>
        <div className="legend-src">
          Gruppi: colore della migliore unità professionale contenuta. Dati mancanti non penalizzano.
        </div>
      </aside>
    )
  if (!color.metric || !color.domain) return null
  const m = color.metric
  const src = atlas.bundle.sources[m.sourceId]
  return (
    <aside className="legend" aria-label="Legenda del colore">
      <div className="legend-title">{m.label}</div>
      <div className="legend-ramp">
        {color.steps.map((c) => (
          <span key={c} style={{ background: c }} />
        ))}
      </div>
      <div className="legend-ends">
        <span>{formatValue(m, color.domain[0])}</span>
        <span>{formatValue(m, color.domain[1])}</span>
      </div>
      <div className="legend-missing">
        <span style={MISSING} /> non disponibile
      </div>
      <div className="legend-src">
        {src.publisher} · {src.dataset} · {src.referencePeriod}
      </div>
    </aside>
  )
}
