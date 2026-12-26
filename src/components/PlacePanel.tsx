import { Camera, ChevronRight, CircleCheck, CircleDashed, ExternalLink, MapPin, Navigation, Play, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Backend, Candidate, Patch } from '../data/backend'
import { googleKey, loadGoogle, refused } from '../data/google'
import { dropPicture, ownPhoto, usePicture } from '../data/pictures'
import { formatDrive, type Drive } from '../data/routes'
import { bearing, compassWord, distance, formatDistance, type Point } from '../lib/geo'
import { load } from '../lib/device'
import { directionsUrl, mapsSearchUrl, mapsUrl, wazeUrl } from '../lib/maps'
import { describe, hasLocation, type Place } from '../lib/places'
import { LocationFinder } from './LocationFinder'
import { Picture } from './Picture'
import { Rating, walkMinutes, walks } from './PlaceCard'
import { Button, LinkButton, RoundButton } from './ui'

export function PlacePanel({
  place, backend, origin, areaName, here, drive, onPatch, onRemove, onClose, onSay,
}: {
  place: Place
  backend: Backend
  origin: Point | null
  /** Set when distances are from an area picked by hand, not from the phone. */
  areaName: string
  here: Point | null
  drive: Drive | undefined
  onPatch: (patch: Patch, done: string, undo: Patch | null) => void
  onRemove: () => void
  onClose: () => void
  onSay: (text: string) => void
}) {
  const pic = usePicture(place)
  const [fixing, setFixing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const located = hasLocation(place)
  const doubtful = place.confidence === 'low' || place.confidence === 'medium'
  const where = [place.area, place.city].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')
  const metres = located && origin ? distance(origin, place) : null
  const id = place.ids[0]
  const walk = metres !== null && walks(metres, Boolean(areaName))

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

  async function addPhoto(f: File | undefined) {
    if (!f) return
    try {
      await ownPhoto(id, f)
      onSay('Photo saved on this phone')
    } catch {
      onSay('That photo could not be saved')
    }
  }

  return (
    <article className="pb-safe">
      <div className="sticky top-0 z-10 h-0">
        <RoundButton label="Back to the list" onClick={onClose} className="lift absolute top-3 right-3 bg-bg">
          <X className="size-5" />
        </RoundButton>
      </div>

      <div data-first>
        <div className="relative">
          <Picture place={place} wide className="h-[min(10rem,22dvh)] w-full rounded-t-sheet" />
          <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
            <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Your photo" onChange={(e) => void addPhoto(e.target.files?.[0])} />
            {pic?.own ? (
              <RoundButton label="Remove your photo" onClick={() => void dropPicture(id)} className="lift bg-bg"><Trash2 className="size-5" /></RoundButton>
            ) : (
              <RoundButton label="Add your own photo" onClick={() => file.current?.click()} className="lift bg-bg"><Camera className="size-5" /></RoundButton>
            )}
            {pic?.credit && (pic.page ? (
              <a href={pic.page} target="_blank" rel="noopener noreferrer" className="-m-2 p-2 text-[0.8125rem] leading-none"><span className="block rounded-full bg-bg/90 px-2.5 py-1.5">{pic.credit}</span></a>
            ) : (
              <span className="rounded-full bg-bg/90 px-2.5 py-1.5 text-[0.8125rem] leading-none">{pic.credit}</span>
            ))}
          </div>
        </div>

        <div className="px-5 pt-4">
          <h2 className="text-[1.625rem] leading-[1.1] font-extrabold text-balance">{place.name}</h2>
          <p className="mt-1 text-muted">{describe(place)}{place.price && `, ${place.price}`}</p>
          <div className="mt-3 flex items-end justify-between gap-4 empty:hidden">
            {metres !== null && origin && located && (
              <p>
                <b className="tnum block text-[1.25rem] leading-tight font-extrabold">{metres < 30 && !areaName ? 'You are here' : walk ? `${walkMinutes(metres)} min walk` : drive ? `${formatDrive(drive)} drive` : formatDistance(metres, Boolean(areaName))}</b>
                <span className="text-[0.9375rem] text-muted">
                  {walk
                    ? metres >= 30 && `${formatDistance(metres)} ${compassWord(bearing(origin, place))} of you, in a straight line`
                    : drive
                    ? `${formatDistance(drive.metres)} by road${areaName ? ` from ${areaName}` : ''}, without traffic`
                    : metres >= 30 && `${compassWord(bearing(origin, place))} of ${areaName || 'you'}, in a straight line`}
                </span>
              </p>
            )}
            <span className="shrink-0"><Rating place={place} count /></span>
          </div>
          {located && (
            <div className="mt-4 flex gap-2.5">
              <LinkButton look="main" href={directionsUrl(place)} className="flex-1 text-[1.0625rem]">
                <Navigation className="size-5 fill-current" aria-hidden="true" /> Directions
              </LinkButton>
              <LinkButton href={wazeUrl(place)} className="px-6">Waze</LinkButton>
            </div>
          )}
        </div>
      </div>

      <div className="px-5">
        {!located && !fixing && (
          <div className="mt-4 space-y-3">
            <p className="text-muted">Saved without a location, so it does not show on the map.</p>
            <div className="flex gap-2.5">
              <Button look="main" className="flex-1" onClick={() => setFixing(true)}>Set the location</Button>
              <LinkButton href={mapsSearchUrl(place.name)} className="flex-1">Search Google Maps</LinkButton>
            </div>
          </div>
        )}

        {located && doubtful && !fixing && (
          <div className="mt-4 rounded-ui bg-panel px-4 py-3">
            <p>
              <b>{place.confidence === 'low' ? 'This pin may be wrong.' : 'Check this pin.'}</b>
              {place.matchedName && ` The map matched it to “${place.matchedName}”.`}
            </p>
            <button type="button" onClick={() => setFixing(true)} className="min-h-11 font-bold text-brand">Fix the location</button>
          </div>
        )}

        {fixing && (
          <div className="mt-5">
            <LocationFinder
              backend={backend}
              suggested={[place.name, where].filter(Boolean).join(', ')}
              here={here}
              near={origin}
              chosen={null}
              onChoose={relocate}
            />
          </div>
        )}

        {place.notes && <p className="mt-5 text-[1.0625rem] break-words whitespace-pre-wrap">{place.notes}</p>}

        {place.link && <TikTok place={place} />}
        {located && place.confidence !== 'low' && place.placeId && <GoogleCard placeId={place.placeId} />}

        <ul className="mt-5 divide-y divide-rule border-t border-rule">
          <Line
            icon={place.visited ? <CircleCheck className="size-5 text-brand" /> : <CircleDashed className="size-5" />}
            onClick={() =>
              onPatch(
                place.visited ? { visited: false, visited_at: '' } : { visited: true, visited_at: new Date().toLocaleDateString('en-CA') },
                place.visited ? 'Back on your wishlist' : 'Marked as been here',
                { visited: place.visited, visited_at: place.visitedAt },
              )
            }
          >
            {place.visited ? 'You’ve been here. Put it back on the wishlist' : 'I’ve been here'}
          </Line>
          {located && (
            <Line icon={<ExternalLink className="size-5" />} href={mapsUrl(place)}>Photos, hours and reviews on Google Maps</Line>
          )}
          <Line icon={<MapPin className="size-5" />} onClick={() => setFixing((f) => !f)}>
            {fixing ? 'Keep the location as it is' : place.address || where || 'Set the location'}
            {!fixing && (place.address || where) && <span className="block text-[0.9375rem] text-muted">Tap to fix the location</span>}
          </Line>
          {place.addedInApp && backend.canRemove && (
            <Line icon={<Trash2 className="size-5" />} warn onClick={() => (confirming ? onRemove() : setConfirming(true))}>
              {confirming ? 'Tap again to remove it from your list' : 'Remove from my list'}
            </Line>
          )}
        </ul>
      </div>
    </article>
  )
}

function Line({ icon, children, onClick, href, warn = false }: { icon: ReactNode; children: ReactNode; onClick?: () => void; href?: string; warn?: boolean }) {
  const look = `flex min-h-14 w-full items-center gap-3.5 py-3 text-left active:opacity-60 ${warn ? 'text-warn' : ''}`
  const inside = (
    <>
      <span className="shrink-0 text-muted" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1 leading-snug">{children}</span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
    </>
  )
  return (
    <li>
      {href ? <a href={href} target="_blank" rel="noopener noreferrer" className={look}>{inside}</a> : <button type="button" onClick={onClick} className={look}>{inside}</button>}
    </li>
  )
}

/** Plays the saved TikTok here. A short link has to be opened in TikTok, unless the list file came with its number. */
function TikTok({ place }: { place: Place }) {
  const [playing, setPlaying] = useState(false)
  const known = load<Record<string, string>>('videos', {})
  const video = place.link.match(/\/video\/(\d{8,})/)?.[1] ?? place.ids.map((i) => known[i]).find((v) => /^\d{8,}$/.test(v ?? ''))
  if (playing && video) {
    return (
      <iframe
        title={`TikTok of ${place.name}`}
        src={`https://www.tiktok.com/player/v1/${video}?autoplay=1&rel=0`}
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        className="mx-auto mt-5 aspect-[9/16] max-h-[70dvh] w-auto max-w-full rounded-[20px] bg-panel"
      />
    )
  }
  const look = 'mt-5 flex min-h-14 w-full items-center gap-3.5 rounded-ui bg-ink px-4 text-left font-bold text-bg active:opacity-85'
  const inside = (
    <>
      <Play className="size-5 fill-current" aria-hidden="true" /> {video ? 'Play the TikTok' : 'Watch it on TikTok'}
    </>
  )
  return video ? (
    <button type="button" className={look} onClick={() => setPlaying(true)}>{inside}</button>
  ) : (
    <a className={look} href={place.link} target="_blank" rel="noopener noreferrer">{inside}</a>
  )
}

/** Google's own card, drawn by Google. Only when a key has been added in settings. */
function GoogleCard({ placeId }: { placeId: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [trouble, setTrouble] = useState('')
  const on = googleKey() !== ''
  useEffect(() => {
    if (!on) return
    let gone = false
    const no = () => setTrouble('Google did not accept your key. Check it in settings.')
    refused.add(no)
    loadGoogle()
      .then(() => {
        if (gone || !box.current) return
        const card = document.createElement('gmp-place-details')
        const ask = document.createElement('gmp-place-details-place-request')
        ask.setAttribute('place', placeId)
        const media = document.createElement('gmp-place-media')
        media.setAttribute('lightbox-preferred', '')
        card.append(ask, media, ...['gmp-place-opening-hours', 'gmp-place-reviews', 'gmp-place-attribution'].map((t) => document.createElement(t)))
        card.addEventListener('gmp-error', no)
        card.style.width = '100%'
        box.current.replaceChildren(card)
      })
      .catch(() => setTrouble('Google’s photos need a signal.'))
    return () => {
      gone = true
      refused.delete(no)
    }
  }, [placeId, on])
  if (!on) return null
  return (
    <section className="mt-6" aria-label="From Google">
      <h3 className="mb-2 text-[1.125rem] font-bold">Photos and hours</h3>
      <div ref={box} />
      {trouble && <p className="text-muted">{trouble}</p>}
    </section>
  )
}
