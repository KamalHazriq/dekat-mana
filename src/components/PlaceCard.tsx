import { Fragment, memo } from 'react'
import { Check, Star } from 'lucide-react'
import { formatDrive, guessMinutes, type Drive } from '../data/routes'
import { useSign } from '../hooks/useHours'
import { formatDistance } from '../lib/geo'
import { describe, type Place } from '../lib/places'
import { Mark } from './Mark'
import { Thumb, useSeen } from './Picture'

export interface Away {
  metres: number
  rough: boolean
  drive?: Drive
  /** Which way it is, in degrees from north. */
  bearing?: number
}

/** Under about a kilometre people walk, so the walk is what is shown. */
export const walks = (metres: number, rough: boolean) => metres < 900 && !rough
export const walkMinutes = (metres: number) => Math.max(1, Math.round((metres * 1.3) / 78))

/** How long it takes to get there, for sorting and for whether it will still be open. */
export const minutesAway = (a: Away) => (walks(a.metres, a.rough) ? walkMinutes(a.metres) : a.drive ? Math.round(a.drive.seconds / 60) : Math.round(guessMinutes(a.metres)))

/** The figure that stands where a menu has its price: minutes when they are known, distance when not. */
export function priceOf(away: Away): { figure: string; unit: string; spoken: string } {
  if (walks(away.metres, away.rough)) {
    if (away.metres < 30) return { figure: '0', unit: 'You are here', spoken: 'You are here' }
    const n = walkMinutes(away.metres)
    return { figure: String(n), unit: 'min walk', spoken: `${n} minute walk` }
  }
  if (away.drive) {
    const text = formatDrive(away.drive)
    const m = text.match(/^(\d+) min$/)
    return m ? { figure: m[1], unit: 'min drive', spoken: `${m[1]} minute drive` } : { figure: text.replace(/\s*min$/, '').replace(' h ', 'h'), unit: 'drive', spoken: `${text} drive` }
  }
  const text = formatDistance(away.metres, away.rough)
  const m = text.match(/^([\d.]+) (k?m)$/)
  return m ? { figure: m[1], unit: m[2], spoken: text } : { figure: '', unit: text, spoken: text }
}

export function Rating({ place, count = false }: { place: Place; count?: boolean }) {
  if (place.googleRating === null) return null
  return (
    <span className="tnum whitespace-nowrap">
      <Star className="mr-1 inline-block size-[0.9em] fill-star align-[-0.08em] text-star" aria-hidden="true" />
      <span className="sr-only">Rated </span>
      {place.googleRating.toFixed(1)}
      {count && place.googleReviews !== null && <span className="ml-1 text-muted">({place.googleReviews.toLocaleString('en')})</span>}
    </span>
  )
}

/** Breaks a line between "Theme park" and "Subang Jaya", never inside either. */
export const Words = ({ of }: { of: string }) => of.split(', ').map((part, i, all) => (
  <Fragment key={i}>{i > 0 && ' '}<span className="inline-block max-w-full">{part}{i < all.length - 1 && ','}</span></Fragment>
))

/** The same trip, though worked out again. */
const sameAway = (a: Away | null, b: Away | null) =>
  a === b || (a !== null && b !== null && a.metres === b.metres && a.rough === b.rough && a.drive?.seconds === b.drive?.seconds && a.drive?.metres === b.drive?.metres)

interface Row {
  place: Place
  away: Away | null
  lead?: boolean
  onOpen: (p: Place) => void
}
/** One line of the menu. The nearest one is set larger: it is the answer the app is opened for. Drawn again only when what it says has changed. */
export const PlaceRow = memo(function PlaceRow({ place, away, lead = false, onOpen }: Row) {
  const pic = useSeen(place)
  const price = away && priceOf(away)
  const door = useSign(place, away ? minutesAway(away) : 0)
  const shut = door?.state === 'closed'
  const friend = place.others.filter((o) => o.stars > 0)
  return (
    <li className="border-b border-rule last:border-0" style={lead ? undefined : { contentVisibility: 'auto', containIntrinsicSize: 'auto 76px' }}>
      <button
        type="button"
        data-first={lead || undefined}
        onClick={() => onOpen(place)}
        className={`flex w-full gap-3 px-4 text-left hover:bg-panel active:bg-panel ${lead ? 'py-4' : 'py-3'}`}
      >
        {price && (
          <span className="tnum w-15 shrink-0">
            <span className={shut ? 'text-muted' : ''} aria-hidden="true">
              {price.figure && (
                <span className={`block leading-[0.86] font-extrabold tracking-[-0.02em] ${price.figure.length > 3 ? 'text-[1.375rem] leading-[1.2]' : lead ? 'text-[2.75rem]' : 'text-[1.875rem]'}`}>{price.figure}</span>
              )}
              <span className={`block text-[0.875rem] leading-tight ${price.figure ? 'mt-1 text-muted' : 'pt-1 font-bold'}`}>{price.unit}</span>
            </span>
            <span className="sr-only">{price.spoken}. </span>
          </span>
        )}
        <span className="min-w-0 flex-1 self-center">
          <span className={`line-clamp-2 leading-[1.15] font-bold ${lead ? 'text-[1.4375rem]' : 'text-[1.1875rem]'}`}>{place.name}</span>
          {/* Runs on as one sentence, so a short one takes one line and a long one never loses its rating. */}
          <span className="mt-1 line-clamp-2 text-[0.9375rem] leading-snug text-muted">
            <Mark place={place} className="mr-1.5" />
            <span className="mr-2.5"><Words of={describe(place)} /></span>{' '}
            {place.visited && (
              <span className="mr-2.5 font-bold whitespace-nowrap text-ink">
                <Check className="mr-0.5 inline-block size-3.5 align-[-0.1em]" strokeWidth={3.5} aria-hidden="true" />Been
              </span>
            )}{' '}
            <span className="text-ink"><Rating place={place} /></span>
            {friend.map((o) => <span key={o.name} className="ml-2.5 whitespace-nowrap text-ink">{o.name} <span aria-hidden="true">★</span><span className="sr-only">gave it</span> {o.stars}</span>)}
          </span>
          {/* Closed places stay where they are. They only say so. */}
          {door && door.state !== 'open' && <span className={`mt-0.5 block text-[0.9375rem] leading-snug font-bold ${shut ? 'text-warn' : ''}`}>{door.text}</span>}
        </span>
        {pic && <Thumb pic={pic} className={lead ? 'size-20' : 'size-15'} />}
      </button>
    </li>
  )
}, (a, b) => a.place === b.place && a.lead === b.lead && a.onOpen === b.onOpen && sameAway(a.away, b.away))
