import type { Bundle, Profession } from './bundle'

/** Indice navigabile del bundle: lookup per codice, figli, antenati, foglie. */
export interface Atlas {
  bundle: Bundle
  byCode: Map<string, Profession>
  children: Map<string | null, Profession[]>
  /** Unità professionali discendenti (o sé stessa se è una foglia). */
  units(code: string): Profession[]
  ancestors(code: string): Profession[]
  majorGroupOf(code: string): Profession
}

export const ROOT = null

export function buildAtlas(bundle: Bundle): Atlas {
  const byCode = new Map(bundle.professions.map((p) => [p.code, p]))
  const children = new Map<string | null, Profession[]>()
  for (const p of bundle.professions) {
    const list = children.get(p.parent) ?? []
    list.push(p)
    children.set(p.parent, list)
  }
  const unitsCache = new Map<string, Profession[]>()
  const units = (code: string): Profession[] => {
    const hit = unitsCache.get(code)
    if (hit) return hit
    const p = byCode.get(code)
    if (!p) return []
    const kids = children.get(code) ?? []
    const out = kids.length === 0 ? [p] : kids.flatMap((k) => units(k.code))
    unitsCache.set(code, out)
    return out
  }
  const ancestors = (code: string): Profession[] => {
    const out: Profession[] = []
    let cur = byCode.get(code)
    while (cur) {
      out.unshift(cur)
      cur = cur.parent ? byCode.get(cur.parent) : undefined
    }
    return out
  }
  return {
    bundle,
    byCode,
    children,
    units,
    ancestors,
    majorGroupOf: (code) => byCode.get(code.split('.')[0])!,
  }
}

export type AreaMode = 'occupati' | 'unita'

/**
 * Peso d'area di un'unità professionale nella treemap.
 *
 * - 'unita': ogni unità professionale pesa 1 (la mappa mostra la varietà).
 * - 'occupati': gli occupati sono pubblicati solo per grande gruppo, quindi il
 *   grande gruppo ha area proporzionale ai suoi occupati e al suo interno l'area è
 *   divisa in parti uguali tra le unità professionali. La divisione interna NON
 *   rappresenta gli occupati: l'interfaccia lo dichiara (vedi `isAreaProportional`).
 */
export function unitWeight(atlas: Atlas, unit: Profession, mode: AreaMode): number {
  if (mode === 'unita') return 1
  const gg = atlas.majorGroupOf(unit.code)
  const occ = gg.metrics.occupati?.v
  // Senza occupati pubblicati per tutti i grandi gruppi l'area non può rappresentarli:
  // si ripiega sulla modalità per unità invece di far sparire il gruppo (mai 0 per "assente").
  if (occ === undefined || !hasEmploymentAreas(atlas)) return 1
  return occ / atlas.units(gg.code).length
}

/** Tutti i grandi gruppi hanno gli occupati pubblicati? */
export function hasEmploymentAreas(atlas: Atlas): boolean {
  return (atlas.children.get(ROOT) ?? []).every((g) => g.metrics.occupati !== undefined)
}

/** L'area delle tessere figlie di `focus` è proporzionale agli occupati? */
export function isAreaProportional(atlas: Atlas, focus: string | null, mode: AreaMode): boolean {
  return mode === 'occupati' && focus === ROOT && hasEmploymentAreas(atlas)
}
