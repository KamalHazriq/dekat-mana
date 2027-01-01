import { isPoint, type Point } from './geo'
import type { Place } from './places'

/** Opens the exact place when Google's id for it is known, else the pin. */
export function mapsUrl(p: Place & Point): string {
  const trusted = p.placeId && p.confidence !== 'low'
  const q = new URLSearchParams({
    api: '1',
    query: trusted ? p.matchedName || p.name : `${p.lat},${p.lng}`,
  })
  if (trusted) q.set('query_place_id', p.placeId)
  return `https://www.google.com/maps/search/?${q}`
}

/** Starts directions, from wherever the phone is. */
export function directionsUrl(p: Place & Point): string {
  const q = new URLSearchParams({ api: '1', destination: `${p.lat},${p.lng}` })
  if (p.placeId && p.confidence !== 'low') {
    q.set('destination', p.matchedName || p.name)
    q.set('destination_place_id', p.placeId)
  }
  return `https://www.google.com/maps/dir/?${q}`
}

/** Google Maps with several stops on the way. A phone's browser takes three between here and the last one. */
export function tripUrl(stops: (Place & Point)[]): string {
  const at = (p: Point) => `${p.lat},${p.lng}`
  const q = new URLSearchParams({ api: '1', travelmode: 'driving', destination: at(stops[stops.length - 1]) })
  if (stops.length > 1) q.set('waypoints', stops.slice(0, -1).map(at).join('|'))
  return `https://www.google.com/maps/dir/?${q}`
}

export function wazeUrl(p: Point): string {
  return `https://waze.com/ul?ll=${p.lat}%2C${p.lng}&navigate=yes`
}

/** Searches by name, for ideas saved with no location. */
export function mapsSearchUrl(text: string): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: text })}`
}

/** Pictures of a menu, a dish or a place, which other people took. Dekat cannot show them itself without paying Google. */
export const imagesUrl = (text: string) => `https://www.google.com/search?${new URLSearchParams({ q: text, udm: '2' })}`
/** What people filmed there. TikTok opens in its own app when the phone has it. */
export const tiktokUrl = (text: string) => `https://www.tiktok.com/search?${new URLSearchParams({ q: text })}`

/** Google in every country, as a whole address: google.com, google.com.my, google.co.uk, google.de. */
const GOOGLE = '(?:maps\\.app\\.goo\\.gl|goo\\.gl(?=/maps/)|(?:www\\.)?google\\.(?:com(?:\\.[a-z]{2})?|co\\.[a-z]{2}|[a-z]{2})(?=/maps[/?])|maps\\.google\\.(?:com(?:\\.[a-z]{2})?|co\\.[a-z]{2}|[a-z]{2}))'
const MAPS = new RegExp(`https://${GOOGLE}(?=[/?])[^\\s"'<>]*`, 'i')
export function findMapsLink(text: string): string {
  return text.match(MAPS)?.[0] ?? ''
}

/** The place's name in a full Google Maps link. Links shared from iPhones often have a name and no coordinates. */
export function nameFromMapsUrl(url: string): string {
  try {
    const u = new URL(url)
    const raw = u.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/)?.[1]
    const text = raw ? decodeURIComponent(raw.replace(/\+/g, ' ')) : (u.searchParams.get('q') ?? u.searchParams.get('query') ?? '')
    return pointFromText(text) ? '' : text.replace(/\s+/g, ' ').trim()
  } catch {
    return ''
  }
}

/**
 * Coordinates from a pasted Google Maps link or a plain "3.15, 101.71".
 * The !3d!4d pair is the place itself; the @ pair is only the middle of the
 * screen, so it is used last.
 */
export function pointFromText(text: string): Point | null {
  let t = text
  try {
    t = decodeURIComponent(text)
  } catch {
    /* a stray % is fine: use the text as it is */
  }
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination|daddr)=(-?\d+(?:\.\d+)?)\s*,\s*\+?(-?\d+(?:\.\d+)?)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
  ]
  for (const re of patterns) {
    const m = t.match(re)
    if (m) {
      const p = { lat: Number(m[1]), lng: Number(m[2]) }
      if (isPoint(p.lat, p.lng)) return p
    }
  }
  return null
}
