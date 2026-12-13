import type { Atlas } from './atlas'
import type { Profession } from './bundle'

export interface SearchHit {
  p: Profession
  /** Testo che ha prodotto la corrispondenza (nome o denominazione). */
  matched: string
  viaDenomination: boolean
}

export const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').trim()

interface Entry {
  p: Profession
  text: string
  norm: string
  viaDenomination: boolean
}

const indexCache = new WeakMap<Atlas, Entry[]>()

function index(atlas: Atlas): Entry[] {
  let idx = indexCache.get(atlas)
  if (idx) return idx
  idx = []
  for (const p of atlas.bundle.professions) {
    idx.push({ p, text: p.name, norm: normalize(p.name), viaDenomination: false })
    for (const d of p.examples ?? []) idx.push({ p, text: d, norm: normalize(d), viaDenomination: true })
  }
  indexCache.set(atlas, idx)
  return idx
}

/** Ricerca per nome CP2021 o denominazione; tutte le parole della query devono comparire. */
export function search(atlas: Atlas, query: string, opts: { unitsOnly?: boolean; limit?: number } = {}): SearchHit[] {
  const q = normalize(query)
  if (q.length < 2) return []
  const words = q.split(/\s+/)
  const scored: { hit: SearchHit; score: number }[] = []
  const seen = new Set<string>()
  for (const e of index(atlas)) {
    if (opts.unitsOnly && e.p.level !== 5) continue
    if (!words.every((w) => e.norm.includes(w))) continue
    const key = e.p.code
    const score =
      (e.norm === q ? 100 : 0) +
      (e.norm.startsWith(q) ? 40 : 0) +
      (e.norm.split(' ').some((t) => t.startsWith(words[0])) ? 20 : 0) +
      (e.viaDenomination ? 0 : 10) -
      e.norm.length / 50
    scored.push({ hit: { p: e.p, matched: e.text, viaDenomination: e.viaDenomination }, score: score + (seen.has(key) ? -1000 : 0) })
    seen.add(key)
  }
  scored.sort((a, b) => b.score - a.score)
  const out: SearchHit[] = []
  const used = new Set<string>()
  for (const s of scored) {
    if (used.has(s.hit.p.code)) continue
    used.add(s.hit.p.code)
    out.push(s.hit)
    if (out.length >= (opts.limit ?? 12)) break
  }
  return out
}
