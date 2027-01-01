import { isFind } from '../data/finds'
import { useSign } from '../hooks/useHours'
import { DOT, sortOf } from '../lib/kinds'
import { describe, type Place } from '../lib/places'
import { sayUntil } from '../lib/visits'
import { useLook } from './Picture'
import { minutesAway, priceOf, Rating, type Away } from './PlaceCard'
import { Way } from './Way'

/** One place on a card: the minutes on a signboard in the colour of its kind, then the name and the reason to go. */
export function DeckCard({ place, away, because }: { place: Place; away: Away | null; /** Why this one was picked. */ because?: string }) {
  const pic = useLook(place)
  const price = away && priceOf(away)
  const door = useSign(place, away ? minutesAway(away) : 0)
  const photo = pic?.fit === 'photo'
  const find = isFind(place) ? place : null
  const words = find ? find.why : place.notes
  const small = price && price.figure.length > 3
  return (
    <article className="card flex h-full flex-col overflow-hidden rounded-sheet border border-rule bg-bg [overflow-wrap:anywhere]">
      <div className={`card-board relative flex min-h-28 flex-1 items-end justify-between gap-3 px-5 pt-5 pb-4 text-on-kind ${DOT[sortOf(place)]}`}>
        {!photo && away?.bearing !== undefined && !away.rough && away.metres >= 30 && <Way bearing={away.bearing} />}
        {photo && <img src={pic.src} alt="" draggable={false} referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
        {pic.example && <span className="absolute top-3 right-3 rounded-[8px] bg-bg/92 px-2 py-1.5 text-[0.875rem] leading-none font-bold text-ink">Example photo</span>}
        {price ? (
          <p className={`tnum relative flex min-w-0 flex-wrap items-baseline gap-x-2 ${photo ? '-mb-1 -ml-2 rounded-thumb bg-bg px-3 py-2 text-ink' : ''}`}>
            {price.figure && <b className={`card-figure figure ${photo ? 'text-[3rem] leading-[0.78]' : small ? 'text-[5.75rem] leading-[0.76]' : 'text-[8.5rem] leading-[0.74]'}`}>{price.figure}</b>}
            <b className={`card-unit leading-none ${photo ? 'text-[1.125rem]' : 'text-[1.5rem]'}`}>{price.unit}</b>
            {price.far && <b className={`card-unit card-far ml-1.5 leading-none ${photo ? 'text-[1.125rem]' : 'text-[1.5rem]'}`}>{price.far}</b>}
          </p>
        ) : <p className="relative text-[1.25rem] font-bold">{place.lat === null ? 'No pin yet' : ''}</p>}
        {pic && !photo && <img src={pic.src} alt="" draggable={false} referrerPolicy="no-referrer" className="size-16 shrink-0 self-start rounded-thumb bg-white object-cover" />}
      </div>
      <div className="card-text flex-none px-5 pt-4 pb-5">
        <h3 className={`line-clamp-2 font-extrabold text-balance ${place.name.length > 26 ? 'text-[1.5rem] leading-[1.1]' : 'text-[1.875rem] leading-[1.05]'}`}>{place.name}</h3>
        <p className="card-facts mt-1.5 line-clamp-2 text-muted">
          {describe(place)} <span className="ml-1.5 text-ink"><Rating place={place} /></span>
          {place.price && <span className={`ml-2 font-bold text-ink ${place.price.length > 16 ? '' : 'whitespace-nowrap'}`}>{place.price}</span>}
        </p>
        {door && <p className={`mt-1.5 leading-snug font-bold ${door.state === 'closed' ? 'text-warn' : ''}`}>{door.text}</p>}
        {because && <p className="card-why mt-1.5 line-clamp-2 leading-snug font-bold">{because}</p>}
        {find?.until && <p className="mt-1.5 line-clamp-1 font-bold">Until {sayUntil(find.until)}</p>}
        {words && <p className="card-words mt-2.5 line-clamp-3 text-[1.125rem] leading-snug whitespace-pre-line">{words}</p>}
        {find?.get && <p className="card-try mt-2 line-clamp-2 text-[1.0625rem] leading-snug"><b>Try</b> {find.get}</p>}
      </div>
    </article>
  )
}
