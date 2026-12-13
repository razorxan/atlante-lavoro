/**
 * Proiezione in 3 dimensioni delle unità professionali sui loro descrittori (analisi
 * delle componenti principali su valori standardizzati). Vicini nello spazio = profili
 * di lavoro simili SUI DESCRITTORI SCELTI. È una riduzione: gli assi spiegano solo una
 * quota della varianza, dichiarata in `explained`.
 *
 * Un'unità a cui manca anche un solo descrittore non viene proiettata (mai imputare).
 */

export interface ProjectionInput {
  code: string
  metrics: Record<string, { v: number } | number | undefined>
}

export interface Axis {
  /** Quota della varianza totale spiegata da questo asse (0–1). */
  explained: number
  /** Descrittori con peso positivo maggiore (dal più forte). */
  positive: string[]
  /** Descrittori con peso negativo maggiore (dal più forte). */
  negative: string[]
}

export interface Projection {
  positions: Map<string, [number, number, number]>
  /** Per ogni unità, le più vicine nello spazio COMPLETO dei descrittori (non nelle 3 dimensioni). */
  neighbours: Map<string, string[]>
  axes: Axis[]
  excluded: string[]
}

const val = (m: ProjectionInput['metrics'][string]) => (typeof m === 'number' ? m : m?.v)

export function project(rows: ProjectionInput[], metricIds: string[], dims = 3, nNeighbours = 6): Projection {
  const complete: { code: string; x: number[] }[] = []
  const excluded: string[] = []
  for (const r of rows) {
    const x = metricIds.map((id) => val(r.metrics[id]))
    if (x.some((v) => v === undefined || Number.isNaN(v))) excluded.push(r.code)
    else complete.push({ code: r.code, x: x as number[] })
  }
  const n = complete.length
  const p = metricIds.length
  const k = Math.min(dims, p)

  // Standardizzazione (z-score); descrittori costanti restano a 0
  const mean = Array.from({ length: p }, (_, j) => complete.reduce((s, r) => s + r.x[j], 0) / n)
  const sd = Array.from({ length: p }, (_, j) =>
    Math.sqrt(complete.reduce((s, r) => s + (r.x[j] - mean[j]) ** 2, 0) / Math.max(1, n - 1)),
  )
  const Z = complete.map((r) => r.x.map((v, j) => (sd[j] > 0 ? (v - mean[j]) / sd[j] : 0)))

  // Matrice di correlazione
  let C = Array.from({ length: p }, (_, a) =>
    Array.from({ length: p }, (_, b) => Z.reduce((s, z) => s + z[a] * z[b], 0) / Math.max(1, n - 1)),
  )
  const total = C.reduce((s, row, i) => s + row[i], 0) || 1

  // Autovettori per iterazione delle potenze con deflazione (inizio fisso → deterministico)
  const vectors: number[][] = []
  const values: number[] = []
  for (let c = 0; c < k; c++) {
    let v = Array.from({ length: p }, (_, i) => 1 + i / p)
    let lambda = 0
    for (let it = 0; it < 500; it++) {
      const w = C.map((row) => row.reduce((s, cij, j) => s + cij * v[j], 0))
      const norm = Math.hypot(...w)
      if (norm < 1e-12) break
      const next = w.map((x) => x / norm)
      const delta = Math.hypot(...next.map((x, i) => x - v[i]))
      v = next
      lambda = norm
      if (delta < 1e-10) break
    }
    // Segno canonico: il descrittore con peso assoluto maggiore è positivo
    const big = v.reduce((bi, x, i) => (Math.abs(x) > Math.abs(v[bi]) ? i : bi), 0)
    if (v[big] < 0) v = v.map((x) => -x)
    vectors.push(v)
    values.push(lambda)
    C = C.map((row, a) => row.map((cab, b) => cab - lambda * v[a] * v[b]))
  }

  const positions = new Map<string, [number, number, number]>()
  complete.forEach((r, i) => {
    const coords = vectors.map((v) => Z[i].reduce((s, z, j) => s + z * v[j], 0))
    while (coords.length < 3) coords.push(0)
    positions.set(r.code, [coords[0], coords[1], coords[2]])
  })

  const axes = vectors.map((v, c) => {
    const order = metricIds.map((id, j) => ({ id, w: v[j] }))
    return {
      explained: values[c] / total,
      positive: order.filter((o) => o.w > 0.05).sort((a, b) => b.w - a.w).map((o) => o.id),
      negative: order.filter((o) => o.w < -0.05).sort((a, b) => a.w - b.w).map((o) => o.id),
    }
  })

  const neighbours = new Map<string, string[]>()
  for (let i = 0; i < n; i++) {
    const d: { j: number; d: number }[] = []
    for (let j = 0; j < n; j++) {
      if (i === j) continue
      let s = 0
      for (let q = 0; q < p; q++) s += (Z[i][q] - Z[j][q]) ** 2
      d.push({ j, d: s })
    }
    d.sort((a, b) => a.d - b.d || (complete[a.j].code < complete[b.j].code ? -1 : 1))
    neighbours.set(complete[i].code, d.slice(0, nNeighbours).map((x) => complete[x.j].code))
  }

  return { positions, neighbours, axes, excluded }
}
