import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Criterion, Profile } from '../match/evaluate'

/**
 * Profilo personale. Vive SOLO nel localStorage del browser (ADR-0001): nessuna
 * chiamata di rete lo trasmette. `clear()` lo cancella completamente.
 */
export interface ProfileState {
  currentUnit: string | null
  /** Reddito minimo annuo lordo desiderato (EUR) e come trattarlo. */
  minIncome: number | null
  minIncomeKind: 'constraint' | 'preference' | 'ignore'
  /** Livello EQF massimo che si è disposti a raggiungere (null = indifferente). */
  maxEqf: number | null
  /** Preferenze di stile di vita: metrica → peso con segno (-3 meno … +3 più). */
  lifestyle: Record<string, number>
  /** Metriche di stile trasformate in vincolo: metrica → soglia 0–100. */
  hardLimits: Record<string, { op: 'min' | 'max'; value: number }>
  setCurrentUnit(code: string | null): void
  setMinIncome(v: number | null, kind?: ProfileState['minIncomeKind']): void
  setMaxEqf(v: number | null): void
  setLifestyle(metric: string, w: number): void
  setHardLimit(metric: string, limit: { op: 'min' | 'max'; value: number } | null): void
  clear(): void
}

const EMPTY = {
  currentUnit: null,
  minIncome: null,
  minIncomeKind: 'constraint' as const,
  maxEqf: null,
  lifestyle: {},
  hardLimits: {},
}

export const PROFILE_STORAGE_KEY = 'atlante-profilo-v1'

export const useProfile = create<ProfileState>()(
  persist(
    (set) => ({
      ...EMPTY,
      setCurrentUnit: (currentUnit) => set({ currentUnit }),
      setMinIncome: (minIncome, kind) => set((s) => ({ minIncome, minIncomeKind: kind ?? s.minIncomeKind })),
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

export const INCOME_METRIC = 'retribuzione_media_annua'

/** Traduce lo stato del profilo nei criteri del motore. */
export function toCriteria(s: Pick<ProfileState, 'minIncome' | 'minIncomeKind' | 'maxEqf' | 'lifestyle' | 'hardLimits'>): Profile {
  const criteria: Criterion[] = []
  if (s.minIncome !== null && s.minIncomeKind === 'constraint')
    criteria.push({ id: 'reddito', metric: INCOME_METRIC, kind: 'constraint', op: 'min', value: s.minIncome })
  if (s.minIncome !== null && s.minIncomeKind === 'preference')
    criteria.push({ id: 'reddito', metric: INCOME_METRIC, kind: 'preference', direction: 'more', weight: 2 })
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
