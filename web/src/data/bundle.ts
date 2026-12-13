/**
 * Contratto del bundle dati prodotto dalla pipeline (vedi ADR-0001).
 * Il frontend non conosce le fonti: conosce solo questo formato.
 */

export type DataStatus = 'observed' | 'aggregated' | 'estimated' | 'derived'

/** Provenienza di una serie di valori: condivisa da tutte le metriche di un dataset. */
export interface Source {
  id: string
  /** Ente: ISTAT, INAPP, Eurostat, … */
  publisher: string
  dataset: string
  url: string
  license: string
  referencePeriod: string
  population: string
  /** Livello CP2021 (1–5) a cui il dato è nativamente pubblicato. */
  nativeLevel: number
  geography: string
  methodology: string
  limitations: string[]
  transformations: string[]
  retrievedAt: string
}

export interface MetricDef {
  id: string
  label: string
  unit: string
  sourceId: string
  status: DataStatus
  /** Testo breve che spiega cosa misura e cosa NON misura. */
  description: string
  /** Gruppo dell'interfaccia: occupazione, economia, stile di vita, accesso, prospettive */
  family: 'occupazione' | 'economia' | 'stile' | 'accesso' | 'prospettive'
  /** Se presente, il valore è un descrittore su scala ordinale [min, max]. */
  scale?: [number, number]
  /** Per i descrittori INAPP: codice dell'item, dataset e domanda originale. */
  item?: string
  dataset?: number
  question?: string
}

/**
 * Valore di una metrica per una professione.
 * Assenza della chiave = non disponibile. Mai 0 al posto di "non disponibile".
 */
export interface MetricValue {
  v: number
  /** Intervallo di incertezza, se la fonte lo fornisce. */
  lo?: number
  hi?: number
  /** Numerosità campionaria, se nota. */
  n?: number
  /** Il valore è ereditato da un gruppo di un'altra classificazione (es. "ISCO-08 OC2"). */
  inherited?: string
  inheritedName?: string
  /** Nodo non foglia: mediana non ponderata delle unità professionali (n con dato su `of`). */
  agg?: 'median-units'
  of?: number
  /** Avviso di affidabilità della fonte (es. stima con CV elevato). */
  flag?: 'low-reliability' | 'suppressed-children'
}

export interface Profession {
  code: string
  level: number
  name: string
  parent: string | null
  description?: string
  /** Denominazioni esemplificative ISTAT. */
  examples?: string[]
  metrics: Record<string, MetricValue>
  isco3?: string
  isco3Name?: string
  eqfDetail?: { conoscenza: number; abilita: number; competenza: number }
  riasec?: string[]
  /** Serie storiche (solo dove la fonte le pubblica per questo livello). */
  series?: Record<string, { t: string; v: number }[]>
  /** Occupati per ripartizione (migliaia), anno di riferimento. */
  byArea?: Record<string, number>
}

export interface Bundle {
  version: string
  builtAt: string
  classification: 'CP2021'
  referenceYear: string
  totals: { occupati: number }
  sources: Record<string, Source>
  metrics: Record<string, MetricDef>
  professions: Profession[]
}
