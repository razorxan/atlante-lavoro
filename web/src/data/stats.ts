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

/**
 * Rango percentile (0–1) in una lista ORDINATA: quota di valori < v più metà dei pari merito.
 * Unica definizione usata da scheda e motore di compatibilità.
 */
export function rankIn(sorted: number[], v: number): number {
  const n = sorted.length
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
  return (below + (lo - below) / 2) / n
}

export function percentileRank(d: UnitDistribution, v: number): number {
  return rankIn(d.sorted, v)
}
