import type { Atlas } from '../data/atlas'
import type { Profession } from '../data/bundle'
import type { ColorFn } from '../viz/color'
import { formatValue, LEVEL_NAMES } from './format'

export function Tooltip({ atlas, p, x, y, color }: { atlas: Atlas; p: Profession; x: number; y: number; color: ColorFn }) {
  const occ = p.metrics.occupati
  const nUnits = atlas.units(p.code).length
  const left = Math.min(x + 14, window.innerWidth - 300)
  const top = Math.min(y + 14, window.innerHeight - 140)
  return (
    <div className="tooltip" style={{ left, top }} role="tooltip">
      <div className="tt-kicker">
        {LEVEL_NAMES[p.level]} <span className="tm-code">{p.code}</span>
      </div>
      <div className="tt-name">{p.name}</div>
      <dl className="tt-rows">
        <dt>Occupati</dt>
        <dd>{occ ? formatValue(atlas.bundle.metrics.occupati, occ) : 'non pubblicati a questo livello'}</dd>
        {p.level < 5 && (
          <>
            <dt>Unità professionali</dt>
            <dd>{nUnits}</dd>
          </>
        )}
        {color.metric && color.metric.id !== 'occupati' && (
          <>
            <dt>{color.metric.label}</dt>
            <dd>{formatValue(color.metric, p.metrics[color.metric.id])}</dd>
          </>
        )}
      </dl>
    </div>
  )
}
