import { memo } from 'react'
import { Star } from 'lucide-react'
import { describe, type Place } from '../lib/places'
import { parseDay, shortMonth } from '../lib/visits'
import { Mark } from './Mark'
import { Thumb, useSeen } from './Picture'

export function OwnStars({ n, className = 'size-4.5' }: { n: number; className?: string }) {
  return (
    <span role="img" aria-label={`You gave it ${n} ${n === 1 ? 'star' : 'stars'}`} className="inline-flex gap-0.5 align-[-0.15em]">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`${className} ${i <= n ? 'fill-star text-star' : 'text-muted/50'}`} aria-hidden="true" />)}
    </span>
  )
}

/** One visit in the diary. The day stands where the minutes do in the list. */
export const BeenRow = memo(function BeenRow({ place, onOpen, onRate }: { place: Place; onOpen: (p: Place) => void; onRate: (p: Place) => void }) {
  const pic = useSeen(place)
  const day = parseDay(place.visitedAt)
  const times = place.earlier.length > 0 && <span className="text-[0.9375rem] text-muted">{place.earlier.length + 1} visits</span>
  return (
    <li className="@container border-b border-rule last:border-0" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 80px' }}>
      <div className="relative flex gap-3 px-4 py-3 hover:bg-panel @max-[15rem]:flex-wrap @max-[15rem]:justify-between">
        {/* With no date there is nothing to put in the column, so the words take the room. */}
        {day && (
          <span className="tnum w-15 shrink-0">
            <b className="figure block text-[2.5rem] leading-[0.76]">{day.getDate()}</b>
            <span className="mt-1.5 block text-[0.875rem] leading-tight text-muted">{shortMonth(day)}</span>
          </span>
        )}
        <span className="min-w-0 flex-1 self-center [overflow-wrap:anywhere] @max-[15rem]:order-last @max-[15rem]:basis-full">
          {/* The whole line opens the place. "Rate it" sits above that. */}
          <button type="button" onClick={() => onOpen(place)} className="block w-full text-left after:absolute after:inset-0">
            <span className="line-clamp-2 text-[1.1875rem] leading-[1.15] font-bold">{place.name}</span>
          </button>
          <span className="mt-1 line-clamp-1 @max-[15rem]:line-clamp-2 text-[0.9375rem] leading-snug text-muted">
            <Mark place={place} className="mr-1.5" />{describe(place)}
          </span>
          {place.review && <span className="pretty mt-1 line-clamp-2 text-[1rem] leading-snug">{place.review}</span>}
          {place.stars ? (
            <span className="mt-1.5 flex items-center gap-2.5"><OwnStars n={place.stars} />{times}</span>
          ) : (
            <button type="button" onClick={() => onRate(place)} className="relative z-[1] -mb-2 -ml-2 inline-flex min-h-11 items-center gap-1.5 px-2 font-bold underline decoration-current/35 decoration-2 underline-offset-4">Rate it</button>
          )}
          {!place.stars && times}
        </span>
        {pic && <Thumb pic={pic} className="size-15" />}
      </div>
    </li>
  )
})
