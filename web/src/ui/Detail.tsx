import { useState } from 'react'
import type { Atlas } from '../data/atlas'
import type { MetricDef, MetricValue, Profession } from '../data/bundle'
import { unitDistribution } from '../data/stats'
import { useProfile } from '../state/profile'
import { useView } from '../state/store'
import { formatValue, LEVEL_NAMES } from './format'
import { Sparkline } from './Sparkline'
import './detail.css'

const FAMILIES: [MetricDef['family'], string][] = [
  ['occupazione', 'Occupazione'],
  ['economia', 'Economia'],
  ['stile', 'Stile di vita professionale'],
  ['accesso', 'Accesso'],
  ['prospettive', 'Prospettive'],
]

const STATUS_LABEL: Record<string, string> = {
  observed: 'osservato',
  aggregated: 'aggregato',
  estimated: 'stimato',
  derived: 'derivato',
  inherited: 'ereditato',
}

/** Stato del singolo valore: un riassunto delle unità è un aggregato, qualunque sia lo stato della metrica. */
function valueStatus(m: MetricDef, v: MetricValue | undefined): string {
  if (v?.agg === 'median-units') return 'aggregated'
  return m.status
}

export function Detail({ atlas, code }: { atlas: Atlas; code: string }) {
  const { select, setFocus } = useView()
  const p = atlas.byCode.get(code)
  if (!p) return null
  const trail = atlas.ancestors(code).slice(0, -1)
  const gg = atlas.majorGroupOf(code)
  const nUnits = atlas.units(code).length
  const metrics = Object.values(atlas.bundle.metrics)
  const currentCode = useProfile((s) => s.currentUnit)
  const cmp = currentCode && currentCode !== code ? atlas.byCode.get(currentCode) : undefined

  return (
    <aside className="detail" aria-label={`Scheda: ${p.name}`}>
      <header className="detail-head">
        <div className="detail-kicker">
          {LEVEL_NAMES[p.level]} <span className="tm-code">{p.code}</span>
          {p.isco3 && (
            <span className="badge" title={`Raccordo ufficiale ISTAT con ISCO-08 a 3 cifre: ${p.isco3Name}`}>
              ISCO-08 {p.isco3}
            </span>
          )}
        </div>
        <h2>{p.name}</h2>
        <button className="detail-close" onClick={() => select(null)} aria-label="Chiudi la scheda">
          ×
        </button>
        {trail.length > 0 && (
          <div className="detail-trail">
            {trail.map((a) => (
              <button key={a.code} onClick={() => select(a.code)}>
                {a.name}
              </button>
            ))}
          </div>
        )}
        {p.level < 5 && (
          <button className="detail-explore" onClick={() => setFocus(p.code)}>
            Esplora le {nUnits} unità professionali sulla mappa →
          </button>
        )}
      </header>

      <div className="detail-body">
        {cmp && (
          <p className="cmp-note small">
            <span className="cmp-ring" aria-hidden /> confronto con la tua professione: {cmp.name}
          </p>
        )}
        {p.description && <p className="detail-desc">{p.description}</p>}
        {p.examples && p.examples.length > 0 && <Examples items={p.examples} />}
        {p.riasec && (
          <p className="detail-riasec">
            <span className="muted">Profilo di interessi (RIASEC, INAPP):</span> {p.riasec.join(' · ')}
          </p>
        )}

        {FAMILIES.map(([fam, title]) => {
          const ms = metrics.filter((m) => m.family === fam)
          if (!ms.length) return null
          return (
            <section key={fam} className="detail-section">
              <h3>{title}</h3>
              {fam === 'occupazione' && <Employment atlas={atlas} p={p} gg={gg} />}
              {fam === 'occupazione' ? null : (
                <div className="metric-list">
                  {ms.map((m) => (
                    <MetricRow key={m.id} atlas={atlas} p={p} m={m} cmp={cmp} />
                  ))}
                </div>
              )}
              {fam === 'accesso' && p.eqfDetail && (
                <p className="muted small">
                  EQF per dimensione — conoscenze {p.eqfDetail.conoscenza}, abilità {p.eqfDetail.abilita}, competenza{' '}
                  {p.eqfDetail.competenza}.
                </p>
              )}
            </section>
          )
        })}
        <section className="detail-section">
          <h3>Non ancora disponibile</h3>
          <p className="muted small">
            Distribuzione e percentili delle retribuzioni per professione, redditi da lavoro autonomo, lavoro da
            remoto, domanda di assunzioni e occupati sotto il grande gruppo non sono pubblicati in forma aperta a
            questo livello. Vedi <a href="#/metodologia">metodologia e fonti</a>.
          </p>
        </section>
      </div>
    </aside>
  )
}

function Examples({ items }: { items: string[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 18)
  return (
    <div className="examples">
      <div className="muted small">Denominazioni ({items.length})</div>
      <ul>
        {shown.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      {items.length > shown.length && (
        <button className="link" onClick={() => setAll(true)}>
          mostra tutte
        </button>
      )}
    </div>
  )
}

function Employment({ atlas, p, gg }: { atlas: Atlas; p: Profession; gg: Profession }) {
  const occ = atlas.bundle.metrics.occupati
  const year = atlas.bundle.referenceYear
  if (p.level > 1) {
    return (
      <p className="muted small">
        Occupati <strong>non pubblicati</strong> a questo livello. Il grande gruppo di appartenenza ({gg.name}) conta{' '}
        {formatValue(occ, gg.metrics.occupati)} occupati nel {year}, ma ISTAT non ne pubblica la ripartizione interna.
      </p>
    )
  }
  const series = p.series?.occupati ?? []
  const areas = Object.entries(p.byArea ?? {})
  const maxArea = Math.max(...areas.map(([, v]) => v))
  return (
    <div className="metric-list">
      {['occupati', 'quota_occupati', 'occupati_donne', 'quota_donne'].map((id) => (
        <MetricRow key={id} atlas={atlas} p={p} m={atlas.bundle.metrics[id]} />
      ))}
      {series.length > 1 && (
        <figure className="mini-fig">
          <figcaption className="muted small">
            Occupati {series[0].t}–{series[series.length - 1].t} (migliaia; 2018–2020 ricostruiti da ISTAT)
          </figcaption>
          <Sparkline points={series} />
        </figure>
      )}
      {areas.length > 0 && (
        <figure className="mini-fig">
          <figcaption className="muted small">Occupati per ripartizione, {year}</figcaption>
          {areas.map(([a, v]) => (
            <div key={a} className="hbar">
              <span className="hbar-label">{a}</span>
              <span className="hbar-track">
                <span className="hbar-fill" style={{ width: `${(100 * v) / maxArea}%` }} />
              </span>
              <span className="hbar-val">{formatValue(occ, v)}</span>
            </div>
          ))}
        </figure>
      )}
    </div>
  )
}

function MetricRow({ atlas, p, m, cmp }: { atlas: Atlas; p: Profession; m: MetricDef; cmp?: Profession }) {
  const cv = cmp?.metrics[m.id]
  const [open, setOpen] = useState(false)
  const val = p.metrics[m.id]
  const range = p.ranges?.[m.id]
  const src = atlas.bundle.sources[m.sourceId]
  const dist = m.scale || m.family === 'economia' ? unitDistribution(atlas, m.id) : null
  const [lo, hi] = m.scale ?? (dist ? [dist.sorted[0], dist.sorted[dist.sorted.length - 1]] : [0, 1])
  const pct = (x: number) => `${Math.max(0, Math.min(100, (100 * (x - lo)) / (hi - lo || 1)))}%`

  return (
    <div className={`metric${val || range ? '' : ' metric-missing'}`}>
      <button className="metric-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="metric-label">{m.label}</span>
        <span className="metric-value">
          {!val && range ? `${formatValue(m, range.min)} – ${formatValue(m, range.max)}` : formatValue(m, val)}
        </span>
      </button>
      {val && dist && (
        <div className="metric-bar" aria-hidden>
          {val.min !== undefined && val.max !== undefined && (
            <span
              className="metric-range"
              style={{ left: pct(val.min), width: `calc(${pct(val.max)} - ${pct(val.min)})` }}
              title="Da minimo a massimo tra le unità professionali"
            />
          )}
          <span className="metric-median" style={{ left: pct(dist.median) }} title="Mediana delle unità professionali" />
          {cv && <span className="metric-cmp" style={{ left: pct(cv.v) }} title={`${cmp!.name}: ${formatValue(m, cv)}`} />}
          <span className="metric-dot" style={{ left: pct(val.v) }} />
        </div>
      )}
      <div className="metric-tags">
        {val && <span className={`tag tag-${valueStatus(m, val)}`}>{STATUS_LABEL[valueStatus(m, val)]}</span>}
        {val?.inherited && (
          <span className="tag tag-inherited" title={val.inheritedName}>
            ereditato da {val.inherited}
          </span>
        )}
        {val?.agg === 'median-units' && (
          <span className="tag">
            mediana non ponderata di {val.n}/{val.of} unità
            {val.min !== undefined && ` · da ${formatValue(m, val.min)} a ${formatValue(m, val.max)}`}
          </span>
        )}
        {val?.agg === 'uniform' && <span className="tag">identico per tutte le {val.of} unità</span>}
        {!val && range && (
          <span className="tag tag-inherited">
            varia tra {formatValue(m, range.min)} e {formatValue(m, range.max)}: le unità appartengono a gruppi ISCO diversi
          </span>
        )}
        {!val && !range && <span className="tag">non disponibile</span>}
        {cv && <span className="tag tag-cmp">la tua: {formatValue(m, cv)}</span>}
      </div>
      {open && (
        <div className="prov">
          <p>{m.description}</p>
          {m.question && (
            <p>
              <span className="muted">Domanda {m.item}:</span> «{m.question}»
            </p>
          )}
          <dl>
            <dt>Fonte</dt>
            <dd>
              <a href={src.url} target="_blank" rel="noreferrer">
                {src.publisher} — {src.dataset}
              </a>
            </dd>
            <dt>Periodo</dt>
            <dd>{src.referencePeriod}</dd>
            <dt>Livello nativo</dt>
            <dd>{src.nativeGranularity}</dd>
            <dt>Popolazione</dt>
            <dd>{src.population}</dd>
            <dt>Licenza</dt>
            <dd>{src.license}</dd>
          </dl>
          <ul className="prov-limits">
            {src.limitations.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
