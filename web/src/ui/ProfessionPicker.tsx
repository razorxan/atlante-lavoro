import { useId, useMemo, useState } from 'react'
import type { Atlas } from '../data/atlas'
import { search } from '../data/search'
import { LEVEL_NAMES } from './format'

/** Combobox accessibile per cercare una professione per nome o denominazione. */
export function ProfessionPicker({
  atlas,
  value,
  onChange,
  placeholder,
  unitsOnly = true,
  clearOnPick = false,
}: {
  atlas: Atlas
  value: string | null
  onChange(code: string | null): void
  placeholder: string
  unitsOnly?: boolean
  clearOnPick?: boolean
}) {
  const id = useId()
  const selected = value ? atlas.byCode.get(value) : null
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const hits = useMemo(() => search(atlas, q, { unitsOnly }), [atlas, q, unitsOnly])

  const pick = (code: string) => {
    onChange(code)
    setQ('')
    setOpen(false)
  }

  if (selected && !clearOnPick) {
    return (
      <div className="picked">
        <span>
          <span className="tm-code">{selected.code}</span> {selected.name}
        </span>
        <button className="link" onClick={() => onChange(null)}>
          cambia
        </button>
      </div>
    )
  }

  return (
    <div className="picker">
      <input
        type="search"
        role="combobox"
        aria-expanded={open && hits.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={hits[active] ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, hits.length - 1))
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0))
          else if (e.key === 'Enter' && hits[active]) pick(hits[active].p.code)
          else if (e.key === 'Escape') setOpen(false)
          else return
          e.preventDefault()
        }}
      />
      {open && hits.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="picker-list">
          {hits.map((h, i) => (
            <li
              key={h.p.code}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(h.p.code)
              }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="picker-name">{h.viaDenomination ? h.matched : h.p.name}</span>
              <span className="picker-meta">
                {h.viaDenomination ? `→ ${h.p.name}` : LEVEL_NAMES[h.p.level]} · {h.p.code}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
