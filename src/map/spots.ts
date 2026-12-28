import { distance, type Point } from '../lib/geo'
import { hasLocation, type Place } from '../lib/places'

/** Closer than this, two pins are one to the eye and to a finger, however near the map comes. Shops in one building often share theirs. */
const SAME = 4
/** About 11 m, so whoever is that close stands in the same square or in the next one. */
const square = (p: Point, up = 0, right = 0) => (Math.floor(p.lat * 1e4) + up) * 1e8 + Math.floor(p.lng * 1e4) + right

const kept = new WeakMap<Place[], Map<string, Place[]>>()
/** Who shares a spot with whom, by the first id of a place. Those that stand alone are left out. */
export function sharing(places: Place[]): Map<string, Place[]> {
  const done = kept.get(places)
  if (done) return done
  const squares = new Map<number, (Place & Point)[]>()
  const pinned = places.filter(hasLocation)
  for (const p of pinned) {
    const k = square(p)
    const there = squares.get(k)
    if (there) there.push(p)
    else squares.set(k, [p])
  }
  const out = new Map<string, Place[]>()
  for (const p of pinned) {
    const near: Place[] = []
    for (const up of [-1, 0, 1]) for (const right of [-1, 0, 1]) for (const q of squares.get(square(p, up, right)) ?? []) if (distance(p, q) <= SAME) near.push(q)
    if (near.length > 1) out.set(p.ids[0], near)
  }
  kept.set(places, out)
  return out
}
