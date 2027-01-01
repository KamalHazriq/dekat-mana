import { Mark } from '../components/Mark'
import { Eg, useLook } from '../components/Picture'
import { Rating, type Price } from '../components/PlaceCard'
import { describe, type Place } from '../lib/places'

/** What rises from a pin under the mouse: the place at a glance. A click opens it. */
export function PinCard({ place, price }: { place: Place; price: Price | null }) {
  const pic = useLook(place)
  const photo = pic.fit === 'photo'
  return (
    <div className="pin-card w-60 overflow-hidden rounded-card bg-bg text-ink">
      {photo && <span className="relative block h-28"><img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />{pic.example && <Eg />}</span>}
      <div className="flex items-start gap-3 p-3.5">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-[1.1875rem] leading-[1.15] font-bold [overflow-wrap:anywhere]">{place.name}</p>
          <p className="mt-1 line-clamp-2 text-[0.9375rem] leading-snug text-muted"><Mark place={place} className="mr-1.5" />{describe(place)} <span className="ml-1 text-ink"><Rating place={place} /></span></p>
          {price && (
            <p className="tnum mt-2.5 flex items-baseline gap-1.5 leading-none">
              {price.figure && <b className="figure text-[2.125rem] leading-[0.8]">{price.figure}</b>}
              <b className="text-[0.9375rem] whitespace-nowrap">{price.unit}</b>
              {price.far && <b className="ml-2.5 text-[1.0625rem] whitespace-nowrap">{price.far}</b>}
            </p>
          )}
        </div>
        {!photo && <img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-thumb bg-white object-cover" />}
      </div>
    </div>
  )
}
