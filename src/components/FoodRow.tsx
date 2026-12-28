import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Food } from '../lib/foods'
import { Button } from './ui'

export type FoodPick = Food | '' | 'other'

/** The kinds of food in what is showing, as a second, quieter row under the board. */
export function FoodRow({ kinds, unknown, value, onChange, onSort }: {
  kinds: { value: Food; label: string; count: number }[]
  /** How many do not say what they serve. */
  unknown: number
  value: FoodPick
  onChange: (v: FoodPick) => void
  /** Opens the run that asks about those. */
  onSort: () => void
}) {
  const all: { value: FoodPick; label: string; count?: number }[] = [{ value: '', label: 'Every kind' }, ...kinds, ...(unknown ? [{ value: 'other' as const, label: 'Not said', count: unknown }] : [])]
  const row = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  const look = () => {
    const r = row.current
    if (r) setMore(r.scrollLeft + r.clientWidth < r.scrollWidth - 8)
  }
  useEffect(look, [kinds.length])
  return (
    <>
      <div className="relative">
      <div ref={row} onScroll={look} role="group" aria-label="Kind of food" className={`no-bar flex gap-1.5 overflow-x-auto px-3 pt-2.5 ${more ? 'row-on' : ''}`}>
        {all.map((k) => (
          <button
            key={k.value} type="button" aria-pressed={value === k.value} onClick={() => onChange(value === k.value ? '' : k.value)}
            className={`min-h-11 shrink-0 rounded-full px-3.5 font-bold ${value === k.value ? 'bg-ink text-bg' : 'bg-panel hover:bg-press active:bg-press'}`}
          >
            {k.label}{k.count !== undefined && <span className={`tnum ml-1.5 font-normal ${value === k.value ? '' : 'text-muted'}`}>{k.count}</span>}
          </button>
        ))}
      </div>
      {/* A finger pushes the row along. A mouse has nothing to push with. Keys reach every kind by themselves. */}
      {more && (
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => row.current?.scrollBy({ left: row.current.clientWidth * 0.7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })} className="mouse-only absolute top-2.5 right-1.5 size-11 place-items-center rounded-full bg-ink text-bg">
          <ChevronRight className="size-5.5" strokeWidth={2.5} />
        </button>
      )}
      </div>
      {value === 'other' && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 card mx-2 mt-2.5 px-4 py-3">
          <p className="min-w-0 flex-1 basis-48 leading-snug">The names of these do not say what they serve.</p>
          <Button className="min-h-11 !bg-ink !text-bg" onClick={onSort}>Say what it is</Button>
        </div>
      )}
    </>
  )
}
