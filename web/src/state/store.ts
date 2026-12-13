import { create } from 'zustand'
import type { AreaMode } from '../data/atlas'

/** Valore speciale di colorMetric: colora per compatibilità con il profilo. */
export const COMPAT = '__compat'

export interface ViewState {
  profileOpen: boolean
  viewMode: 'universo' | 'mappa' | 'dispersione' | 'elenco'
  setViewMode(m: ViewState['viewMode']): void
  setProfileOpen(v: boolean): void
  /** Nodo della gerarchia mostrato a tutto schermo (null = tutti gli occupati). */
  focus: string | null
  /** Professione aperta nella scheda. */
  selected: string | null
  colorMetric: string | null
  areaMode: AreaMode
  /** Rettangolo (frazioni del contenitore) da cui parte l'animazione di zoom. */
  zoomFrom: { x: number; y: number; w: number; h: number; dir: 'in' | 'out' } | null
  setFocus(code: string | null, from?: ViewState['zoomFrom']): void
  select(code: string | null): void
  setColorMetric(id: string | null): void
  setAreaMode(m: AreaMode): void
}

/** Fuoco iniziale letto dall'URL (#/2.7) prima del primo render, così un link diretto funziona. */
export function focusFromHash(hash: string): string | null {
  const raw = decodeURIComponent(hash.replace(/^#\/?/, ''))
  return raw && raw !== 'metodologia' ? raw : null
}

export const useView = create<ViewState>((set) => ({
  focus: typeof location !== 'undefined' ? focusFromHash(location.hash) : null,
  profileOpen: false,
  viewMode: 'universo',
  setViewMode: (viewMode) => set({ viewMode }),
  setProfileOpen: (profileOpen) => set({ profileOpen }),
  selected: null,
  colorMetric: null,
  areaMode: 'occupati',
  zoomFrom: null,
  setFocus: (focus, zoomFrom = null) => set({ focus, zoomFrom }),
  select: (selected) => set({ selected }),
  setColorMetric: (colorMetric) => set({ colorMetric }),
  setAreaMode: (areaMode) => set({ areaMode }),
}))
