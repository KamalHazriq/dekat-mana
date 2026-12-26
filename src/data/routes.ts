import { distance, type Point } from '../lib/geo'

/**
 * Driving times from the free OpenStreetMap routing service run by FOSSGIS.
 * It knows roads and turns but not live traffic, so times are for a clear road.
 */
const BASE = 'https://routing.openstreetmap.de/routed-car'

export interface Drive {
  seconds: number
  metres: number
}
export interface Route extends Drive {
  line: [number, number][]
}

// About 100 m. Enough for a driving time, without sending the exact spot.
const at = (p: Point) => `${p.lng.toFixed(3)},${p.lat.toFixed(3)}`
const exact = (p: Point) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`

// A route is drawn from the dot, so it starts within about 10 m of it.
const close = (p: Point) => `${p.lng.toFixed(4)},${p.lat.toFixed(4)}`

const drives = new Map<string, Drive>()
const routes = new Map<string, Route>()
const key = (from: Point, to: Point) => `${at(from)}>${exact(to)}`

export const knownDrive = (from: Point, to: Point) => drives.get(key(from, to))

/** One request covers the whole screenful. */
export async function fetchDrives(from: Point, to: Point[]): Promise<void> {
  const ask = to.filter((p) => !drives.has(key(from, p))).slice(0, 40)
  if (!ask.length) return
  const res = await fetch(
    `${BASE}/table/v1/driving/${[at(from), ...ask.map(exact)].join(';')}?sources=0&annotations=duration,distance`,
    { signal: AbortSignal.timeout(12_000) },
  )
  if (!res.ok) throw new Error(`routing ${res.status}`)
  const body = (await res.json()) as { durations?: (number | null)[][]; distances?: (number | null)[][] }
  ask.forEach((p, i) => {
    const seconds = body.durations?.[0]?.[i + 1]
    const metres = body.distances?.[0]?.[i + 1]
    if (typeof seconds === 'number' && typeof metres === 'number' && plausible(from, p, metres)) drives.set(key(from, p), { seconds, metres })
  })
}

export async function fetchRoute(from: Point, to: Point): Promise<Route | null> {
  const k = key(from, to)
  const known = routes.get(k)
  if (known) return known
  const res = await fetch(`${BASE}/route/v1/driving/${close(from)};${exact(to)}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(12_000) })
  if (!res.ok) throw new Error(`routing ${res.status}`)
  const r = ((await res.json()) as { routes?: { duration: number; distance: number; geometry: { coordinates: [number, number][] } }[] }).routes?.[0]
  if (!r || !plausible(from, to, r.distance)) return null
  const route = { seconds: r.duration, metres: r.distance, line: r.geometry.coordinates }
  routes.set(k, route)
  drives.set(k, route)
  return route
}

/** Off the road network the service snaps to somewhere far away. A road shorter than a straight line is a sign of that. */
function plausible(from: Point, to: Point, metres: number) {
  return metres > distance(from, to) * 0.6 - 300
}

export function formatDrive(d: Drive): string {
  const min = Math.max(1, Math.round(d.seconds / 60))
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
}
