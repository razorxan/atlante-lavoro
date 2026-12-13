import { describe, expect, it } from 'vitest'
import type { Bundle } from '../data/bundle'
import { evaluate, type Profile } from './evaluate'

/**
 * FIXTURE DI TEST — DATI FITTIZI. Non rappresentano professioni reali:
 * servono solo a verificare la logica del motore di compatibilità.
 */
const metric = (id: string, extra = {}) => ({
  id, label: id, unit: '0–100', sourceId: 'fx', status: 'observed' as const,
  description: 'fixture', family: 'stile' as const, scale: [0, 100] as [number, number], ...extra,
})
const unit = (code: string, metrics: Record<string, number>) => ({
  code, level: 5, name: `Fittizia ${code}`, parent: null,
  metrics: Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, { v }])),
})
const fixture: Bundle = {
  version: 'test', builtAt: '', classification: 'CP2021', referenceYear: '2025',
  totals: { occupati: 0 }, snapshots: {}, partialSnapshots: [],
  sources: {},
  metrics: {
    aperto: metric('aperto'),
    email: metric('email'),
    retribuzione: metric('retribuzione', { unit: 'EUR', scale: undefined, family: 'economia' }),
  },
  professions: [
    unit('A', { aperto: 90, email: 10, retribuzione: 30000 }),
    unit('B', { aperto: 10, email: 95, retribuzione: 45000 }),
    unit('C', { aperto: 60, retribuzione: 25000 }), // email non disponibile
    unit('D', { aperto: 50, email: 50 }), // retribuzione non disponibile
  ],
}

const byCode = (rs: ReturnType<typeof evaluate>) => Object.fromEntries(rs.map((r) => [r.code, r]))

describe('evaluate', () => {
  it('ranks units by weighted preferences in the requested direction', () => {
    const profile: Profile = {
      criteria: [
        { id: 'p1', metric: 'aperto', kind: 'preference', direction: 'more', weight: 1 },
        { id: 'p2', metric: 'email', kind: 'preference', direction: 'less', weight: 1 },
      ],
    }
    const order = evaluate(profile, fixture).map((r) => r.code)
    expect(order[0]).toBe('A')
    expect(order[order.length - 1]).toBe('B')
  })

  it('excludes a unit that violates a constraint and says which one', () => {
    const profile: Profile = {
      criteria: [{ id: 'c1', metric: 'retribuzione', kind: 'constraint', op: 'min', value: 28000 }],
    }
    const r = byCode(evaluate(profile, fixture))
    expect(r.C.excluded).toBe(true)
    expect(r.C.constraints[0]).toMatchObject({ status: 'violated', value: 25000 })
    expect(r.A.excluded).toBe(false)
    expect(r.A.constraints[0].status).toBe('met')
  })

  it('treats a constraint on missing data as unverifiable, not violated', () => {
    const profile: Profile = {
      criteria: [{ id: 'c1', metric: 'retribuzione', kind: 'constraint', op: 'min', value: 28000 }],
    }
    const d = byCode(evaluate(profile, fixture)).D
    expect(d.excluded).toBe(false)
    expect(d.constraints[0].status).toBe('unverifiable')
  })

  it('does not penalise missing preference data: score uses only available weight, coverage shows the gap', () => {
    const profile: Profile = {
      criteria: [
        { id: 'p1', metric: 'aperto', kind: 'preference', direction: 'more', weight: 1 },
        { id: 'p2', metric: 'email', kind: 'preference', direction: 'less', weight: 1 },
      ],
    }
    const c = byCode(evaluate(profile, fixture)).C
    expect(c.coverage).toBeCloseTo(0.5)
    // C ha il secondo valore più alto di "aperto" tra 4 unità: contributo positivo, non diluito dal dato mancante
    expect(c.score).toBeGreaterThan(0)
    expect(c.missing).toEqual(['p2'])
  })

  it('explains each contribution with value and percentile', () => {
    const profile: Profile = {
      criteria: [{ id: 'p1', metric: 'aperto', kind: 'preference', direction: 'more', weight: 2 }],
    }
    const a = byCode(evaluate(profile, fixture)).A
    expect(a.contributions[0]).toMatchObject({ criterionId: 'p1', value: 90 })
    // A ha il valore più alto: rango percentile (3 + 0.5) / 4
    expect(a.contributions[0].percentile).toBeCloseTo(0.875)
    expect(a.contributions[0].contribution).toBeGreaterThan(0)
  })

  it('gives no score when no preference can be evaluated', () => {
    const profile: Profile = { criteria: [] }
    expect(evaluate(profile, fixture).every((r) => r.score === null)).toBe(true)
  })

  it('ignores weights of zero', () => {
    const profile: Profile = {
      criteria: [{ id: 'p1', metric: 'aperto', kind: 'preference', direction: 'more', weight: 0 }],
    }
    expect(evaluate(profile, fixture).every((r) => r.score === null && r.coverage === 1)).toBe(true)
  })

  it('max constraint excludes units above the threshold', () => {
    const profile: Profile = {
      criteria: [{ id: 'c1', metric: 'email', kind: 'constraint', op: 'max', value: 60 }],
    }
    const r = byCode(evaluate(profile, fixture))
    expect(r.B.excluded).toBe(true)
    expect(r.A.excluded).toBe(false)
  })
})
