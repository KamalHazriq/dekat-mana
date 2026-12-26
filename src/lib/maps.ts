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

export function wazeUrl(p: Point): string {
  return `https://waze.com/ul?ll=${p.lat}%2C${p.lng}&navigate=yes`
}

/** Searches by name, for ideas saved with no location. */
export function mapsSearchUrl(text: string): string {
  return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: text })}`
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
