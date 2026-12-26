import { Star } from 'lucide-react'
import { DOT, sortOf } from '../lib/kinds'
import { describe, type Place } from '../lib/places'
import { parseDay, shortMonth } from '../lib/visits'
import { Thumb, useSeen } from './Picture'

export function OwnStars({ n, className = 'size-4.5' }: { n: number; className?: string }) {
  return (
    <span role="img" aria-label={`You gave it ${n} ${n === 1 ? 'star' : 'stars'}`} className="inline-flex gap-0.5 align-[-0.15em]">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={`${className} ${i <= n ? 'fill-star text-star' : 'text-muted/50'}`} aria-hidden="true" />)}
    </span>
  )
}

/** One visit in the diary. The day stands where the minutes do in the list. */
export function BeenRow({ place, best, onOpen, onRate }: { place: Place; best: boolean; onOpen: () => void; onRate: () => void }) {
  const pic = useSeen(place)
  const day = parseDay(place.visitedAt)
  // Groups with no date, or no stars, have nothing to put in the column, so the words take the room.
  const column = best ? place.stars > 0 : Boolean(day)
  return (
    <li className="border-b border-rule last:border-0" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 80px' }}>
      <div className="relative flex gap-3 px-5 py-3 hover:bg-panel">
        {column && <span className="tnum w-15 shrink-0">
          {best ? (
            place.stars > 0 && <><b className="block text-[1.875rem] leading-[0.86] font-extrabold">{place.stars}</b><span className="mt-1 block text-[0.875rem] leading-tight text-muted">{place.stars === 1 ? 'star' : 'stars'}</span></>
          ) : day ? (
            <><b className="block text-[1.875rem] leading-[0.86] font-extrabold">{day.getDate()}</b><span className="mt-1 block text-[0.875rem] leading-tight text-muted">{shortMonth(day)}</span></>
          ) : null}
        </span>}
        <span className="min-w-0 flex-1 self-center [overflow-wrap:anywhere]">
          {/* The whole line opens the place. "Rate it" sits above that. */}
          <button type="button" onClick={onOpen} className="block w-full text-left after:absolute after:inset-0">
            <span className="line-clamp-2 text-[1.1875rem] leading-[1.15] font-bold">{place.name}</span>
          </button>
          <span className="mt-1 line-clamp-1 text-[0.9375rem] leading-snug text-muted">
            <span className={`mr-1.5 inline-block size-2 rounded-[2px] ${DOT[sortOf(place)]}`} aria-hidden="true" />{describe(place)}
          </span>
          {place.review && <span className="mt-1 line-clamp-2 text-[1rem] leading-snug">{place.review}</span>}
          {place.stars ? (
            !best && <span className="mt-1.5 block"><OwnStars n={place.stars} /></span>
          ) : (
            <button type="button" onClick={onRate} className="relative z-[1] -mb-2 -ml-2 inline-flex min-h-11 items-center gap-1.5 px-2 font-bold underline decoration-current/35 decoration-2 underline-offset-4">Rate it</button>
          )}
        </span>
        {pic && <Thumb pic={pic} className="size-15" />}
      </div>
    </li>
  )
}
