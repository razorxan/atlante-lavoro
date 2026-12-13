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
