import type { Atlas } from './atlas'

/** Distribuzione di una metrica tra le unità professionali (per confronti e percentili). */
export interface UnitDistribution {
  sorted: number[]
  median: number
}

const cache = new WeakMap<Atlas, Map<string, UnitDistribution | null>>()

export function unitDistribution(atlas: Atlas, metricId: string): UnitDistribution | null {
  let m = cache.get(atlas)
  if (!m) cache.set(atlas, (m = new Map()))
  if (m.has(metricId)) return m.get(metricId)!
  const vals = atlas.bundle.professions
    .filter((p) => p.level === 5)
    .map((p) => p.metrics[metricId]?.v)
    .filter((v): v is number => v !== undefined)
    .sort((a, b) => a - b)
  const out = vals.length ? { sorted: vals, median: quantile(vals, 0.5) } : null
  m.set(metricId, out)
  return out
}

export function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/** Rango percentile (0–1) di v nella distribuzione: quota di unità con valore < v, più metà dei pari. */
export function percentileRank(d: UnitDistribution, v: number): number {
  let below = 0
  let equal = 0
  for (const x of d.sorted) {
    if (x < v) below++
    else if (x === v) equal++
  }
  return (below + equal / 2) / d.sorted.length
}
