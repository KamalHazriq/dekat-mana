export interface Point {
  lat: number
  lng: number
}

const EARTH_M = 6_371_000
const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** Straight-line distance in metres. */
export function distance(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Compass bearing from a to b: 0 is north, 90 is east. */
export function bearing(a: Point, b: Point): number {
  const dLng = rad(b.lng - a.lng)
  const y = Math.sin(dLng) * Math.cos(rad(b.lat))
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng)
  return (deg(Math.atan2(y, x)) + 360) % 360
}

const COMPASS = [
  'north', 'north-east', 'east', 'south-east',
  'south', 'south-west', 'west', 'north-west',
]

export function compassWord(b: number): string {
  return COMPASS[Math.round(b / 45) % 8]
}

/** The same for someone holding the phone: how far round from straight ahead it is, in degrees. */
export function facing(turn: number): string {
  const by = ((((turn % 360) + 540) % 360) - 180)
  if (Math.abs(by) <= 20) return 'straight ahead'
  if (Math.abs(by) >= 150) return 'behind you'
  return by > 0 ? 'to your right' : 'to your left'
}

/**
 * "Here", "350 m", "2.4 km", "24 km": no more precision than GPS can back up.
 * An area picked by hand is only a rough middle, so close distances from it just say "Nearby".
 */
export function formatDistance(m: number, rough = false): string {
  if (rough && m < 500) return 'Nearby'
  if (m < 30) return 'Here'
  if (m < 995) return `${Math.round(m / 10) * 10} m`
  if (m < 9_950) return `${(m / 1000).toFixed(1)} km`
  return `${Math.round(m / 1000)} km`
}

/** Under about a kilometre people walk, so the walk is what is shown. */
export const walks = (metres: number, rough: boolean) => metres < 900 && !rough
export const walkMinutes = (metres: number) => Math.max(1, Math.round((metres * 1.3) / 78))

/** How the list is divided: by how much of a trip each place is. */
export const BANDS = [
  { max: 900, label: 'On foot' },
  { max: 5_000, label: 'Within 5 km' },
  { max: 15_000, label: 'Within 15 km' },
  { max: 50_000, label: 'Within 50 km' },
  { max: Infinity, label: 'A long way' },
] as const

export function bandOf(m: number): number {
  return BANDS.findIndex((b) => m < b.max)
}

/** A coordinate pair that could be a real place. (0, 0) is what a blank cell turns into. */
export function isPoint(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' && typeof lng === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0)
  )
}
