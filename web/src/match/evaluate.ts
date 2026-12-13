/**
 * Motore di compatibilità spiegabile (nessun modello opaco).
 *
 * Per ogni unità professionale:
 * - ogni VINCOLO (min/max su una metrica) è soddisfatto, violato o non verificabile
 *   (dato mancante). Solo una violazione esclude.
 * - ogni PREFERENZA (più/meno di una metrica, con peso) contribuisce in [-1, 1] in base
 *   al rango percentile del valore tra tutte le unità con il dato. Il punteggio è la media
 *   pesata dei contributi DISPONIBILI; la copertura è peso disponibile / peso totale.
 *   Un dato mancante non abbassa il punteggio: abbassa la copertura, che è mostrata.
 */
import type { Bundle } from '../data/bundle'

export interface ConstraintCriterion {
  id: string
  metric: string
  kind: 'constraint'
  op: 'min' | 'max'
  value: number
}

export interface PreferenceCriterion {
  id: string
  metric: string
  kind: 'preference'
  direction: 'more' | 'less'
  /** 0 = indifferente. */
  weight: number
}

export type Criterion = ConstraintCriterion | PreferenceCriterion

export interface Profile {
  criteria: Criterion[]
}

export interface ConstraintResult {
  criterionId: string
  status: 'met' | 'violated' | 'unverifiable'
  value?: number
}

export interface Contribution {
  criterionId: string
  value: number
  /** Rango percentile del valore tra le unità con dato (0–1). */
  percentile: number
  /** In [-1, 1]: positivo = va nella direzione desiderata. */
  contribution: number
  weight: number
}

export interface Compatibility {
  code: string
  excluded: boolean
  /** Media pesata dei contributi disponibili, in [-1, 1]; null se nessuna preferenza è valutabile. */
  score: number | null
  /** Quota del peso delle preferenze per cui esiste il dato (1 se non ci sono preferenze). */
  coverage: number
  constraints: ConstraintResult[]
  contributions: Contribution[]
  /** Preferenze non valutabili per mancanza di dati. */
  missing: string[]
}

function rankFn(values: number[]): (v: number) => number {
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  return (v) => {
    // ricerca binaria di lower e upper bound: rango medio per i pari merito
    let lo = 0
    let hi = n
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (sorted[m] < v) lo = m + 1
      else hi = m
    }
    const below = lo
    hi = n
    while (lo < hi) {
      const m = (lo + hi) >> 1
      if (sorted[m] <= v) lo = m + 1
      else hi = m
    }
    const equal = lo - below
    return (below + equal / 2) / n
  }
}

export function evaluate(profile: Profile, bundle: Bundle): Compatibility[] {
  const units = bundle.professions.filter((p) => p.level === 5)
  const prefs = profile.criteria.filter((c): c is PreferenceCriterion => c.kind === 'preference' && c.weight > 0)
  const cons = profile.criteria.filter((c): c is ConstraintCriterion => c.kind === 'constraint')

  const ranks = new Map<string, (v: number) => number>()
  for (const c of prefs) {
    if (ranks.has(c.metric)) continue
    const vals = units.map((u) => u.metrics[c.metric]?.v).filter((v): v is number => v !== undefined)
    ranks.set(c.metric, rankFn(vals))
  }
  const totalWeight = prefs.reduce((s, c) => s + c.weight, 0)

  const results = units.map((u): Compatibility => {
    const constraints = cons.map((c): ConstraintResult => {
      const v = u.metrics[c.metric]?.v
      if (v === undefined) return { criterionId: c.id, status: 'unverifiable' }
      const ok = c.op === 'min' ? v >= c.value : v <= c.value
      return { criterionId: c.id, status: ok ? 'met' : 'violated', value: v }
    })
    const contributions: Contribution[] = []
    const missing: string[] = []
    for (const c of prefs) {
      const v = u.metrics[c.metric]?.v
      if (v === undefined) {
        missing.push(c.id)
        continue
      }
      const percentile = ranks.get(c.metric)!(v)
      const signed = 2 * percentile - 1
      contributions.push({
        criterionId: c.id,
        value: v,
        percentile,
        contribution: c.direction === 'more' ? signed : -signed,
        weight: c.weight,
      })
    }
    const availWeight = contributions.reduce((s, c) => s + c.weight, 0)
    return {
      code: u.code,
      excluded: constraints.some((c) => c.status === 'violated'),
      score: availWeight > 0 ? contributions.reduce((s, c) => s + c.contribution * c.weight, 0) / availWeight : null,
      coverage: totalWeight > 0 ? availWeight / totalWeight : 1,
      constraints,
      contributions,
      missing,
    }
  })

  return results.sort(
    (a, b) =>
      Number(a.excluded) - Number(b.excluded) ||
      (b.score ?? -Infinity) - (a.score ?? -Infinity) ||
      b.coverage - a.coverage,
  )
}
