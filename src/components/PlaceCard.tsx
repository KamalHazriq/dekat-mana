import { Car, Check, Footprints, Star } from 'lucide-react'
import { formatDrive, type Drive } from '../data/routes'
import { formatDistance } from '../lib/geo'
import { describe, type Place } from '../lib/places'
import { Picture } from './Picture'

export interface Away {
  metres: number
  rough: boolean
  drive?: Drive
}

/** Under about a kilometre people walk, so the walk is what is shown. */
export const walks = (metres: number, rough: boolean) => metres < 900 && !rough
export const walkMinutes = (metres: number) => Math.max(1, Math.round((metres * 1.3) / 78))

export function Trip({ away, className = '' }: { away: Away; className?: string }) {
  const walk = walks(away.metres, away.rough)
  if (!walk && !away.drive) return null
  const Icon = walk ? Footprints : Car
  return (
    <span className={`tnum inline-flex items-center gap-1 whitespace-nowrap ${className}`}>
      <Icon className="size-[1.05em]" aria-hidden="true" />
      {walk ? `${walkMinutes(away.metres)} min` : formatDrive(away.drive!)}
      <span className="sr-only">{walk ? ' walk' : ' drive'}</span>
    </span>
  )
}

export function Rating({ place, count = false }: { place: Place; count?: boolean }) {
  if (place.googleRating === null) return null
  return (
    <span className="tnum inline-flex items-center gap-1 whitespace-nowrap">
      <Star className="size-[0.95em] fill-star text-star" aria-hidden="true" />
      <span className="sr-only">Rated </span>
      {place.googleRating.toFixed(1)}
      {count && place.googleReviews !== null && <span className="text-muted">({place.googleReviews.toLocaleString('en')})</span>}
    </span>
  )
}

/** The nearest one gets the room: it is the answer the app is opened for. */
export function NearestCard({ place, away, onOpen }: { place: Place; away: Away; onOpen: (p: Place) => void }) {
  return (
    <button type="button" onClick={() => onOpen(place)} className="block w-full text-left active:opacity-85">
      <Picture place={place} wide className="h-[min(10rem,22dvh)] w-full rounded-[20px]" />
      <span className="mt-3 flex items-start justify-between gap-4">
        <span className="min-w-0">
          <span className="line-clamp-2 text-[1.375rem] leading-[1.15] font-bold">{place.name}</span>
          <span className="mt-1 line-clamp-1 text-muted">{describe(place)}</span>
          <span className="mt-0.5 block text-[0.9375rem] empty:hidden"><Rating place={place} count /></span>
        </span>
        <span className="shrink-0 text-right">
          <span className="tnum block text-[1.375rem] leading-[1.15] font-bold">{formatDistance(away.metres, away.rough)}</span>
          <Trip away={away} className="mt-1 text-muted" />
        </span>
      </span>
    </button>
  )
}

export function PlaceRow({ place, away, onOpen }: { place: Place; away: Away | null; onOpen: (p: Place) => void }) {
  return (
    <li style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 104px' }}>
      <button type="button" onClick={() => onOpen(place)} className="flex w-full items-center gap-3.5 py-2.5 text-left active:opacity-70">
        <Picture place={place} className="size-[5.25rem] shrink-0 rounded-thumb" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[1.0625rem] leading-[1.2] font-bold">{place.name}</span>
          <span className="mt-0.5 line-clamp-1 text-[0.9375rem] text-muted">{describe(place)}</span>
          <span className="mt-0.5 flex items-center gap-3 text-[0.9375rem] empty:hidden">
            <Rating place={place} />
            {place.visited && (
              <span className="inline-flex items-center gap-1 text-brand">
                <Check className="size-4" strokeWidth={3} aria-hidden="true" /> Been
              </span>
            )}
          </span>
        </span>
        {away && (
          <span className="shrink-0 self-start pt-3.5 text-right">
            <span className="tnum block text-[1.0625rem] leading-[1.2] font-bold">{formatDistance(away.metres, away.rough)}</span>
            <Trip away={away} className="mt-0.5 text-[0.9375rem] text-muted" />
          </span>
        )}
      </button>
    </li>
  )
}
