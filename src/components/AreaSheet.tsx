import { useId, useMemo, useState } from 'react'
import { townsKnown } from '../lib/areas'
import { distance, type Point } from '../lib/geo'
import { pointFromText } from '../lib/maps'
import { fold, type Area } from '../lib/places'
import { Button, field, heading, Sheet } from './ui'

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
    const words = fold(q).split(/\s+/).filter(Boolean)
    return areas.filter((a) => words.every((w) => fold(a.name).includes(w)))
  }, [areas, q])
  /** Every town can be chosen, with something saved in it or not. One that is an area of their list already stands there. */
  const towns = useMemo(
    () => townsKnown(q.trim()).filter((t) => !shown.some((a) => fold(a.name) === fold(t.name) && distance(a, t) < 30_000)),
    [shown, q],
  )
  /** Somebody who types "Kuching" may mean an area there that is called something else. */
  const close = useMemo(() => {
    const town = townsKnown(q.trim())[0]
    return town ? areas.filter((a) => !shown.includes(a) && distance(a, town) < 15_000).slice(0, 6) : []
  }, [areas, shown, q])

  const line = (key: string, a: Point & { name: string }, side: string) => (
    <li key={key} className="@container">
      <button type="button" className="flex min-h-12 w-full items-center justify-between gap-4 text-left @max-[15rem]:flex-wrap @max-[15rem]:gap-y-0 @max-[15rem]:py-2 active:bg-press" onClick={() => onPick({ name: a.name, lat: a.lat, lng: a.lng, rough: true })}>
        <span>{a.name}</span>
        <span className="tnum text-muted">{side}</span>
      </button>
    </li>
  )
  const saved = (a: Area) => line(`saved ${a.name}`, a, `${a.count} ${a.count === 1 ? 'place' : 'places'}`)

  return (
    <Sheet title="Where are you?" onClose={onClose}>
      {canUseGps && (
        <Button look="main" className="mb-4 w-full" onClick={onGps}>Use my location</Button>
      )}
      <label htmlFor={id} className="sr-only">Find a town or an area</label>
      <input id={id} type="search" className={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a town or an area" autoComplete="off" />
      <ul className="mt-2 divide-y divide-rule">
        {typed && (
          <li>
            <button type="button" className="min-h-12 w-full text-left" onClick={() => onPick({ ...typed, name: 'the spot you entered', rough: false })}>
              Use {typed.lat.toFixed(4)}, {typed.lng.toFixed(4)}
            </button>
          </li>
        )}
        {shown.map(saved)}
        {towns.map((t) => line(`${t.name}, ${t.state}`, t, t.state))}
      </ul>
      {close.length > 0 && (
        <section className="mt-5">
          <h3 className={heading}>On your list around there</h3>
          <ul className="mt-1 divide-y divide-rule">{close.map(saved)}</ul>
        </section>
      )}
      {!shown.length && !towns.length && !typed && (
        <p role="status" className="py-4 text-muted">{q.trim().length < 2 ? 'Type the name of the town you are in.' : 'No town or area by that name is known here. Try the nearest bigger town.'}</p>
      )}
    </Sheet>
  )
}
