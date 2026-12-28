import { useId, useMemo, useState } from 'react'
import type { Point } from '../lib/geo'
import { pointFromText } from '../lib/maps'
import type { Area } from '../lib/places'
import { Button, field, Sheet } from './ui'

export interface PickedArea extends Point {
  name: string
  /** The middle of an area, not an exact spot. */
  rough: boolean
}

export function AreaSheet({
  areas, canUseGps, onGps, onPick, onClose,
}: {
  areas: Area[]
  canUseGps: boolean
  onGps: () => void
  onPick: (a: PickedArea) => void
  onClose: () => void
}) {
  const id = useId()
  const [q, setQ] = useState('')
  const typed = pointFromText(q)
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return areas.filter((a) => words.every((w) => a.name.toLowerCase().includes(w)))
  }, [areas, q])

  return (
    <Sheet title="Where are you?" onClose={onClose}>
      {canUseGps && (
        <Button look="main" className="mb-4 w-full" onClick={onGps}>Use my location</Button>
      )}
      <label htmlFor={id} className="sr-only">Find an area</label>
      <input id={id} type="search" className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an area" autoComplete="off" />
      <ul className="mt-2 divide-y divide-rule">
        {typed && (
          <li>
            <button type="button" className="min-h-12 w-full text-left" onClick={() => onPick({ ...typed, name: 'the spot you entered', rough: false })}>
              Use {typed.lat.toFixed(4)}, {typed.lng.toFixed(4)}
            </button>
          </li>
        )}
        {shown.map((a) => (
          <li key={a.name} className="@container">
            <button type="button" className="flex min-h-12 w-full items-center justify-between gap-4 text-left @max-[15rem]:flex-wrap @max-[15rem]:gap-y-0 @max-[15rem]:py-2 active:bg-press" onClick={() => onPick({ name: a.name, lat: a.lat, lng: a.lng, rough: true })}>
              <span>{a.name}</span>
              <span className="tnum text-muted">{a.count} {a.count === 1 ? 'place' : 'places'}</span>
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && !typed && <p className="py-4 text-muted">No saved place is in an area with that name.</p>}
    </Sheet>
  )
}
