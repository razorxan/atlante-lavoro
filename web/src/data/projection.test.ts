import { describe, expect, it } from 'vitest'
import { project } from './projection'

// FIXTURE DI TEST — DATI FITTIZI: righe costruite a mano per verificare la geometria
const rows = (vals: Record<string, Record<string, number>>) =>
  Object.entries(vals).map(([code, metrics]) => ({ code, metrics }))

describe('project', () => {
  it('puts units that differ along one direction on the first axis, in order', () => {
    const r = project(
      rows({
        a: { m1: 0, m2: 0, m3: 50 },
        b: { m1: 10, m2: 10, m3: 50 },
        c: { m1: 20, m2: 20, m3: 50 },
        d: { m1: 30, m2: 31, m3: 51 },
      }),
      ['m1', 'm2', 'm3'],
    )
    const xs = ['a', 'b', 'c', 'd'].map((c) => r.positions.get(c)![0])
    const sorted = [...xs].sort((p, q) => p - q)
    expect(xs.join() === sorted.join() || xs.join() === [...sorted].reverse().join()).toBe(true)
    expect(r.axes[0].explained).toBeGreaterThan(0.9)
  })

  it('leaves out units missing any descriptor and says how many', () => {
    const r = project(
      rows({ a: { m1: 1, m2: 2 }, b: { m1: 3, m2: 1 }, c: { m1: 5, m2: 9 }, gap: { m1: 4 } }),
      ['m1', 'm2'],
    )
    expect(r.positions.has('gap')).toBe(false)
    expect(r.excluded).toEqual(['gap'])
  })

  it('names each axis by the descriptors that weigh most at its two ends', () => {
    const r = project(
      rows({
        a: { fis: 90, uff: 10 },
        b: { fis: 70, uff: 30 },
        c: { fis: 20, uff: 80 },
        d: { fis: 5, uff: 95 },
      }),
      ['fis', 'uff'],
    )
    const ax = r.axes[0]
    expect([ax.positive[0], ax.negative[0]].sort()).toEqual(['fis', 'uff'])
  })

  it('finds neighbours in the full descriptor space', () => {
    const r = project(
      rows({ a: { x: 0, y: 0 }, a2: { x: 1, y: 1 }, b: { x: 50, y: 60 }, b2: { x: 52, y: 61 } }),
      ['x', 'y'],
      3,
      1,
    )
    expect(r.neighbours.get('a')).toEqual(['a2'])
    expect(r.neighbours.get('b2')).toEqual(['b'])
  })

  it('is deterministic', () => {
    const data = rows({ a: { x: 1, y: 5 }, b: { x: 2, y: 3 }, c: { x: 9, y: 1 }, d: { x: 4, y: 4 } })
    expect(project(data, ['x', 'y'])).toEqual(project(data, ['x', 'y']))
  })
})
