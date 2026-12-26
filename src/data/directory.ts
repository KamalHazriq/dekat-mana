import { distance, type Point } from '../lib/geo'
import { fold, hasLocation, type Place } from '../lib/places'
import type { Candidate } from './backend'
import { searchOpenStreetMap } from './osm'

/**
 * A copy of the open Overture directory for the Klang Valley, kept with the
 * app. Searching it needs no key and sends nothing anywhere, so it can answer
 * on every letter typed. It is fetched the first time it is needed.
 */
interface Directory {
  names: string[]
  plain: string[]
  rows: string[][]
  towns: string[]
}

let loading: Promise<Directory> | null = null
const n36 = (s: string) => parseInt(s, 36)
/** Base 36 numbers longer than 10 digits do not fit in a plain number. */
const big36 = (s: string) => [...s].reduce((t, c) => t * 36n + BigInt(parseInt(c, 36)), 0n).toString()

export function loadDirectory(): Promise<Directory> {
  loading ??= fetch('./places/klang-valley.txt')
    .then((r) => {
      if (!r.ok) throw new Error(`directory ${r.status}`)
      return r.text()
    })
    .then(readDirectory)
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

export function readDirectory(text: string): Directory {
  const [first, ...lines] = text.split('\n')
  const rows = lines.map((l) => l.split('\t'))
  const names = rows.map((r) => r[0])
  return { towns: first.split('\x1f'), rows, names, plain: names.map((n) => ` ${fold(n).replace(/[^\p{L}\p{N}]+/gu, ' ')}`) }
}

const KIND = { f: 'food', c: 'cafe', a: 'activity' } as const
const at = (r: string[]): Point => ({ lat: 2.6 + n36(r[1]) / 1e5, lng: 101.2 + n36(r[2]) / 1e5 })

function candidate(d: Directory, i: number): Candidate {
  const r = d.rows[i]
  const town = d.towns[n36(r[5] ?? '0')] ?? ''
  return {
    ...at(r), name: r[0], address: [r[6], town].filter(Boolean).join(', '), placeId: '', area: '', city: town, exact: true,
    category: KIND[r[3] as keyof typeof KIND] ?? 'food',
  }
}

export function findIn(d: Directory, query: string, near: Point | null, limit = 6): Candidate[] {
  const words = fold(query).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean)
  if (words.join('').length < 3) return []
  const whole = ` ${words.join(' ')}`
  const hits: { i: number; score: number }[] = []
  for (let i = 0; i < d.plain.length; i++) {
    const name = d.plain[i]
    if (!words.every((w) => name.includes(` ${w}`))) continue
    const away = near ? distance(near, at(d.rows[i])) / 1000 : 0
    // A name that is the words typed, and nothing more, beats one that only holds them.
    hits.push({ i, score: (name === whole ? 0 : name.startsWith(whole) ? 6 : 14) + Math.min(away, 60) + (d.rows[i][4] ? 0 : 3) })
  }
  return hits.sort((a, b) => a.score - b.score).slice(0, limit).map((h) => candidate(d, h.i))
}

export const searchDirectory = async (query: string, near: Point | null) => findIn(await loadDirectory(), query, near)

/** Free search used when there is no sheet: the directory, then OpenStreetMap for streets and places outside it. */
export async function findPlaces(query: string, near: Point | null): Promise<Candidate[]> {
  const own = await searchDirectory(query, near).catch(() => [])
  if (own.length >= 3) return own
  const osm = await searchOpenStreetMap(query, near).catch((e) => {
    if (own.length) return []
    throw e
  })
  return [...own, ...osm].slice(0, 6)
}

/** Words many businesses share, dishes included: two shops that both sell nasi ayam are not the same shop. */
const COMMON = new Set(
  ('the and by at in of de la cafe kafe coffee kopi restaurant restoran resto kedai makan warung gerai house shop bar bakery kitchen bistro grill food foods western ' +
    'nasi ayam mee mi mie bihun goreng lemak kandar kukus campur roti canai satay sate tomyam ikan bakar daging sup steak burger pizza sushi ramen noodle rice chicken chop dessert cake cakes cookies ice cream tea ' +
    'kuala lumpur kl shah alam petaling jaya bangi putrajaya cyberjaya mall').split(' '),
)

/** The Facebook page number of the same business: the same distinctive word in its name, within a short walk. */
export function pageOf(d: Directory, p: Place): string {
  if (!hasLocation(p)) return ''
  const words = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w.length > 1 && !COMMON.has(w))
  const mine = words(p.name)
  if (!mine.length) return ''
  let best = { score: 0, page: '' }
  for (let i = 0; i < d.rows.length; i++) {
    const r = d.rows[i]
    if (!r[4] || !d.plain[i].includes(` ${mine[0]}`)) continue
    const m = distance(p, at(r))
    if (m > 250) continue
    const theirs = words(r[0])
    const shared = mine.filter((w) => theirs.includes(w)).length
    const score = shared / Math.max(mine.length, theirs.length) + shared / Math.min(mine.length, theirs.length || 1) - m / 500
    if (shared && score > 1.05 && score > best.score) best = { score, page: big36(r[4]) }
  }
  return best.page
}
