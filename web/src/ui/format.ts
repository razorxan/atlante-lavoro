import type { MetricDef, MetricValue } from '../data/bundle'

const nf = (d: number) => new Intl.NumberFormat('it-IT', { maximumFractionDigits: d })

export function formatValue(m: MetricDef, v: MetricValue | number | undefined): string {
  const x = typeof v === 'number' ? v : v?.v
  if (x === undefined) return 'non disponibile'
  switch (m.unit) {
    case 'migliaia':
      return `${nf(0).format(x * 1000)}`
    case '%':
      return `${nf(1).format(x)}%`
    case 'EUR':
      return `${nf(0).format(x)} €`
    case 'EUR/ora':
      return `${nf(2).format(x)} €/h`
    case '0–100':
      return nf(0).format(x)
    case 'indice 0–1':
      return nf(2).format(x)
    case 'livello 1–8':
      return `EQF ${nf(1).format(x)}`
    default:
      return `${nf(1).format(x)}${m.unit ? ' ' + m.unit : ''}`
  }
}

export const LEVEL_NAMES = ['', 'Grande gruppo', 'Gruppo', 'Classe', 'Categoria', 'Unità professionale']
