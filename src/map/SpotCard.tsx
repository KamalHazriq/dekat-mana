import { ChevronRight } from 'lucide-react'
import { Mark } from '../components/Mark'
import type { Price } from '../components/PlaceCard'
import { describe, type Place } from '../lib/places'

/** One line for each of them. A tap opens the one that is meant. */
export function SpotList({ places, onOpen }: { places: Place[]; onOpen: (id: string) => void }) {
  return (
    <ul>
      {places.map((p) => (
        <li key={p.ids[0]}>
          <button type="button" onClick={() => onOpen(p.ids[0])} className="flex min-h-12 w-full items-center gap-2.5 rounded-thumb px-2 py-1.5 text-left hover:bg-panel active:bg-press">
            <span className="min-w-0 flex-1">
              <b className="line-clamp-2 leading-[1.15] [overflow-wrap:anywhere]">{p.name}</b>
              <span className="mt-0.5 line-clamp-1 text-[0.9375rem] leading-snug text-muted"><Mark place={p} className="mr-1.5" />{describe(p)}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Everything that stands on one spot, because only one tag has room there. */
export function SpotCard({ places, costOf, onOpen }: { places: Place[]; costOf: (p: Place) => Price | null; onOpen: (id: string) => void }) {
  const price = costOf(places[0])
  return (
    <div role="group" aria-label={`${places.length} places here`} className="pin-card flex max-h-(--most) w-[min(16rem,62vw)] flex-col overflow-hidden rounded-card bg-bg text-ink">
      <p className="tnum flex shrink-0 flex-wrap items-baseline justify-between gap-x-3 px-3.5 pt-3 pb-1.5 text-[0.9375rem] leading-tight text-muted">
        <b className="text-ink">{places.length} places here</b>
        {price && <span className="whitespace-nowrap">{[price.figure, price.unit].filter(Boolean).join(' ')}</span>}
      </p>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-1.5 pb-1.5"><SpotList places={places} onOpen={onOpen} /></div>
    </div>
  )
}
