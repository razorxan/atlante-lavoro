import type { Atlas } from '../data/atlas'
import { COMPAT, useView } from '../state/store'
import { ProfessionPicker } from './ProfessionPicker'

const FAMILY_LABEL: Record<string, string> = {
  occupazione: 'Occupazione',
  economia: 'Economia',
  stile: 'Stile di vita',
  accesso: 'Accesso',
  prospettive: 'Prospettive',
}

export function Toolbar({ atlas, onHelp }: { atlas: Atlas; onHelp: () => void }) {
  const { colorMetric, setColorMetric, areaMode, setAreaMode, profileOpen, setProfileOpen, setFocus, select, viewMode, setViewMode } = useView()
  const metrics = Object.values(atlas.bundle.metrics)
  const families = [...new Set(metrics.map((m) => m.family))]
  return (
    <header className="toolbar">
      <h1 className="brand">
        Atlante del lavoro <span>italiano</span>
      </h1>
      <div className="toolbar-search">
        <ProfessionPicker
          atlas={atlas}
          value={null}
          unitsOnly={false}
          clearOnPick
          placeholder="Cerca una professione o una denominazione (es. pasticciere)…"
          onChange={(code) => {
            if (!code) return
            const p = atlas.byCode.get(code)!
            setFocus(p.level === 5 ? p.parent : code)
            select(code)
          }}
        />
      </div>
      <div className="toolbar-controls">
        <button className={`btn-primary${profileOpen ? ' on' : ''}`} onClick={() => setProfileOpen(!profileOpen)} aria-pressed={profileOpen}>
          Trova il tuo posto
        </button>
        <button className="btn help-btn" onClick={onHelp}>
          Come si usa
        </button>
        <label className="ctl">
          <span>Colore</span>
          <select value={colorMetric ?? ''} onChange={(e) => setColorMetric(e.target.value || null)}>
            <option value="">Automatico</option>
            <option value={COMPAT}>Compatibilità con il profilo</option>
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
        <div className="ctl seg" role="radiogroup" aria-label="Vista">
          <button role="radio" aria-checked={viewMode === 'universo'} onClick={() => setViewMode('universo')}>
            Universo
          </button>
          <button role="radio" aria-checked={viewMode === 'mappa'} onClick={() => setViewMode('mappa')}>
            Mappa
          </button>
          <button role="radio" aria-checked={viewMode === 'dispersione'} onClick={() => setViewMode('dispersione')}>
            Dispersione
          </button>
          <button role="radio" aria-checked={viewMode === 'elenco'} onClick={() => setViewMode('elenco')}>
            Elenco
          </button>
        </div>
        {viewMode === 'mappa' && (
          <div className="ctl seg" role="radiogroup" aria-label="Area delle tessere">
            <span>Area</span>
            <button role="radio" aria-checked={areaMode === 'occupati'} onClick={() => setAreaMode('occupati')}>
              Occupati
            </button>
            <button role="radio" aria-checked={areaMode === 'unita'} onClick={() => setAreaMode('unita')}>
              Unità professionali
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
