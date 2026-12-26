import { useState } from 'react'
import type { Backend, Candidate, Patch } from '../data/backend'
import { bearing, compassWord, distance, formatDistance, type Point } from '../lib/geo'
import { mapsSearchUrl, mapsUrl, wazeUrl } from '../lib/maps'
import { describe, hasLocation, type Place } from '../lib/places'
import { LocationFinder } from './LocationFinder'
import { LinkButton, Sheet } from './ui'

export function PlaceSheet({
  place, backend, origin, areaName, here, onPatch, onRemove, onClose,
}: {
  place: Place
  backend: Backend
  origin: Point | null
  /** Set when distances are from an area picked by hand, not from the phone. */
  areaName: string
  here: Point | null
  onPatch: (patch: Patch, done: string, undo: Patch | null) => void
  onRemove: () => void
  onClose: () => void
}) {
  const [fixing, setFixing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const located = hasLocation(place)
  const doubtful = place.confidence === 'low' || place.confidence === 'medium'
  const where = [place.area, place.city].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')

  function relocate(c: Candidate | null) {
    if (!c) return
    const same = c.placeId !== '' && c.placeId === place.placeId
    onPatch(
      {
        lat: c.lat, lng: c.lng, address: c.address, google_name: c.name, place_id: c.placeId, geo_confidence: 'high',
        // The rating and type belonged to the old, wrong match.
        ...(same ? {} : { google_rating: '' as const, google_reviews: '' as const, primary_type: '' }),
        ...(c.area ? { area: c.area } : {}),
        ...(c.city ? { city: c.city } : {}),
      },
      'Location saved',
      null,
    )
    setFixing(false)
  }

  return (
    <Sheet title={place.name} onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-1">
          <p className="text-muted">{describe(place)}</p>
          {located && origin && (
            <p>
              {(() => {
                const m = distance(origin, place)
                const way = compassWord(bearing(origin, place))
                if (areaName) return m < 500 ? `Close to the middle of ${areaName}` : `About ${formatDistance(m)} ${way} of ${areaName}`
                return m < 30 ? 'You are here' : `${formatDistance(m)} ${way}, in a straight line`
              })()}
            </p>
          )}
          {(place.address || where) && <p>{place.address || where}</p>}
          {place.price && <p>{place.price}</p>}
          {place.googleRating !== null && (
            <p>
              {place.googleRating.toFixed(1)} on Google
              {place.googleReviews !== null && `, ${place.googleReviews.toLocaleString('en')} reviews`}
            </p>
          )}
          {place.notes && <p className="pt-2 break-words whitespace-pre-wrap">{place.notes}</p>}
        </div>

        {located && doubtful && !fixing && (
          <p className="text-warn">
            {place.confidence === 'low' ? 'This pin may be wrong. ' : 'Check this pin. '}
            {place.matchedName && <>The map matched it to “{place.matchedName}”.</>}
          </p>
        )}

        {located ? (
          <div className="flex gap-2">
            <LinkButton look="go" href={mapsUrl(place)}>Google Maps</LinkButton>
            <LinkButton href={wazeUrl(place)}>Waze</LinkButton>
          </div>
        ) : (
          !fixing && (
            <div className="space-y-3">
              <p className="text-muted">This is saved without a location, so it does not show by distance.</p>
              <LinkButton look="go" href={mapsSearchUrl(place.name)}>Find one on Google Maps</LinkButton>
            </div>
          )
        )}

        {fixing && (
          <LocationFinder
            backend={backend}
            suggested={[place.name, where].filter(Boolean).join(', ')}
            here={here}
            near={origin}
            chosen={null}
            onChoose={relocate}
          />
        )}

        <div className="divide-y divide-rule border-y border-rule">
          {place.link && (
            <a href={place.link} target="_blank" rel="noopener noreferrer" className="flex min-h-13 items-center text-link active:opacity-70">
              Watch the TikTok
            </a>
          )}
          <button
            type="button"
            className="flex min-h-13 w-full items-center text-left text-link active:opacity-70"
            onClick={() =>
              onPatch(
                place.visited
                  ? { visited: false, visited_at: '' }
                  : { visited: true, visited_at: new Date().toLocaleDateString('en-CA') },
                place.visited ? 'Back on your wishlist' : 'Marked as been here',
                { visited: place.visited, visited_at: place.visitedAt },
              )
            }
          >
            {place.visited ? 'Put back on the wishlist' : 'I’ve been here'}
          </button>
          <button type="button" className="flex min-h-13 w-full items-center text-left text-link active:opacity-70" onClick={() => setFixing((f) => !f)}>
            {fixing ? 'Keep the location as it is' : located ? 'Fix the location' : 'Set the location'}
          </button>
          {place.addedInApp && backend.canRemove && (
            <button
              type="button"
              className="flex min-h-13 w-full items-center text-left text-warn active:opacity-70"
              onClick={() => (confirming ? onRemove() : setConfirming(true))}
            >
              {confirming ? 'Tap again to remove it from your sheet' : 'Remove'}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  )
}
