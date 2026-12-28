import { Fragment, memo } from 'react'
import { Check, Footprints, Navigation2, Star } from 'lucide-react'
import { formatDrive, guessMinutes, type Drive } from '../data/routes'
import { useSign } from '../hooks/useHours'
import { formatDistance, walkMinutes, walks } from '../lib/geo'
import { astray, describe, type Place } from '../lib/places'
import { Mark } from './Mark'
import { Thumb, useSeen } from './Picture'

export interface Away {
  metres: number
  rough: boolean
  drive?: Drive
  /** Which way it is, in degrees from north. */
  bearing?: number
}

/** How long it takes to get there, for sorting and for whether it will still be open. */
export const minutesAway = (a: Away) => (walks(a.metres, a.rough) ? walkMinutes(a.metres) : a.drive ? Math.round(a.drive.seconds / 60) : Math.round(guessMinutes(a.metres)))

export interface Price {
  figure: string
  unit: string
  /** How far that is, by road for a drive. '' when the figure is the distance itself. */
  far: string
  walk: boolean
  spoken: string
}

/** The figure that stands where a menu has its price: minutes when they are known, distance when not. */
export function priceOf(away: Away): Price {
  if (walks(away.metres, away.rough)) {
    if (away.metres < 30) return { figure: '0', unit: 'You are here', far: '', walk: true, spoken: 'You are here' }
    const n = walkMinutes(away.metres)
    const far = formatDistance(away.metres)
    return { figure: String(n), unit: 'min walk', far, walk: true, spoken: `${n} minute walk, ${far}` }
  }
  if (away.drive) {
    const text = formatDrive(away.drive)
    const m = text.match(/^(\d+) min$/)
    const far = formatDistance(away.drive.metres)
    return m
      ? { figure: m[1], unit: 'min drive', far, walk: false, spoken: `${m[1]} minute drive, ${far}` }
      : { figure: text.replace(/\s*min$/, '').replace(' h ', 'h'), unit: 'drive', far, walk: false, spoken: `${text} drive, ${far}` }
  }
  const text = formatDistance(away.metres, away.rough)
  const m = text.match(/^([\d.]+) (k?m)$/)
  return m ? { figure: m[1], unit: m[2], far: '', walk: false, spoken: text } : { figure: '', unit: text, far: '', walk: false, spoken: text }
}

/** The column at the start of a line: the minutes, and under them the distance. */
export function Cost({ price, quiet = false }: { price: Price; quiet?: boolean }) {
  const { figure, far } = price
  // "min" is short enough to stand beside the figure. A drive needs no word of its own, and a walk has a mark.
  const unit = far ? (price.unit.startsWith('min') ? 'min' : '') : price.unit
  return (
    <span className="tnum w-18 shrink-0">
      <span className={quiet ? 'text-muted' : ''} aria-hidden="true">
        <span className="flex items-baseline gap-1">
          {figure && <span className={`figure ${figure.length > 3 ? 'text-[1.875rem] leading-[0.92]' : 'text-[2.5rem] leading-[0.76]'}`}>{figure}</span>}
          {unit && <span className={`text-[0.9375rem] leading-tight ${figure ? 'text-muted' : 'font-bold'}`}>{unit}</span>}
        </span>
        {far && (
          <span className="mt-1.5 flex items-center gap-1 text-[0.9375rem] leading-tight font-bold whitespace-nowrap">
            {price.walk && <Footprints className="size-3.5 shrink-0 text-muted" />}{far}
          </span>
        )}
      </span>
      <span className="sr-only">{price.spoken}. </span>
    </span>
  )
}

/** The minutes of the nearest one, as tall as its picture, with what they are and how far beside their foot. */
function Answer({ price, quiet }: { price: Price; quiet: boolean }) {
  return (
    <span className="answer-price tnum min-w-0 self-end">
      <span className={`flex flex-wrap items-end gap-x-2.5 gap-y-2 ${quiet ? 'text-muted' : ''}`} aria-hidden="true">
        {price.figure && <span className={`figure answer-figure leading-[0.74] ${price.figure.length > 3 ? 'text-[5rem]' : 'text-[6.5rem]'}`}>{price.figure}</span>}
        <span className="text-[1.1875rem] leading-[1.1] font-bold">
          {price.unit}
          {price.far && <span className="block font-normal text-muted">{price.far}</span>}
        </span>
      </span>
      <span className="sr-only">{price.spoken}. </span>
    </span>
  )
}

/** What the large figure on a page counts, and how far that is. On the narrowest phones one stands on the other, to leave room for the rating. */
export const Beside = ({ price }: { price: Price }) => (
  <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[1.1875rem] leading-none font-bold whitespace-nowrap max-[359px]:flex-col max-[359px]:text-[1.125rem]">
    <span>{price.unit}</span>
    {price.far && <span>{price.far}</span>}
  </span>
)

/** Which way the nearest one is, on a small dial with north at the top. It stands where a photo would, and only when the way is known. */
function Bearing({ to }: { to: number }) {
  return (
    <span className="answer-dial relative grid size-20 shrink-0 place-items-center rounded-full border border-rule text-key" aria-hidden="true">
      <span className="absolute inset-3 rounded-full border border-rule" />
      <b className="absolute -top-[0.5em] bg-(--c-bg) px-1 text-[0.8125rem] leading-none text-muted">N</b>
      <Navigation2 className="relative size-8 fill-current" style={{ transform: `rotate(${to}deg)` }} />
    </span>
  )
}

export function Rating({ place, count = false }: { place: Place; count?: boolean }) {
  if (place.googleRating === null || astray(place)) return null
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
  a === b || (a !== null && b !== null && a.metres === b.metres && a.bearing === b.bearing && a.rough === b.rough && a.drive?.seconds === b.drive?.seconds && a.drive?.metres === b.drive?.metres)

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
    <li className="@container border-b border-rule last:border-0" style={lead ? undefined : { contentVisibility: 'auto', containIntrinsicSize: 'auto 76px' }}>
      <button
        type="button"
        data-first={lead || undefined}
        onClick={() => onOpen(place)}
        data-place={place.ids[0]}
        className={`flex w-full px-4 text-left hover:bg-panel active:bg-panel data-hot:bg-panel ${lead ? 'answer flex-wrap items-end justify-between gap-x-4 gap-y-3 py-4' : 'gap-3 py-3 @max-[15rem]:flex-wrap @max-[15rem]:justify-between'}`}
      >
        {price && (lead ? <Answer price={price} quiet={shut} /> : <Cost price={price} quiet={shut} />)}
        <span className={lead && price ? 'answer-name order-last min-w-0 basis-full' : 'min-w-0 flex-1 self-center @max-[15rem]:order-last @max-[15rem]:basis-full'}>
          <span className={`${lead ? 'line-clamp-3' : 'line-clamp-2'} ${lead ? 'text-[1.6875rem] leading-[1.05] font-extrabold text-balance' : 'text-[1.1875rem] leading-[1.15] font-bold'}`}>{place.name}</span>
          {/* Runs on as one sentence, so a short one takes one line and a long one never loses its rating. */}
          <span className="mt-1 line-clamp-3 text-[0.9375rem] leading-snug text-muted">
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
          {astray(place) && <span className="mt-0.5 block text-[0.9375rem] leading-snug font-bold text-warn">The pin may be wrong</span>}
          {/* Closed places stay where they are. They only say so. */}
          {door && door.state !== 'open' && <span className={`mt-0.5 block text-[0.9375rem] leading-snug font-bold ${shut ? 'text-warn' : ''}`}>{door.text}</span>}
        </span>
        {pic ? <Thumb pic={pic} className={lead ? 'size-24' : 'size-15'} /> : lead && away?.bearing !== undefined && !away.rough && away.metres >= 30 && <Bearing to={away.bearing} />}
      </button>
    </li>
  )
}, (a, b) => a.place === b.place && a.lead === b.lead && a.onOpen === b.onOpen && sameAway(a.away, b.away))
