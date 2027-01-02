import { load, save } from '../lib/device'
import { distance, type Point } from '../lib/geo'
import { inTraffic, paceOf } from '../lib/traffic'

/**
 * Driving times from the free OpenStreetMap routing service run by FOSSGIS.
 * It knows roads and turns but no traffic, so its times are for a clear road.
 * They are kept as they come, and what is usual for the hour is added when they are read.
 */
const BASE = 'https://routing.openstreetmap.de/routed-car'

export interface Drive {
  /** In the traffic that is usual at this hour. */
  seconds: number
  /** The same drive on an empty road. */
  clear: number
  metres: number
}
export interface Route {
  line: [number, number][]
}

// About 100 m. Enough for a driving time, without sending the exact spot.
const at = (p: Point) => `${p.lng.toFixed(3)},${p.lat.toFixed(3)}`
const exact = (p: Point) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`

// A route is drawn from the dot, so it starts within about 10 m of it.
const close = (p: Point) => `${p.lng.toFixed(4)},${p.lat.toFixed(4)}`

const routes = new Map<string, Route>()
const key = (from: Point, to: Point) => `${at(from)}>${exact(to)}`

/** The last time worked out for each place, with the spot it was worked out from. Kept, so the list opens with minutes on it. */
type Known = [lat: number, lng: number, seconds: number, metres: number]
const drives = new Map<string, Known>(Object.entries(load<Record<string, Known>>('drives', {})))
const KEEP = 1000

/** Moving a little changes the drive by a minute at most, so the old time stands until a new one comes. */
const SHOW_WITHIN = 1_500
const ASK_BEYOND = 300

const fromSpot = ([lat, lng]: Known, p: Point) => distance({ lat, lng }, p)

export function knownDrive(from: Point, to: Point, within = SHOW_WITHIN): Drive | undefined {
  const k = drives.get(exact(to))
  return k && fromSpot(k, from) < within ? { seconds: inTraffic(k[2], undefined, paceOf(from, to)), clear: k[2], metres: k[3] } : undefined
}

function remember(from: Point, to: Point, d: { seconds: number; metres: number }) {
  const k = exact(to)
  drives.delete(k)
  drives.set(k, [Number(from.lat.toFixed(3)), Number(from.lng.toFixed(3)), Math.round(d.seconds), Math.round(d.metres)])
}

/** Minutes to drive when nobody has worked them out yet: slow in town, as if there were traffic, and faster further out. */
export const guessMinutes = (metres: number) => 2 + Math.min(metres, 15_000) / 420 + Math.max(0, metres - 15_000) / 900

/** Places the service found no road to, and where that was asked from. They are not asked about again until the app is opened anew. */
const roadless = new Map<string, Point>()
export const hasNoRoad = (from: Point, to: Point) => {
  const was = roadless.get(exact(to))
  return was !== undefined && distance(was, from) < SHOW_WITHIN
}

/** Whether a new question would tell more than is known. */
export const wantsDrive = (from: Point, to: Point) => !hasNoRoad(from, to) && !knownDrive(from, to, ASK_BEYOND)

/** Asked for and not answered yet. The service can take ten seconds, and asking again would not hurry it. */
const waiting = new Set<string>()

/** One request covers the whole screenful. */
export async function fetchDrives(from: Point, to: Point[]): Promise<void> {
  const ask = to.filter((p) => !waiting.has(key(from, p)) && wantsDrive(from, p)).slice(0, 40)
  if (!ask.length) return
  const keys = ask.map((p) => key(from, p))
  keys.forEach((k) => waiting.add(k))
  try {
    const res = await fetch(
      `${BASE}/table/v1/driving/${[at(from), ...ask.map(exact)].join(';')}?sources=0&annotations=duration,distance`,
      { signal: AbortSignal.timeout(12_000) },
    )
    if (!res.ok) throw new Error(`routing ${res.status}`)
    const body = (await res.json()) as { durations?: (number | null)[][]; distances?: (number | null)[][] }
    const [times, roads] = [body.durations?.[0], body.distances?.[0]]
    if (!times || !roads) throw new Error('routing gave no table')
    ask.forEach((p, i) => {
      const [seconds, metres] = [times[i + 1], roads[i + 1]]
      if (typeof seconds === 'number' && typeof metres === 'number' && plausible(from, p, metres)) remember(from, p, { seconds, metres })
      // Only when the service spoke about this very place.
      else if (seconds !== undefined && metres !== undefined) roadless.set(exact(p), from)
    })
    save('drives', Object.fromEntries([...drives].slice(-KEEP)))
  } finally {
    keys.forEach((k) => waiting.delete(k))
  }
}

/** Minutes from every place to every other on a clear road, for working out an order. A road that is not known is guessed from the distance, and `guessed` says which. `cut` says where the service found that no road goes. */
export async function fetchTable(points: Point[]): Promise<{ minutes: number[][]; guessed: boolean[][]; cut: boolean[][] }> {
  const guess = points.map((a) => points.map((b) => (a === b ? 0 : guessMinutes(distance(a, b)) / 1.5)))
  const none = { minutes: guess, guessed: guess.map((row) => row.map(() => true)), cut: guess.map((row) => row.map(() => false)) }
  try {
    const res = await fetch(`${BASE}/table/v1/driving/${points.map((p, i) => (i ? exact(p) : at(p))).join(';')}?annotations=duration`, { signal: AbortSignal.timeout(5_000) })
    if (!res.ok) return none
    const { durations } = (await res.json()) as { durations?: (number | null)[][] }
    const known = (i: number, j: number) => {
      const s = durations?.[i]?.[j]
      return i !== j && typeof s === 'number' ? s / 60 : undefined
    }
    return { minutes: guess.map((row, i) => row.map((g, j) => known(i, j) ?? g)), guessed: guess.map((row, i) => row.map((_, j) => known(i, j) === undefined)), cut: guess.map((row, i) => row.map((_, j) => i !== j && durations?.[i]?.[j] === null)) }
  } catch {
    return none
  }
}

export async function fetchRoute(from: Point, to: Point): Promise<Route | null> {
  const k = key(from, to)
  const known = routes.get(k)
  if (known) return known
  const res = await fetch(`${BASE}/route/v1/driving/${close(from)};${exact(to)}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(12_000) })
  if (!res.ok) throw new Error(`routing ${res.status}`)
  const r = ((await res.json()) as { routes?: { duration: number; distance: number; geometry: { coordinates: [number, number][] } }[] }).routes?.[0]
  if (!r || !plausible(from, to, r.distance)) return null
  const route = { line: r.geometry.coordinates }
  routes.set(k, route)
  remember(from, to, { seconds: r.duration, metres: r.distance })
  return route
}

/** Off the road network the service snaps to somewhere far away. A road shorter than a straight line is a sign of that. */
function plausible(from: Point, to: Point, metres: number) {
  return metres > distance(from, to) * 0.6 - 300
}

export function formatDrive(d: Pick<Drive, 'seconds'>): string {
  const min = Math.max(1, Math.round(d.seconds / 60))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
}
