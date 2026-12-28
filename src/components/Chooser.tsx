import { Check } from 'lucide-react'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { foodOf, foodsIn } from '../lib/foods'
import { describe, matches, type Place } from '../lib/places'
import { Mark } from './Mark'
import { priceOf, Words, type Away } from './PlaceCard'
import { field, Pill } from './ui'

export interface Item {
  place: Place
  away: Away | null
}

const KINDS = [
  { value: 'all', label: 'Everything' },
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'Cafes' },
  { value: 'activity', label: 'Activities' },
  { value: 'date', label: 'Dates' },
]
export const isKind = (p: Place, kind: string) => (kind.startsWith('is:') ? foodOf(p) === kind.slice(3) : kind === 'all' || p.category === kind || (kind === 'date' && p.category === 'travel'))

/** The kinds that are in these places, to choose one from. */
export function KindPill({ places, value, onChange }: { places: Place[]; value: string; onChange: (kind: string) => void }) {
  const foods = useMemo(() => foodsIn(places), [places])
  return (
    <Pill
      label="What kind" value={value} onChange={onChange}
      options={[...KINDS.filter((k) => k.value === value || places.some((p) => isKind(p, k.value))), ...foods.map((f) => ({ value: `is:${f.value}`, label: f.label, group: 'Kind of food' }))]}
    />
  )
}

/** One line to tick: the box, the place, and how far it is. */
export function TickRow({ item, on, disabled = false, note, onChange }: { item: Item; on: boolean; disabled?: boolean; /** Said in place of the distance. */ note?: string; onChange: (on: boolean) => void }) {
  const { place, away } = item
  const price = away && priceOf(away)
  return (
    <li className="@container">
      <label className={`flex min-h-14 items-center gap-3.5 py-2.5 @max-[15rem]:flex-wrap @max-[15rem]:gap-y-1 ${disabled ? 'text-muted' : 'cursor-pointer active:opacity-60'}`}>
        <input type="checkbox" className="peer sr-only" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-[8px] border-2 peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-me ${on ? 'border-ink bg-ink text-bg' : disabled ? 'border-rule' : 'border-muted'}`}>
          {on && <Check className="size-5" strokeWidth={3.5} />}
        </span>
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="line-clamp-2 leading-tight font-bold">{place.name}</span>
          <span className="mt-0.5 line-clamp-2 text-[0.9375rem] leading-snug text-muted">
            <Mark place={place} className="mr-1.5" />
            <Words of={describe(place)} />
          </span>
        </span>
        <span className="tnum shrink-0 text-right text-[0.9375rem] leading-snug text-muted max-[359px]:max-w-20 @max-[15rem]:max-w-none @max-[15rem]:basis-full @max-[15rem]:pl-10.5 @max-[15rem]:text-left">{note ?? (price ? [[price.figure, price.unit].filter(Boolean).join(' '), price.far].filter(Boolean).join(', ') : '')}</span>
      </label>
    </li>
  )
}

/** Ticks a few places out of the whole list, nearest first. */
export function Chooser({ items, value, most, above, onChange }: {
  items: Item[]
  /** Ids, in the order they were ticked. */
  value: string[]
  most: number
  above?: ReactNode
  onChange: (ids: string[]) => void
}) {
  const id = useId()
  const [words, setWords] = useState('')
  const [kind, setKind] = useState('all')
  const [count, setCount] = useState(40)
  const places = useMemo(() => items.map((i) => i.place), [items])
  const shown = items.filter((i) => isKind(i.place, kind) && (!words.trim() || matches(i.place, words)))
  const ids = shown.map((i) => i.place.ids[0])
  const every = ids.length > 0 && ids.every((x) => value.includes(x))
  const room = most - value.length
  const lacking = ids.filter((x) => !value.includes(x)).length
  return (
    <>
      {above}
      <div className="@container"><div className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-2 @max-[15rem]:grid-cols-1">
        <label htmlFor={id} className="sr-only">Find a place on your list</label>
        <input id={id} type="search" className={field} value={words} onChange={(e) => setWords(e.target.value)} placeholder="Find a place" autoComplete="off" enterKeyHint="search" />
        <KindPill places={places} value={kind} onChange={setKind} />
      </div></div>
      <div className="mt-1 flex min-h-11 items-center justify-between gap-3">
        <p className="text-muted" aria-live="polite">{room > 0 ? (value.length ? `${value.length} chosen` : `Up to ${most}`) : `${most} is the most`}</p>
        {ids.length > 1 && ids.length <= most && (every || lacking <= room) && (
          <button type="button" className="min-h-11 font-bold underline decoration-current/35 decoration-2 underline-offset-4 active:opacity-60" onClick={() => onChange(every ? value.filter((x) => !ids.includes(x)) : [...new Set([...value, ...ids])])}>
            {every ? 'Choose none of these' : `Choose ${ids.length === 2 ? 'both' : `all ${ids.length}`}`}
          </button>
        )}
      </div>
      <ul className="divide-y divide-rule border-t border-rule">
        {shown.slice(0, count).map((i) => {
          const on = value.includes(i.place.ids[0])
          return <TickRow key={i.place.ids[0]} item={i} on={on} disabled={!on && room <= 0} onChange={(yes) => onChange(yes ? [...value, i.place.ids[0]] : value.filter((x) => x !== i.place.ids[0]))} />
        })}
      </ul>
      {!shown.length && <p className="py-5 text-muted">Nothing on your list fits that.</p>}
      {shown.length > count && <button type="button" className="min-h-12 w-full font-bold underline decoration-current/35 decoration-2 underline-offset-4" onClick={() => setCount((n) => n + 80)}>Show more</button>}
    </>
  )
}
