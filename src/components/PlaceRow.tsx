import { bearing, compassWord, formatDistance, type Point } from '../lib/geo'
import { describe, type Near, type Place } from '../lib/places'
import { Arrow } from './ui'

export function PlaceRow({ item, from, rough, heading, onOpen }: { item: Near; from: Point; rough: boolean; heading: number; onOpen: (p: Place) => void }) {
  const { place, metres } = item
  const b = bearing(from, place)
  return (
    <li className="border-b border-rule last:border-0">
      <button type="button" onClick={() => onOpen(place)} className="flex min-h-[64px] w-full items-center gap-3 py-2.5 text-left active:bg-panel">
        <span className="min-w-0 flex-1">
          <span className={`line-clamp-2 text-[1.125rem] leading-snug ${place.visited ? 'text-muted' : ''}`}>{place.name}</span>
          <span className="line-clamp-2 text-[0.9375rem] leading-snug text-muted">
            {place.visited && 'Been here. '}
            {describe(place)}
          </span>
          {place.confidence === 'low' && <span className="block text-[0.9375rem] text-warn">Pin may be wrong</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2 text-right">
          <span className="tnum text-[1.125rem] whitespace-nowrap">{formatDistance(metres, rough)}</span>
          <Arrow turn={b - heading} className="size-4 text-link" />
          <span className="sr-only">{compassWord(b)}</span>
        </span>
      </button>
    </li>
  )
}
