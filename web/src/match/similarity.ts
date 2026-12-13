import type { Bundle } from '../data/bundle'

export interface Comparison {
  code: string
  /** Distanza quadratica media sui descrittori condivisi, normalizzata sulla scala (0 = identici, 1 = opposti). */
  distance: number
  shared: number
  /** Descrittori con la differenza maggiore (valore altra − valore di riferimento, in unità della scala). */
  biggest: { metric: string; delta: number }[]
}

/**
 * Confronta un'unità professionale con tutte le altre sui descrittori indicati.
 * Usa solo i descrittori presenti in entrambe; esclude chi ne condivide meno del 70%.
 * Non pesa per occupati e non usa il codice CP: può trovare somiglianze tra professioni
 * lontanissime nella classificazione.
 */
export function compareTo(bundle: Bundle, code: string, metrics: string[]): Comparison[] {
  const units = bundle.professions.filter((p) => p.level === 5)
  const me = units.find((p) => p.code === code)
  if (!me) return []
  const mine = metrics.filter((m) => me.metrics[m] !== undefined)
  const minShared = Math.max(2, Math.ceil(mine.length * 0.7))
  const range = (m: string) => {
    const s = bundle.metrics[m]?.scale
    return s ? s[1] - s[0] : 1
  }
  const out: Comparison[] = []
  for (const u of units) {
    if (u.code === code) continue
    const deltas: { metric: string; delta: number }[] = []
    for (const m of mine) {
      const v = u.metrics[m]?.v
      if (v !== undefined) deltas.push({ metric: m, delta: v - me.metrics[m].v })
    }
    if (deltas.length < minShared) continue
    const ms = deltas.reduce((s, d) => s + (d.delta / range(d.metric)) ** 2, 0) / deltas.length
    out.push({
      code: u.code,
      distance: Math.sqrt(ms),
      shared: deltas.length,
      biggest: [...deltas].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3),
    })
  }
  return out.sort((a, b) => a.distance - b.distance)
}
