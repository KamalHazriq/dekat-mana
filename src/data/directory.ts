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

const FILE = './places/klang-valley.txt'
let loading: Promise<Directory> | null = null
const n36 = (s: string) => parseInt(s, 36)
/** Base 36 numbers longer than 10 digits do not fit in a plain number. */
const big36 = (s: string) => [...s].reduce((t, c) => t * 36n + BigInt(parseInt(c, 36)), 0n).toString()

export function loadDirectory(): Promise<Directory> {
  loading ??= fetch(FILE)
    .then((r) => {
      if (!r.ok) throw new Error(`directory ${r.status}`)
      return r.text()
    })
    .then(readGently)
    .catch((e) => {
      loading = null
      throw e
    })
  return loading
}

const plainOf = (name: string) => ` ${fold(name).replace(/[^\p{L}\p{N}]+/gu, ' ')}`

function* reading(text: string): Generator<undefined, Directory> {
  const lines = text.split('\n')
  const d: Directory = { towns: lines[0].split('\x1f'), rows: [], names: [], plain: [] }
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].split('\t')
    d.rows.push(row)
    d.names.push(row[0])
    d.plain.push(plainOf(row[0]))
    if (i % 500 === 0) yield
  }
  return d
}

export function readDirectory(text: string): Directory {
  for (const r = reading(text); ; ) {
    const step = r.next()
    if (step.done) return step.value
  }
}

/** Reading 78,000 lines at once would freeze a phone for a second, so it stops for breath in between. */
async function readGently(text: string): Promise<Directory> {
  let since = performance.now()
  for (const r = reading(text); ; ) {
    const step = r.next()
    if (step.done) return step.value
    if (performance.now() - since > 12) {
      await new Promise((ok) => setTimeout(ok))
      since = performance.now()
    }
  }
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

/**
 * Fetches the directory once in a quiet moment, so a search with no signal has something to look in.
 * The service worker keeps it. Not done on a phone set to save data.
 */
export async function keepDirectory() {
  const link = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (loading || !navigator.onLine || link?.saveData || !navigator.serviceWorker?.controller || !('caches' in window)) return
  if (!(await caches.match(FILE))) await fetch(FILE)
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
export const COMMON = new Set(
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

/** For names written without spaces, such as #monographdining or @cowboysbarbecuengrill. Built the first time it is needed. */
let squashed: { of: Directory; map: Map<string, number>; count: Map<string, number>; first: Map<string, number[]> } | null = null
const squash = (s: string) => fold(s).replace(/&amp;|&|\band\b/g, 'n').replace(/[^\p{L}\p{N}]/gu, '')

function index(d: Directory) {
  if (squashed?.of === d) return squashed
  const map = new Map<string, number>()
  const count = new Map<string, number>()
  const first = new Map<string, number[]>()
  d.names.forEach((name, i) => {
    const key = squash(name)
    if (!map.has(key)) map.set(key, i)
    const words = d.plain[i].trim().split(' ')
    for (const w of new Set(words)) count.set(w, (count.get(w) ?? 0) + 1)
    first.set(words[0], [...(first.get(words[0]) ?? []), i])
  })
  return (squashed = { of: d, map, count, first })
}

const distinctive = (d: Directory, i: number) => d.plain[i].trim().split(' ').some((w) => w.length > 2 && !COMMON.has(w))

/** The business a tag or handle spells out, or null. */
export function fromTag(d: Directory, tag: string): Candidate | null {
  const i = index(d).map.get(squash(tag))
  return i !== undefined && distinctive(d, i) ? candidate(d, i) : null
}

/**
 * Businesses named in running text. Either the text holds the whole name, or it
 * holds a first word that hardly any other business uses.
 */
export function namedIn(d: Directory, text: string): { at: Candidate; whole: boolean; times: number }[] {
  const { map, count, first } = index(d)
  const words = fold(text).replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ')
  const out = new Map<number, { at: Candidate; whole: boolean; times: number }>()
  const add = (i: number, whole: boolean) => {
    const old = out.get(i)
    if (old) old.times++
    else out.set(i, { at: candidate(d, i), whole, times: 1 })
  }
  for (let from = 0; from < words.length; from++) {
    for (let n = 5; n > 1; n--) {
      const i = from + n <= words.length ? map.get(squash(words.slice(from, from + n).join(' '))) : undefined
      // "to go" is not the shop called Togo.
      if (i !== undefined && distinctive(d, i) && d.plain[i].trim().includes(' ')) add(i, true)
    }
    const w = words[from]
    if (w.length >= 5 && !COMMON.has(w) && (count.get(w) ?? 0) <= 3) first.get(w)?.slice(0, 2).forEach((i) => add(i, false))
  }
  return [...out.values()]
}
