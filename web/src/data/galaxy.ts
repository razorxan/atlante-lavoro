/**
 * Disposizione «a galassie»: un grande gruppo = una galassia, un gruppo = un ammasso,
 * un'unità professionale = una stella. Distanze tra galassie e tra ammassi esprimono la
 * CLASSIFICAZIONE, non la somiglianza; dentro l'ammasso la posizione locale (coordinate di
 * somiglianza) è conservata.
 *
 * Area apparente della galassia ∝ occupati (raggio ∝ √occupati). Se un grande gruppo non ha
 * occupati pubblicati, la galassia ha la dimensione di riferimento ed è marcata `sized: false`.
 */

export interface GalaxyInput {
  groups: { code: string; occupati: number | undefined; subgroups: string[] }[]
  units: { code: string; group: string; subgroup: string; local: [number, number, number] }[]
}

export interface GalaxyLayout {
  positions: Map<string, [number, number, number]>
  galaxies: Map<string, { center: [number, number, number]; radius: number; sized: boolean }>
  clusters: Map<string, { center: [number, number, number]; radius: number; galaxy: string }>
}

const RING = 58 // raggio dell'anello delle galassie
const MAX_R = 13 // raggio della galassia più popolosa
const REF_R = 6 // raggio di riferimento senza occupati

/** Punti quasi uniformi su una sfera (spirale di Fibonacci), deterministici. */
function fibonacci(n: number, r: number): [number, number, number][] {
  if (n === 1) return [[0, 0, 0]]
  const golden = Math.PI * (3 - Math.sqrt(5))
  return Array.from({ length: n }, (_, i) => {
    const y = 1 - (i / (n - 1)) * 2
    const rad = Math.sqrt(1 - y * y)
    const t = golden * i
    return [Math.cos(t) * rad * r, y * r * 0.45, Math.sin(t) * rad * r]
  })
}

export function galaxyLayout(input: GalaxyInput): GalaxyLayout {
  const maxOcc = Math.max(...input.groups.map((g) => g.occupati ?? 0))
  const galaxies: GalaxyLayout['galaxies'] = new Map()
  const clusters: GalaxyLayout['clusters'] = new Map()
  const n = input.groups.length

  input.groups.forEach((g, i) => {
    const a = (i / n) * Math.PI * 2
    const sized = g.occupati !== undefined && maxOcc > 0
    const radius = sized ? MAX_R * Math.sqrt(g.occupati! / maxOcc) : REF_R
    const center: [number, number, number] = [Math.cos(a) * RING, Math.sin(a * 2) * 4, Math.sin(a) * RING]
    galaxies.set(g.code, { center, radius: Math.max(radius, 2.5), sized })
    const spots = fibonacci(g.subgroups.length, radius * 0.9)
    const cr = Math.max(0.9, (radius * 0.9) / Math.sqrt(g.subgroups.length + 1))
    g.subgroups.forEach((s, k) => {
      const p = spots[k]
      clusters.set(s, { center: [center[0] + p[0], center[1] + p[1], center[2] + p[2]], radius: cr, galaxy: g.code })
    })
  })

  const positions: GalaxyLayout['positions'] = new Map()
  for (const u of input.units) {
    const c = clusters.get(u.subgroup)
    if (!c) continue
    const s = c.radius * 0.32 // coordinate di somiglianza compresse dentro l'ammasso
    positions.set(u.code, [c.center[0] + u.local[0] * s, c.center[1] + u.local[1] * s, c.center[2] + u.local[2] * s])
  }
  return { positions, galaxies, clusters }
}
