import { Bookmark, BookmarkCheck } from 'lucide-react'
import type { Find } from '../data/finds'
import { DOT, sortOf } from '../lib/kinds'
import { describe, hasLocation } from '../lib/places'
import { sayUntil } from '../lib/visits'
import { priceOf, Rating, type Away } from './PlaceCard'

/** A line for a place that is not on the list yet, with its own button to put it there. */
export function FindRow({ find, away, saved, onOpen, onSave }: {
  find: Find
  away: Away | null
  /** Already on the list. */
  saved: boolean
  onOpen: () => void
  onSave: () => void
}) {
  const price = away && priceOf(away)
  return (
    <li className="flex items-stretch border-b border-rule last:border-0">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 gap-3 py-3 pl-5 text-left hover:bg-panel active:bg-panel">
        {/* With no starting point there is nothing to measure from, so the words take the room. */}
        {(price || !hasLocation(find)) && <span className="tnum w-15 shrink-0">
          {price ? (
            <>
              <span aria-hidden="true">
                {price.figure && <span className={`block font-extrabold tracking-[-0.02em] ${price.figure.length > 3 ? 'text-[1.375rem] leading-[1.2]' : 'text-[1.875rem] leading-[0.86]'}`}>{price.figure}</span>}
                <span className={`block text-[0.875rem] leading-tight ${price.figure ? 'mt-1 text-muted' : 'pt-1 font-bold'}`}>{price.unit}</span>
              </span>
              <span className="sr-only">{price.spoken}. </span>
            </>
          ) : <span className="block pt-1 text-[0.875rem] leading-tight text-muted">No pin yet</span>}
        </span>}
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <span className="line-clamp-2 text-[1.1875rem] leading-[1.15] font-bold">{find.name}</span>
          <span className="mt-1 line-clamp-2 text-[0.9375rem] leading-snug text-muted">
            <span className={`mr-1.5 inline-block size-2 rounded-[2px] ${DOT[sortOf(find)]}`} aria-hidden="true" />
            {describe(find)}{find.price && <span className={`ml-2 font-bold text-ink ${find.price.length > 16 ? '' : 'whitespace-nowrap'}`}>{find.price}</span>}{' '}
            <span className="text-ink"><Rating place={find} /></span>
          </span>
          {find.until && <span className="mt-1 line-clamp-1 text-[1rem] leading-snug font-bold">Until {sayUntil(find.until)}</span>}
          {find.why && <span className="mt-1 line-clamp-2 text-[1rem] leading-snug">{find.why}</span>}
        </span>
      </button>
      <button
        type="button" onClick={saved ? onOpen : onSave} aria-label={saved ? `${find.name} is on your list` : `Save ${find.name} to your list`}
        className="grid w-16 shrink-0 place-items-center active:scale-90 motion-safe:transition-transform"
      >
        <span className={`grid size-11 place-items-center rounded-full ${saved ? 'pop bg-ink text-bg' : 'bg-panel'}`}>
          {saved ? <BookmarkCheck className="size-5.5" aria-hidden="true" /> : <Bookmark className="size-5.5" aria-hidden="true" />}
        </span>
      </button>
    </li>
  )
}
