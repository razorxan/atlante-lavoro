import { describe, expect, it } from 'vitest'
import { galaxyLayout, type GalaxyInput } from './galaxy'

// FIXTURE DI TEST — DATI FITTIZI
const input: GalaxyInput = {
  groups: [
    { code: '1', occupati: 400, subgroups: ['1.1', '1.2'] },
    { code: '2', occupati: 100, subgroups: ['2.1'] },
    { code: '3', occupati: undefined, subgroups: ['3.1'] },
  ],
  units: [
    { code: '1.1.1.1.1', group: '1', subgroup: '1.1', local: [0, 0, 0] },
    { code: '1.1.1.1.2', group: '1', subgroup: '1.1', local: [1, -1, 0.5] },
    { code: '1.2.1.1.1', group: '1', subgroup: '1.2', local: [-1, 0, 0] },
    { code: '2.1.1.1.1', group: '2', subgroup: '2.1', local: [0, 1, 0] },
    { code: '3.1.1.1.1', group: '3', subgroup: '3.1', local: [0, 0, 1] },
  ],
}
const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('galaxyLayout', () => {
  it('keeps each unit closer to its own galaxy than to any other', () => {
    const g = galaxyLayout(input)
    for (const u of input.units) {
      const own = dist(g.positions.get(u.code)!, g.galaxies.get(u.group)!.center)
      for (const [code, gal] of g.galaxies) if (code !== u.group) expect(own).toBeLessThan(dist(g.positions.get(u.code)!, gal.center))
    }
  })

  it('sizes galaxies by employment: area proportional to occupati', () => {
    const g = galaxyLayout(input)
    const r1 = g.galaxies.get('1')!.radius
    const r2 = g.galaxies.get('2')!.radius
    expect(r1 / r2).toBeCloseTo(2, 5) // √(400/100)
  })

  it('does not invent a size when employment is missing', () => {
    const g = galaxyLayout(input)
    expect(g.galaxies.get('3')!.sized).toBe(false)
    expect(g.galaxies.get('1')!.sized).toBe(true)
  })

  it('puts subgroups of a galaxy in distinct clusters', () => {
    const g = galaxyLayout(input)
    const a = g.clusters.get('1.1')!.center
    const b = g.clusters.get('1.2')!.center
    expect(dist(a, b)).toBeGreaterThan(1)
  })

  it('is deterministic', () => {
    expect(galaxyLayout(input)).toEqual(galaxyLayout(input))
  })
})
