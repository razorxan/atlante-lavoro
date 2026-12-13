import { describe, expect, it } from 'vitest'
import type { Bundle } from '../data/bundle'
import { compareTo } from './similarity'

/** FIXTURE DI TEST — DATI FITTIZI, solo per verificare la logica. */
const m = (id: string) => ({ id, label: id, unit: '0–100', sourceId: 'fx', status: 'observed' as const, description: '', family: 'stile' as const, scale: [0, 100] as [number, number] })
const u = (code: string, metrics: Record<string, number>) => ({
  code, level: 5, name: code, parent: null,
  metrics: Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, { v }])),
})
const bundle: Bundle = {
  version: 't', builtAt: '', classification: 'CP2021', referenceYear: '2025', totals: { occupati: 0 }, snapshots: {}, partialSnapshots: [], sources: {},
  metrics: { a: m('a'), b: m('b'), c: m('c') },
  professions: [
    u('ME', { a: 80, b: 20, c: 50 }),
    u('TWIN', { a: 78, b: 22, c: 52 }),
    u('MID', { a: 50, b: 50, c: 50 }),
    u('OPPOSITE', { a: 10, b: 90, c: 50 }),
    u('SPARSE', { a: 80 }), // troppo pochi dati in comune: non confrontabile
  ],
}

describe('compareTo', () => {
  it('orders other units from most similar to most different on shared descriptors', () => {
    const r = compareTo(bundle, 'ME', ['a', 'b', 'c'])
    expect(r.map((x) => x.code)).toEqual(['TWIN', 'MID', 'OPPOSITE'])
  })

  it('excludes itself and units with too few shared descriptors', () => {
    const codes = compareTo(bundle, 'ME', ['a', 'b', 'c']).map((x) => x.code)
    expect(codes).not.toContain('ME')
    expect(codes).not.toContain('SPARSE')
  })

  it('reports how many descriptors were compared and the biggest differences', () => {
    const opp = compareTo(bundle, 'ME', ['a', 'b', 'c']).find((x) => x.code === 'OPPOSITE')!
    expect(opp.shared).toBe(3)
    expect(opp.biggest[0].metric).toMatch(/^[ab]$/)
    expect(Math.abs(opp.biggest[0].delta)).toBe(70)
  })
})
