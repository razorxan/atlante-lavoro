import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Criterion, Profile } from '../match/evaluate'

/**
 * Profilo personale. Vive SOLO nel localStorage del browser (ADR-0001): nessuna
 * chiamata di rete lo trasmette. `clear()` lo cancella completamente.
 */
export interface ProfileState {
  currentUnit: string | null
  /** Retribuzione lorda annua minima (EUR) e come trattarla. */
  minPay: number | null
  minPayKind: 'constraint' | 'preference' | 'ignore'
  /** Livello EQF del titolo di studio attuale (per stimare il salto formativo). */
  currentEqf: number | null
  /** Livello EQF massimo che si è disposti a raggiungere (null = indifferente). */
  maxEqf: number | null
  /** Preferenze di stile di vita: metrica → peso con segno (-3 meno … +3 più). */
  lifestyle: Record<string, number>
  /** Metriche di stile trasformate in vincolo: metrica → soglia 0–100. */
  hardLimits: Record<string, { op: 'min' | 'max'; value: number }>
  setCurrentUnit(code: string | null): void
  setMinPay(v: number | null, kind?: ProfileState['minPayKind']): void
  setCurrentEqf(v: number | null): void
  setMaxEqf(v: number | null): void
  setLifestyle(metric: string, w: number): void
  setHardLimit(metric: string, limit: { op: 'min' | 'max'; value: number } | null): void
  clear(): void
}

const EMPTY = {
  currentUnit: null,
  minPay: null,
  minPayKind: 'constraint' as const,
  currentEqf: null,
  maxEqf: null,
  lifestyle: {},
  hardLimits: {},
}

export const PROFILE_STORAGE_KEY = 'atlante-profilo-v2'

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      ...EMPTY,
      setCurrentUnit: (currentUnit) => set({ currentUnit }),
      setMinPay: (minPay, kind) => set((s) => ({ minPay, minPayKind: kind ?? s.minPayKind })),
      setCurrentEqf: (currentEqf) => set({ currentEqf }),
      setMaxEqf: (maxEqf) => set({ maxEqf }),
      setLifestyle: (metric, w) =>
        set((s) => {
          const lifestyle = { ...s.lifestyle }
          if (w === 0) delete lifestyle[metric]
          else lifestyle[metric] = w
          return { lifestyle }
        }),
      setHardLimit: (metric, limit) =>
        set((s) => {
          const hardLimits = { ...s.hardLimits }
          if (limit) hardLimits[metric] = limit
          else delete hardLimits[metric]
          return { hardLimits }
        }),
      clear: () => {
        set({ ...EMPTY })
        localStorage.removeItem(PROFILE_STORAGE_KEY)
      },
    }),
    { name: PROFILE_STORAGE_KEY },
  ),
)

export const PAY_METRIC = 'retribuzione_media_annua'
/** Peso fisso della preferenza «retribuzione più alta» (la soglia vale solo come vincolo). */
export const PAY_PREFERENCE_WEIGHT = 2

/** Traduce lo stato del profilo nei criteri del motore. */
export function toCriteria(s: Pick<ProfileState, 'minPay' | 'minPayKind' | 'maxEqf' | 'lifestyle' | 'hardLimits'>): Profile {
  const criteria: Criterion[] = []
  if (s.minPayKind === 'constraint' && s.minPay !== null)
    criteria.push({ id: 'retribuzione', metric: PAY_METRIC, kind: 'constraint', op: 'min', value: s.minPay })
  if (s.minPayKind === 'preference')
    criteria.push({ id: 'retribuzione', metric: PAY_METRIC, kind: 'preference', direction: 'more', weight: PAY_PREFERENCE_WEIGHT })
  if (s.maxEqf !== null) criteria.push({ id: 'eqf', metric: 'eqf', kind: 'constraint', op: 'max', value: s.maxEqf })
  for (const [metric, w] of Object.entries(s.lifestyle)) {
    criteria.push({ id: `stile:${metric}`, metric, kind: 'preference', direction: w > 0 ? 'more' : 'less', weight: Math.abs(w) })
  }
  for (const [metric, l] of Object.entries(s.hardLimits)) {
    criteria.push({ id: `limite:${metric}`, metric, kind: 'constraint', op: l.op, value: l.value })
  }
  return { criteria }
}

export function hasCriteria(p: Profile): boolean {
  return p.criteria.length > 0
}
