import { useMemo, useState } from 'react'
import type { Atlas } from '../data/atlas'
import type { Compatibility, Criterion } from '../match/evaluate'
import { PAY_METRIC, useProfile } from '../state/profile'
import { useView } from '../state/store'
import { compareTo } from '../match/similarity'
import { formatValue } from './format'
import { ProfessionPicker } from './ProfessionPicker'
import './profile.css'

/** Dimensioni di stile di vita esposte nel profilo: ogni voce è una metrica del bundle. */
export const LIFESTYLE_GROUPS: [string, string[]][] = [
  ['Ambiente', ['icp_aperto', 'icp_chiuso', 'icp_rumore', 'icp_temperature', 'icp_contaminanti']],
  ['Corpo e schermo', ['icp_seduto', 'icp_in_piedi', 'icp_cammina', 'icp_manuale', 'icp_email']],
  ['Autonomia', ['icp_autonomia', 'icp_liberta_obiettivi', 'icp_regolarita', 'icp_indipendenza']],
  ['Persone', ['icp_pubblico', 'icp_colleghi', 'icp_coordinamento', 'icp_conflitto']],
  ['Pressione e rischio', ['icp_scadenze', 'icp_gravita_errori', 'icp_stress', 'icp_rischio', 'icp_attrezzature_pericolose']],
  ['Contenuto del lavoro', ['icp_ripetitivita', 'icp_varieta', 'icp_creativita', 'icp_sperimentare']],
  ['Prospettive', ['esposizione_genai', 'icp_carriera', 'icp_impiego_sicuro']],
]

const EQF_OPTIONS: [number, string][] = [
  [2, 'EQF 2 — obbligo scolastico'],
  [3, 'EQF 3 — qualifica professionale'],
  [4, 'EQF 4 — diploma'],
  [5, 'EQF 5 — ITS Academy'],
  [6, 'EQF 6 — laurea triennale'],
  [7, 'EQF 7 — laurea magistrale'],
  [8, 'EQF 8 — dottorato'],
]

const WEIGHTS = [-3, -2, -1, 0, 1, 2, 3]

/** Il valore rispetto alle altre unità: dice COSA c'è, non solo se è un bene. */
function level(percentile: number): string {
  if (percentile >= 0.8) return 'molto alto'
  if (percentile >= 0.6) return 'alto'
  if (percentile > 0.4) return 'nella media'
  if (percentile > 0.2) return 'basso'
  return 'molto basso'
}

function percentileTitle(percentile: number): string {
  return `Più alto del ${Math.round(percentile * 100)}% delle unità professionali con il dato`
}

export function ProfilePanel({
  atlas,
  results,
  criteria,
  onClose,
}: {
  atlas: Atlas
  results: Compatibility[]
  criteria: Criterion[]
  onClose(): void
}) {
  const s = useProfile()
  const { select, setFocus } = useView()
  const metrics = atlas.bundle.metrics
  const current = s.currentUnit ? atlas.byCode.get(s.currentUnit) : null
  const currentPay = current?.metrics[PAY_METRIC]

  const included = results.filter((r) => !r.excluded)
  const top = included.filter((r) => r.score !== null || criteria.length > 0).slice(0, 30)

  return (
    <aside className="profile" aria-label="Il tuo profilo">
      <header className="profile-head">
        <h2>Il tuo profilo</h2>
        <button className="detail-close" onClick={onClose} aria-label="Chiudi il profilo">
          ×
        </button>
        <p className="muted small">
          Resta solo in questo browser: nulla viene inviato. <ClearButton />
        </p>
      </header>
      <div className="profile-body">
        <section>
          <h3>Dove sei ora</h3>
          <ProfessionPicker
            atlas={atlas}
            value={s.currentUnit}
            onChange={(c) => s.setCurrentUnit(c)}
            placeholder="La tua professione attuale…"
          />
          {current && (
            <p className="muted small">
              {current.name}: retribuzione media {formatValue(metrics[PAY_METRIC], currentPay)} nel grande gruppo ISCO
              di raccordo{currentPay?.inherited ? ` (${currentPay.inherited})` : ''}.{' '}
              <button className="link" onClick={() => select(current.code)}>
                apri la scheda
              </button>
            </p>
          )}
          {current && <Neighbours atlas={atlas} code={current.code} />}
        </section>

        <section>
          <h3>Economia</h3>
          <KindToggle
            value={s.minPayKind}
            onChange={(k) => s.setMinPay(s.minPay, k)}
            options={[
              ['constraint', 'Vincolo'],
              ['preference', 'Preferenza'],
              ['ignore', 'Indifferente'],
            ]}
          />
          {s.minPayKind === 'constraint' && (
            <label className="field">
              <span>Retribuzione lorda annua minima</span>
              <input
                type="number"
                min={0}
                step={1000}
                inputMode="numeric"
                placeholder="es. 35000"
                value={s.minPay ?? ''}
                onChange={(e) => s.setMinPay(e.target.value === '' ? null : Number(e.target.value))}
              />
            </label>
          )}
          {s.minPayKind === 'preference' && (
            <p className="hint">Le professioni con retribuzione media più alta salgono nel punteggio (peso 2).</p>
          )}
          <p className="hint">
            Confronto <strong>indicativo</strong>: per professione esiste solo la retribuzione media del grande
            gruppo ISCO (Eurostat SES 2022, dipendenti di imprese ≥10 addetti). Non è una garanzia di reddito.
          </p>
        </section>

        <section>
          <h3>Formazione</h3>
          <label className="field">
            <span>Il tuo titolo di studio attuale</span>
            <select value={s.currentEqf ?? ''} onChange={(e) => s.setCurrentEqf(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Non indicato</option>
              {EQF_OPTIONS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Fino a quale livello sei disposto ad arrivare?</span>
            <select value={s.maxEqf ?? ''} onChange={(e) => s.setMaxEqf(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Indifferente</option>
              {EQF_OPTIONS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">
            Esclude le professioni con livello EQF (complessità stimata da INAPP) superiore. Non coincide con il titolo
            legalmente richiesto, che non è disponibile in forma strutturata.
          </p>
        </section>

        <section>
          <h3>Stile di vita</h3>
          <p className="hint">Da «meno» a «più». Il lucchetto trasforma la preferenza in un vincolo con soglia.</p>
          {LIFESTYLE_GROUPS.map(([group, ids]) => (
            <div key={group} className="ls-group">
              <div className="ls-group-title">{group}</div>
              {ids
                .filter((id) => metrics[id])
                .map((id) => (
                  <LifestyleRow key={id} id={id} label={metrics[id].label} isGenai={id === 'esposizione_genai'} />
                ))}
            </div>
          ))}
        </section>

        <section>
          <h3>
            Possibilità compatibili{' '}
            <span className="muted small">
              {included.length} su {results.length} unità professionali
            </span>
          </h3>
          {criteria.length === 0 ? (
            <p className="hint">Indica almeno un vincolo o una preferenza per vedere la mappa ricolorarsi.</p>
          ) : (
            <>
            <p className="hint">Numero a destra: affinità 0–100 con le tue preferenze (rango, non probabilità).</p>
            <ol className="results">
              {top.map((r) => (
                <ResultItem
                  key={r.code}
                  atlas={atlas}
                  r={r}
                  criteria={criteria}
                  currentEqf={s.currentEqf}
                  isCurrent={r.code === s.currentUnit}
                  onOpen={() => {
                    const p = atlas.byCode.get(r.code)!
                    setFocus(p.parent)
                    select(r.code)
                  }}
                />
              ))}
            </ol>
            </>
          )}
        </section>
      </div>
    </aside>
  )
}

function ClearButton() {
  const clear = useProfile((s) => s.clear)
  const [armed, setArmed] = useState(false)
  return armed ? (
    <span>
      Cancellare tutto?{' '}
      <button
        className="link danger"
        onClick={() => {
          clear()
          setArmed(false)
        }}
      >
        sì, cancella
      </button>{' '}
      <button className="link" onClick={() => setArmed(false)}>
        annulla
      </button>
    </span>
  ) : (
    <button className="link" onClick={() => setArmed(true)}>
      Cancella il profilo
    </button>
  )
}

function KindToggle<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange(v: T): void
  options: [T, string][]
}) {
  return (
    <div className="seg seg-small" role="radiogroup">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

function LifestyleRow({ id, label, isGenai }: { id: string; label: string; isGenai: boolean }) {
  const w = useProfile((s) => s.lifestyle[id] ?? 0)
  const limit = useProfile((s) => s.hardLimits[id])
  const setLifestyle = useProfile((s) => s.setLifestyle)
  const setHardLimit = useProfile((s) => s.setHardLimit)
  const max = isGenai ? 1 : 100
  return (
    <div className={`ls-row${w !== 0 || limit ? ' is-set' : ''}`}>
      <div className="ls-label">{label}</div>
      <div className="ls-ctl">
        <div className="ls-weights" role="radiogroup" aria-label={`Preferenza: ${label}`}>
          <span className="ls-end">meno</span>
          {WEIGHTS.map((x) => (
            <button
              key={x}
              role="radio"
              aria-checked={w === x}
              aria-label={x === 0 ? 'indifferente' : `${x > 0 ? 'più' : 'meno'}, peso ${Math.abs(x)}`}
              className={`ls-w ls-w${x}`}
              onClick={() => setLifestyle(id, x)}
            />
          ))}
          <span className="ls-end">più</span>
        </div>
        <button
          className={`ls-lock${limit ? ' on' : ''}`}
          aria-pressed={!!limit}
          title="Rendi non negoziabile"
          onClick={() =>
            setHardLimit(id, limit ? null : w > 0 ? { op: 'min', value: max * 0.5 } : { op: 'max', value: max * 0.5 })
          }
        >
          {limit ? '🔒' : '🔓'}
        </button>
      </div>
      {limit && (
        <div className="ls-limit">
          <select
            value={limit.op}
            onChange={(e) => setHardLimit(id, { ...limit, op: e.target.value as 'min' | 'max' })}
          >
            <option value="max">al massimo</option>
            <option value="min">almeno</option>
          </select>
          <input
            type="range"
            min={0}
            max={max}
            step={max / 20}
            value={limit.value}
            onChange={(e) => setHardLimit(id, { ...limit, value: Number(e.target.value) })}
          />
          <span className="tabnum">{isGenai ? limit.value.toFixed(2) : Math.round(limit.value)}</span>
        </div>
      )}
    </div>
  )
}

function ResultItem({
  atlas,
  r,
  criteria,
  isCurrent,
  onOpen,
  currentEqf,
}: {
  atlas: Atlas
  r: Compatibility
  criteria: Criterion[]
  currentEqf: number | null
  isCurrent: boolean
  onOpen(): void
}) {
  const p = atlas.byCode.get(r.code)!
  const label = useMemo(() => {
    const byId = new Map(criteria.map((c) => [c.id, c]))
    return (id: string) => atlas.bundle.metrics[byId.get(id)?.metric ?? '']?.label ?? id
  }, [atlas, criteria])
  const pros = [...r.contributions].filter((c) => c.contribution > 0.2).sort((a, b) => b.contribution * b.weight - a.contribution * a.weight)
  const cons = [...r.contributions].filter((c) => c.contribution < -0.2).sort((a, b) => a.contribution * a.weight - b.contribution * b.weight)
  const unverifiable = r.constraints.filter((c) => c.status === 'unverifiable')
  const met = r.constraints.filter((c) => c.status === 'met')
  const eqf = p.metrics.eqf?.v
  const gap = currentEqf !== null && eqf !== undefined ? eqf - currentEqf : null
  return (
    <li className="result">
      <button className="result-head" onClick={onOpen}>
        <span className="result-name">
          {p.name}
          {isCurrent && <span className="tag"> la tua professione</span>}
        </span>
        {r.score !== null && (
          <span
            className="result-score tabnum"
            title="Affinità con le preferenze, 0–100: media pesata dei ranghi percentili. Non è una probabilità né un dato osservato."
          >
            {Math.round(((r.score + 1) / 2) * 100)}
          </span>
        )}
      </button>
      <div className="result-why small">
        {pros.slice(0, 3).map((c) => (
          <span key={c.criterionId} className="why why-pro" title={percentileTitle(c.percentile)}>
            + {label(c.criterionId)}: {level(c.percentile)}
          </span>
        ))}
        {cons.slice(0, 2).map((c) => (
          <span key={c.criterionId} className="why why-con" title={percentileTitle(c.percentile)}>
            − {label(c.criterionId)}: {level(c.percentile)}
          </span>
        ))}
        {met.map((c) => (
          <span key={c.criterionId} className="why why-met">
            ✓ {label(c.criterionId)}
          </span>
        ))}
        {gap !== null && gap > 0 && (
          <span className="why why-con">
            richiede riqualificazione: EQF {currentEqf} → {eqf}
          </span>
        )}
        {gap !== null && gap <= 0 && <span className="why why-met">nessun salto di livello EQF</span>}
        {unverifiable.map((c) => (
          <span key={c.criterionId} className="why why-unk">
            ? {label(c.criterionId)} non verificabile
          </span>
        ))}
        {r.coverage < 1 && (
          <span className="why why-unk">dati per il {Math.round(r.coverage * 100)}% dei pesi</span>
        )}
      </div>
    </li>
  )
}

function Neighbours({ atlas, code }: { atlas: Atlas; code: string }) {
  const { select, setFocus } = useView()
  const metrics = atlas.bundle.metrics
  const comps = useMemo(() => {
    const ids = Object.values(metrics)
      .filter((m) => m.sourceId === 'inapp-icp' && m.family === 'stile' && !m.id.startsWith('icp_sintesi'))
      .map((m) => m.id)
    return compareTo(atlas.bundle, code, ids)
  }, [atlas, code, metrics])
  if (!comps.length)
    return <p className="hint">Dati sullo stile di vita non disponibili per la tua professione: confronto non possibile.</p>
  const open = (c: string) => {
    setFocus(atlas.byCode.get(c)!.parent)
    select(c)
  }
  const item = (c: (typeof comps)[number]) => (
    <li key={c.code}>
      <button className="link" onClick={() => open(c.code)}>
        {atlas.byCode.get(c.code)!.name}
      </button>
      <span className="muted small">
        {' '}
        {c.biggest
          .slice(0, 2)
          .map((b) => `${b.delta > 0 ? '↑' : '↓'} ${metrics[b.metric].label.toLowerCase()}`)
          .join(', ')}
      </span>
    </li>
  )
  return (
    <div className="neigh">
      <div className="neigh-col">
        <div className="ls-group-title">Più simili per stile di vita</div>
        <ul>{comps.slice(0, 5).map(item)}</ul>
      </div>
      <div className="neigh-col">
        <div className="ls-group-title">Radicalmente diverse</div>
        <ul>{comps.slice(-5).reverse().map(item)}</ul>
      </div>
      <p className="hint">
        Distanza sui {comps[0].shared} descrittori INAPP di stile di vita in comune, senza considerare il settore o la
        classificazione: le somiglianze possono attraversare mondi diversi.
      </p>
    </div>
  )
}
