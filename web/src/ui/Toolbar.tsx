import type { Atlas } from '../data/atlas'
import { useView } from '../state/store'

const FAMILY_LABEL: Record<string, string> = {
  occupazione: 'Occupazione',
  economia: 'Economia',
  stile: 'Stile di vita',
  accesso: 'Accesso',
  prospettive: 'Prospettive',
}

export function Toolbar({ atlas }: { atlas: Atlas }) {
  const { colorMetric, setColorMetric, areaMode, setAreaMode } = useView()
  const metrics = Object.values(atlas.bundle.metrics)
  const families = [...new Set(metrics.map((m) => m.family))]
  return (
    <header className="toolbar">
      <h1 className="brand">
        Atlante del lavoro <span>italiano</span>
      </h1>
      <div className="toolbar-controls">
        <label className="ctl">
          <span>Colore</span>
          <select value={colorMetric ?? ''} onChange={(e) => setColorMetric(e.target.value || null)}>
            <option value="">Nessuno</option>
            {families.map((f) => (
              <optgroup key={f} label={FAMILY_LABEL[f] ?? f}>
                {metrics
                  .filter((m) => m.family === f)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="ctl seg" role="radiogroup" aria-label="Area delle tessere">
          <span>Area</span>
          <button role="radio" aria-checked={areaMode === 'occupati'} onClick={() => setAreaMode('occupati')}>
            Occupati
          </button>
          <button role="radio" aria-checked={areaMode === 'unita'} onClick={() => setAreaMode('unita')}>
            Unità professionali
          </button>
        </div>
      </div>
    </header>
  )
}
