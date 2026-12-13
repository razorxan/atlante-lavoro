import { scaleQuantize } from 'd3'
import type { CSSProperties } from 'react'
import type { Atlas } from '../data/atlas'
import type { MetricDef, Profession } from '../data/bundle'

export interface ColorFn {
  metric: MetricDef | null
  style(p: Profession): CSSProperties
  ink(p: Profession): string
  /** Valore usato per il colore (undefined = non disponibile). */
  value(p: Profession): number | undefined
  domain: [number, number] | null
  steps: string[]
}

// Rampa sequenziale blu (skill dataviz, palette di riferimento, passi per superficie scura)
export const SEQ = ['#0e3d7e', '#0f4a96', '#1757ac', '#1b64be', '#2370cd', '#257de0', '#338ced', '#519ced', '#6aabf1', '#84b9f3', '#9dc8f7']
const NEUTRAL = '#2a2f37'
const INK_LIGHT = '#efefef'
const INK_DARK = '#0b0b0b'
/** Tratteggio a 45°: "non disponibile", mai il colore del minimo. */
export const MISSING: CSSProperties = {
  background: 'repeating-linear-gradient(45deg, #1d2128 0 5px, #2a2f37 5px 7px)',
}

export function makeColor(atlas: Atlas, metricId: string | null, visible: Profession[]): ColorFn {
  const metric = metricId ? atlas.bundle.metrics[metricId] ?? null : null
  if (!metric) {
    return {
      metric: null,
      style: () => ({ background: NEUTRAL }),
      ink: () => INK_LIGHT,
      value: () => undefined,
      domain: null,
      steps: [],
    }
  }
  const value = (p: Profession) => p.metrics[metric.id]?.v
  // Dominio: sui nodi dello stesso livello in tutto l'universo, così il colore non cambia zoomando
  const levels = new Set(visible.map((p) => p.level))
  const vals = atlas.bundle.professions
    .filter((p) => levels.has(p.level))
    .map(value)
    .filter((v): v is number => v !== undefined)
  const domain: [number, number] | null = metric.scale ?? (vals.length ? [Math.min(...vals), Math.max(...vals)] : null)
  const q = scaleQuantize<string>().domain(domain ?? [0, 1]).range(SEQ)
  return {
    metric,
    value,
    domain,
    steps: SEQ,
    style: (p) => {
      const v = value(p)
      return v === undefined ? MISSING : { background: q(v) }
    },
    ink: (p) => {
      const v = value(p)
      if (v === undefined) return INK_LIGHT
      return SEQ.indexOf(q(v)) >= 7 ? INK_DARK : INK_LIGHT
    },
  }
}

// Divergente blu ↔ rosso con punto medio grigio (skill dataviz): blu = compatibile
export const DIV = ['#b8383a', '#d4605f', '#e59291', '#4a4d55', '#7fb0ea', '#4f93e6', '#2370cd']
const EXCLUDED: CSSProperties = {
  background: 'repeating-linear-gradient(135deg, #121418 0 6px, #191c21 6px 8px)',
  opacity: 0.55,
}

/**
 * Colore per compatibilità con il profilo.
 * Unità: punteggio in [-1, 1]; escluse dai vincoli = attenuate; senza punteggio = neutre.
 * Nodi superiori: punteggio migliore tra le unità non escluse che contengono.
 */
export function makeCompatColor(
  atlas: Atlas,
  byCode: Map<string, { excluded: boolean; score: number | null }>,
): ColorFn {
  const q = scaleQuantize<string>().domain([-1, 1]).range(DIV)
  const best = (p: Profession): { excluded: boolean; score: number | null } | undefined => {
    if (p.level === 5) return byCode.get(p.code)
    const rs = atlas.units(p.code).map((u) => byCode.get(u.code)).filter((r) => r && !r.excluded)
    if (!rs.length) return { excluded: true, score: null }
    const scores = rs.map((r) => r!.score).filter((s): s is number => s !== null)
    return { excluded: false, score: scores.length ? Math.max(...scores) : null }
  }
  return {
    metric: null,
    domain: [-1, 1],
    steps: DIV,
    value: (p) => best(p)?.score ?? undefined,
    style: (p) => {
      const r = best(p)
      if (!r) return { background: '#2a2f37' }
      if (r.excluded) return EXCLUDED
      if (r.score === null) return { background: '#2a2f37' }
      return { background: q(r.score) }
    },
    ink: (p) => {
      const r = best(p)
      return r?.excluded ? '#6b6f78' : '#efefef'
    },
  }
}
