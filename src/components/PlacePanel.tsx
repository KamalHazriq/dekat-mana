import { BookOpen, CalendarDays, Camera, Check, Clock, ExternalLink, Images, MapPin, Navigation, Pencil, Play, Send, Trash2, X } from 'lucide-react'
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Backend, Candidate, Patch } from '../data/backend'
import { googleKey, loadGoogle, refused } from '../data/google'
import { dropPicture, lookForShop, ownPhoto, useMenu } from '../data/pictures'
import { formatDrive, type Drive } from '../data/routes'
import { Hours, useSign } from '../hooks/useHours'
import { bearing, compassWord, distance, walks, type Point } from '../lib/geo'
import { load } from '../lib/device'
import { sayTime, sayWeek } from '../lib/hours'
import { findLink, SITE } from '../lib/links'
import { directionsUrl, imagesUrl, mapsSearchUrl, mapsUrl, tiktokUrl, wazeUrl } from '../lib/maps'
import { isFoodPlace } from '../lib/foods'
import { astray, describe, hasLocation, type Place } from '../lib/places'
import { tell } from '../lib/tell'
import { startTrip } from '../lib/trips'
import { dayKey, sayDay, sayEarlier, there } from '../lib/visits'
import { HoursSheet } from './HoursSheet'
import { LocationFinder } from './LocationFinder'
import { Mark } from './Mark'
import { Credit, useLook } from './Picture'
import { Beside, minutesAway, priceOf, Rating, Words } from './PlaceCard'
import { OwnStars } from './BeenRow'
import { EditSheet } from './PlaceForm'
import { Button, heading, LinkButton, RoundButton } from './ui'

export function PlacePanel({
  place, backend, origin, areaName, here, drive, onPatch, onRemove, onVisit, onAgain, onPlan, onClose, onSay,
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
  /** Opens the form for how it was. */
  onVisit: () => void
  /** One more visit, which keeps the one before. */
  onAgain: () => void
  onPlan: () => void
  onClose: () => void
  onSay: (text: string) => void
}) {
  const pic = useLook(place, true)
  const [fixing, setFixing] = useState(false)
  const [editing, setEditing] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const located = hasLocation(place)
  const doubtful = place.confidence === 'low' || place.confidence === 'medium'
  const where = [place.area, place.city].filter((x, i, a) => x && a.indexOf(x) === i).join(', ')
  const metres = located && origin ? distance(origin, place) : null
  const id = place.ids[0]
  const rough = Boolean(areaName)
  const price = metres === null ? null : priceOf({ metres, rough, drive })
  const [timing, setTiming] = useState(false)
  const hours = useContext(Hours).of(place)
  const door = useSign(place, metres === null ? 0 : minutesAway({ metres, rough, drive }))

  function relocate(c: Candidate | null) {
    if (!c) return
    const same = c.placeId !== '' && c.placeId === place.placeId
    onPatch(
      {
        lat: c.lat, lng: c.lng, address: c.address, google_name: c.name, place_id: c.placeId, geo_confidence: 'high',
        // The rating and type belonged to the old, wrong match.
        ...(same ? {} : { google_rating: '' as const, google_reviews: '' as const }),
        ...(c.area ? { area: c.area } : {}),
        ...(c.city ? { city: c.city } : {}),
      },
      'Location saved',
      located ? { lat: place.lat!, lng: place.lng!, address: place.address, google_name: place.matchedName, place_id: place.placeId, geo_confidence: place.confidence, area: place.area, city: place.city, google_rating: place.googleRating ?? '', google_reviews: place.googleReviews ?? '' } : null,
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

  const photo = pic?.fit === 'photo'
  const closeButton = (
    <RoundButton label="Back to the list" onClick={onClose} className={photo ? 'floats' : 'bg-panel active:bg-press'}>
      <X className="size-5" />
    </RoundButton>
  )

  return (
    <article className="pb-safe [overflow-wrap:anywhere]">
      <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Your photo" onChange={(e) => void addPhoto(e.target.files?.[0])} />
      <div data-first>
        {photo ? (
          <div className="relative p-1.5 pb-0">
            <img src={pic.src} alt="" referrerPolicy="no-referrer" className="h-[min(13rem,27dvh)] w-full rounded-card bg-panel object-cover" />
            <div className="absolute top-4 right-4 z-[1]">{closeButton}</div>
            <div className="pointer-events-none absolute inset-x-4 bottom-2.5 flex items-end justify-between gap-2 *:pointer-events-auto">
              {pic.own ? (
                <RoundButton label="Remove your photo" onClick={() => void dropPicture(id)} className="floats"><Trash2 className="size-5" /></RoundButton>
              ) : (
                <RoundButton label="Use your own photo" onClick={() => file.current?.click()} className="floats"><Camera className="size-5" /></RoundButton>
              )}
              {pic.credit && !pic.own && !pic.example && (pic.page ? (
                <a href={pic.page} target="_blank" rel="noopener noreferrer" className="-m-2 p-2 text-[0.8125rem] leading-none"><span className="block rounded-[8px] bg-bg/90 px-2 py-1.5">{pic.credit}</span></a>
              ) : (
                <span className="rounded-[8px] bg-bg/90 px-2 py-1.5 text-[0.8125rem] leading-none">{pic.credit}</span>
              ))}
            </div>
          </div>
        ) : null}

        <div className={`@container px-5 ${pic.example ? 'pt-1.5' : 'pt-5'}`}>
          {pic.example && <p className="mb-2.5 text-[0.9375rem] leading-snug text-muted"><b className="text-ink">Example: {pic.example}.</b> Not from this place.</p>}
          {/* With large letters the name goes under the buttons, or it breaks after every second letter. */}
          <div className="flex items-start gap-3.5 @max-[15rem]:flex-wrap @max-[15rem]:justify-end">
            {pic && !photo && <img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-thumb border border-rule bg-white object-cover" />}
            <div className="min-w-0 flex-1 @max-[15rem]:order-last @max-[15rem]:basis-full">
              <h2 tabIndex={-1} className={`outline-none font-extrabold text-balance @max-[15rem]:text-[1.4375rem] ${place.name.length > 36 ? 'text-[1.4375rem] leading-[1.12]' : 'text-[1.875rem] leading-[1.05]'}`}>{place.name}</h2>
              <p className="mt-1.5 flex items-baseline gap-2 text-muted">
                <Mark place={place} className="self-center" />
                <span><Words of={describe(place)} /></span>
              </p>
              {door && <p className={`mt-1 leading-snug font-bold ${door.state === 'closed' ? 'text-warn' : ''}`}>{door.text}</p>}
            </div>
            {!photo && closeButton}
          </div>

          <div className="mt-4 flex items-end justify-between gap-3 empty:hidden @max-[12rem]:flex-wrap">
            {price && metres !== null && origin && located && (
              <p className="min-w-0 flex-1 @max-[12rem]:basis-full">
                <span className="tnum flex items-end gap-1.5 @max-[12rem]:flex-wrap @max-[12rem]:gap-y-3">
                  {price.figure && metres >= 30 && <b className="figure text-[4.5rem] leading-[0.76]">{price.figure}</b>}
                  <Beside price={price} />
                </span>
                <span className="mt-2 block text-[0.9375rem] text-muted empty:hidden">
                  {walks(metres, rough)
                    ? metres >= 30 && `${compassWord(bearing(origin, place)).replace(/^./, (x) => x.toUpperCase())} of you`
                    : drive
                      ? `${areaName ? `From ${areaName}, in` : 'In'} the usual traffic for ${sayTime(there().getHours() * 60)}${drive.seconds - drive.clear > 270 ? `. ${formatDrive({ seconds: drive.clear })} on an empty road` : ''}`
                      : metres >= 30 && `${compassWord(bearing(origin, place)).replace(/^./, (x) => x.toUpperCase())} of ${areaName || 'you'}, in a straight line`}
                </span>
              </p>
            )}
            <span className="ml-auto max-w-[48%] text-right leading-snug @max-[12rem]:ml-0 @max-[12rem]:max-w-none @max-[12rem]:text-left">
              {place.price && <span className="block font-bold">{place.price}</span>}
              <Rating place={place} count />
              {place.googleRating !== null && !astray(place) && <span className="block text-[0.9375rem] text-muted">on Google</span>}
            </span>
          </div>

          {located && (
            <div className="mt-4 flex flex-wrap gap-2.5 @max-[12rem]:[&>a]:px-2 @max-[8rem]:[&>a>svg]:hidden">
              <LinkButton look="main" href={directionsUrl(place)} onClick={() => !place.visited && startTrip(place.ids[0])} className="flex-1 basis-40 text-[1.1875rem]">
                <Navigation className="size-5 fill-current" aria-hidden="true" /> Directions
              </LinkButton>
              <LinkButton href={wazeUrl(place)} onClick={() => !place.visited && startTrip(place.ids[0])} className="px-6 text-[1.1875rem]">Waze</LinkButton>
            </div>
          )}
        </div>
      </div>

      <div className="px-5">
        {!located && !fixing && (
          <div className="mt-4">
            <p className="text-muted">{place.anywhere ? 'You can do this in many places, so it is not on the map.' : 'Saved without a location, so it is not on the map.'}</p>
            <div className="mt-3 flex flex-wrap gap-2.5 [&>*]:basis-28">
              <Button look="main" className="flex-1" onClick={() => setFixing(true)}>Set the location</Button>
              <LinkButton href={mapsSearchUrl([place.name, where].filter(Boolean).join(' '))} className="flex-1">Search Google Maps</LinkButton>
            </div>
          </div>
        )}

        <SeeIt place={place} />
        {!/tiktok\.com/.test(place.link) && <p className="mt-2.5 text-[0.9375rem] text-muted">Found a good TikTok? Share it to Dekat, and it plays here.</p>}

        {located && doubtful && !fixing && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-ui bg-panel py-2 pr-1 pl-4">
            <p className="leading-snug">
              <b>{place.confidence === 'low' ? 'This pin may be wrong.' : 'Check this pin.'}</b>
              {place.matchedName && ` The map matched it to “${place.matchedName}”.`}
            </p>
            <Button look="quiet" className="shrink-0" onClick={() => setFixing(true)}>Fix it</Button>
          </div>
        )}

        {fixing && (
          <div className="mt-5">
            <LocationFinder backend={backend} suggested={[place.name, where].filter(Boolean).join(', ')} here={here} near={origin} chosen={null} onChoose={relocate} />
            <Button look="quiet" className="-ml-4" onClick={() => setFixing(false)}>Leave it as it is</Button>
          </div>
        )}

        {place.visited ? (
          <>
          <button type="button" onClick={onVisit} className="mt-4 flex w-full items-center gap-4 rounded-ui bg-panel px-4 py-3 text-left hover:bg-press active:bg-press">
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <b>{place.visitedAt ? `You went ${sayDay(place.visitedAt)}` : 'You have been here'}</b>
                {place.stars > 0 && <OwnStars n={place.stars} className="size-5" />}
              </span>
              {place.earlier.length > 0 && <span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted">{sayEarlier(place.earlier)}</span>}
              {place.review && <span className="mt-1 block text-[1.0625rem] leading-snug whitespace-pre-wrap">{place.review}</span>}
              {!place.stars && <span className="mt-0.5 block font-bold underline decoration-current/35 decoration-2 underline-offset-4">How was it?</span>}
            </span>
            <span className="sr-only">Change it</span>
            <Pencil className="size-4.5 shrink-0 text-muted" aria-hidden="true" />
          </button>
          <div className="mt-2.5 flex flex-wrap gap-2.5 empty:hidden [&>button]:flex-1 [&>button]:basis-36 [&>button]:px-2">
            {/* Right after a visit is when there is a photo to add. */}
            {(!photo || pic.example) && <Button onClick={() => file.current?.click()}><Camera className="size-5" aria-hidden="true" /> Add my photo</Button>}
            {place.visitedAt !== dayKey() && <Button onClick={onAgain}><Check className="size-5" strokeWidth={3} aria-hidden="true" /> I went again</Button>}
          </div>
          </>
        ) : (
          <div className="mt-4 flex flex-wrap gap-2.5 [&>button]:flex-1 [&>button]:basis-28 [&>button]:px-2">
            <Button onClick={onVisit}><Check className="size-5" strokeWidth={3} aria-hidden="true" /> I’ve been</Button>
            <Button onClick={onPlan} className={place.planAt ? '!bg-ink !text-bg' : ''}>
              <CalendarDays className="size-5 shrink-0" aria-hidden="true" /> {place.planAt ? sayDay(place.planAt, there()).replace(/^on /, '').replace(/^./, (c) => c.toUpperCase()) : 'Plan a day'}
            </Button>
          </div>
        )}

        {place.others.length > 0 && (
          <ul className="mt-4 space-y-3" aria-label="What the others thought">
            {place.others.map((o) => (
              <li key={o.name} className="leading-snug">
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span><b>{o.name}</b> {o.visitedAt ? `went ${sayDay(o.visitedAt)}` : 'has been'}</span>
                  {o.stars > 0 && <OwnStars n={o.stars} className="size-5" />}
                </span>
                {o.review && <span className="mt-0.5 block text-[1.0625rem] whitespace-pre-wrap">{o.review}</span>}
              </li>
            ))}
          </ul>
        )}

        {place.notes && <p className="mt-5 text-[1.125rem] leading-normal break-words whitespace-pre-wrap">{place.notes}</p>}

        {/tiktok\.com/.test(place.link) && <TikTok place={place} />}
        {located && place.confidence !== 'low' && place.placeId && <GoogleCard placeId={place.placeId} />}

        <ul className="mt-5 divide-y divide-rule border-t border-rule">
          {place.link && !/tiktok\.com/.test(place.link) && (
            <Line icon={<ExternalLink className="size-5" />} href={place.link}>{linkWords(place.link)}</Line>
          )}
          {(located || hours) && (
            <Line icon={<Clock className="size-5" />} onClick={() => setTiming(true)}>
              {hours ? sayWeek(hours) || hours : 'Add opening hours'}
              {hours && <span className="block text-[0.9375rem] text-muted">{place.hours ? 'Change the hours' : 'From OpenStreetMap. Tap if they are wrong'}</span>}
            </Line>
          )}
          {located && <Line icon={<ExternalLink className="size-5" />} href={mapsUrl(place)}>Photos, hours and reviews on Google Maps</Line>}
          {located && !fixing && (
            <Line icon={<MapPin className="size-5" />} onClick={() => setFixing(true)}>
              {place.address || where || 'Pinned on the map'}
              <span className="block text-[0.9375rem] text-muted">Move the pin</span>
            </Line>
          )}
          <Line icon={<Send className="size-5" />} onClick={() => void tell(place.name, located ? mapsUrl(place) : mapsSearchUrl([place.name, where].filter(Boolean).join(' '))).then((r) => r !== 'shared' && onSay(r === 'copied' ? 'Copied, ready to paste' : 'That could not be shared'))}>Send to a friend</Line>
          {!photo && !place.visited && <Line icon={<Camera className="size-5" />} onClick={() => file.current?.click()}>Add a photo of your own</Line>}
          <Line icon={<Pencil className="size-5" />} onClick={() => setEditing(true)}>Edit or remove</Line>
        </ul>
        <Credit pic={pic} />
      </div>
      {timing && <HoursSheet place={place} backend={backend} onSave={(change, undo) => onPatch(change, 'Hours saved', undo)} onClose={() => setTiming(false)} />}
      {editing && (
        <EditSheet
          place={place}
          onSave={(change, undo) => onPatch(change, 'Changes saved', undo)}
          onRemove={onRemove}
          onClose={() => setEditing(false)}
        />
      )}
    </article>
  )
}

/** What it looks like before going: what people filmed there, its menu and its food. Each opens a search for this one place. */
export function SeeIt({ place }: { place: Place }) {
  const what = [place.name, place.area || place.city].filter(Boolean).join(' ')
  const eats = isFoodPlace(place)
  const menu = useMenu(place)
  // A place with a picture of its own still needs its menu.
  useEffect(() => lookForShop(place), [place])
  const look = 'flex-1 basis-24 gap-1.5 !px-2'
  return (
    <div role="group" aria-label="See it first" className="mt-2.5 flex flex-wrap gap-2.5">
      <LinkButton href={tiktokUrl(what)} className={look}><Play className="size-4.5 shrink-0 fill-current" aria-hidden="true" /> TikToks</LinkButton>
      {eats && <LinkButton href={menu || imagesUrl(`${what} menu`)} className={look}><BookOpen className="size-5 shrink-0" aria-hidden="true" /> Menu</LinkButton>}
      <LinkButton href={imagesUrl(eats ? `${what} food` : what)} className={look}><Images className="size-5 shrink-0" aria-hidden="true" /> Photos</LinkButton>
    </div>
  )
}

/** What a kept link is called. */
function linkWords(link: string): string {
  const site = findLink(link)?.site
  return site === 'youtube' ? `Watch it on ${SITE.youtube}` : site === 'instagram' ? `See it on ${SITE.instagram}` : hostOf(link)
}

/** Where something was read: the site by its own name when Dekat knows it, else its address. */
export function siteOf(link: string): string {
  const site = findLink(link)?.site
  return site ? SITE[site] : hostOf(link)
}

export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'Open the link'
  }
}

export function Line({ icon, children, onClick, href }: { icon: ReactNode; children: ReactNode; onClick?: () => void; href?: string }) {
  const look = 'flex min-h-14 w-full items-center gap-3.5 py-3 text-left hover:opacity-80 active:opacity-60'
  const inside = (
    <>
      <span className="shrink-0 text-muted" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1 leading-snug">{children}</span>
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
        className="mx-auto mt-5 aspect-[9/16] max-h-[60dvh] w-auto max-w-full rounded-ui bg-panel"
      />
    )
  }
  const look = 'mt-4 flex min-h-13 w-full items-center gap-3 rounded-ui bg-panel px-4 text-left font-bold hover:bg-press active:bg-press'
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
export function GoogleCard({ placeId }: { placeId: string }) {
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
      <h3 className={`mb-2 ${heading}`}>Photos and hours</h3>
      <div ref={box} />
      {trouble && <p className="text-muted">{trouble}</p>}
    </section>
  )
}
