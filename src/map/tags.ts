import type { Price } from '../components/PlaceCard'

/** What stands on a place's tag on the map. */
export interface Tag {
  says: string
  /** A second, smaller line. It is left out when the map is zoomed out. */
  far?: string
}
/** By the first id of a place. The ones given first win where there is no room for all. */
export type Tags = ReadonlyMap<string, Tag>

/** "9 min" over "5.2 km", as in the list. A drive nobody has worked out yet is its distance alone, as it is there. */
export const tagOf = ({ figure, unit, far }: Price): Tag => (!figure || figure === '0' ? { says: 'Here' } : { says: unit === 'drive' ? figure : `${figure} ${unit.split(' ')[0]}`, far })

/** Whether two sets say the same, in the same order. The map is only filled again when they do not. */
export function sameTags(a: Tags, b: Tags): boolean {
  if (a.size !== b.size) return false
  const others = b.entries()
  for (const [id, t] of a) {
    const [other, u] = others.next().value!
    if (id !== other || t.says !== u.says || t.far !== u.far) return false
  }
  return true
}

/** The least room a tag takes, in pixels, and how far its middle is from its place. */
const [WIDE, TALL, OFF] = [46, 24, 28]
const FIRST = 4
/** From this zoom on every tag is tried, and the map alone decides which of them fit. */
export const ALL_FROM = 14

export interface Stand {
  lat: number
  lng: number
  under: boolean
}
interface Spot {
  x: number
  y: number
  off: number
}
let last: { spots: Stand[]; from: number[] } = { spots: [], from: [] }
/** Answers from the road service change what tags say and not where they stand, so the last result is kept. */
export function firstZooms(spots: Stand[]): number[] {
  const same = spots.length === last.spots.length && spots.every((s, i) => { const o = last.spots[i]; return s.lat === o.lat && s.lng === o.lng && s.under === o.under })
  if (!same) last = { spots, from: workOut(spots) }
  return last.from
}

/**
 * From which zoom each tag is worth trying, for places in the order in which they win. Zoomed out, most tags of a long list
 * would only lose to a nearer one beside them, and the map would work that out again for every frame it moves.
 */
function workOut(spots: Stand[]): number[] {
  const at = spots.map((s): Spot => ({ x: (s.lng + 180) / 360, y: 0.5 - Math.log(Math.tan(Math.PI / 4 + (s.lat * Math.PI) / 360)) / (2 * Math.PI), off: s.under ? OFF : -OFF }))
  const from = spots.map(() => ALL_FROM)
  const kept: number[] = []
  for (let zoom = FIRST; zoom < ALL_FROM; zoom++) {
    // As large as the map gets before the next whole zoom: what runs into each other even then does so all the way.
    const size = 512 * 2 ** (zoom + 1)
    // The map in boxes as large as a tag, so each one is held against its neighbours only.
    const boxes = new Map<number, number[]>()
    const column = (p: Spot) => Math.floor((p.x * size) / WIDE)
    const row = (p: Spot) => Math.floor((p.y * size + p.off) / TALL)
    const box = (c: number, r: number) => c * 2 ** 24 + r
    const put = (i: number) => {
      const k = box(column(at[i]), row(at[i]))
      const there = boxes.get(k)
      if (there) there.push(i)
      else boxes.set(k, [i])
    }
    kept.forEach(put)
    at.forEach((p, i) => {
      if (from[i] < ALL_FROM) return
      const [c, r] = [column(p), row(p)]
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) for (const j of boxes.get(box(c + dc, r + dr)) ?? []) {
        const q = at[j]
        if (Math.abs(p.x - q.x) * size < WIDE && Math.abs((p.y - q.y) * size + p.off - q.off) < TALL) return
      }
      from[i] = zoom
      kept.push(i)
      put(i)
    })
  }
  return from
}
