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
  /** The lines with a page of their own, by where they are, so that looking around a place does not go through all of them. */
  squares: Map<number, number[]>
}

const FILE = './places/klang-valley.txt'
let loading: Promise<Directory> | null = null
const n36 = (s: string) => parseInt(s, 36)
/** The side of a square, in the file's own steps of 0.00001 degrees. It has to be wider than anybody looks. */
const SIDE = 500
const square = (lat: number, lng: number) => Math.floor(lat / SIDE) * 100_000 + Math.floor(lng / SIDE)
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
  const d: Directory = { towns: lines[0].split('\x1f'), rows: [], names: [], plain: [], squares: new Map() }
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].split('\t')
    d.rows.push(row)
    d.names.push(row[0])
    d.plain.push(plainOf(row[0]))
    if (row[4]) {
      const k = square(n36(row[1]), n36(row[2]))
      const there = d.squares.get(k)
      if (there) there.push(i - 1)
      else d.squares.set(k, [i - 1])
    }
    if (i % 200 === 0) yield
  }
  return d
}

export function readDirectory(text: string): Directory {
  for (const r = reading(text); ; ) {
    const step = r.next()
    if (step.done) return step.value
  }
}

/** Reading 78,000 lines at once would freeze a phone for a second, so it stops for breath in between, soon enough that no frame is missed. */
async function readGently(text: string): Promise<Directory> {
  let since = performance.now()
  for (const r = reading(text); ; ) {
    const step = r.next()
    if (step.done) return step.value
    if (performance.now() - since > 5) {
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
    ...at(r), name: r[0], address: [...(r[6] ?? '').split(','), town].map((x) => x.trim()).filter(Boolean).join(', '), placeId: '', area: '', city: town, exact: true,
    category: KIND[r[3] as keyof typeof KIND] ?? 'food',
  }
}

const wordsOf = (query: string) => fold(query).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean)
/** Said short here, and never the start of a longer word. */
const SHORT: Record<string, string> = { kl: 'kuala lumpur', pj: 'petaling jaya' }
/** A word is found from its start, because the last one may still be being typed. */
const holds = (plain: string, w: string) => (SHORT[w] ? `${plain} `.includes(` ${w} `) : plain.includes(` ${w}`))

interface Hit {
  i: number
  score: number
}

/** With `area`, the words may also say where it is. Only for a person to choose from: a guess made alone needs the whole name. */
export function findIn(d: Directory, query: string, near: Point | null, limit = 6, area = false): Candidate[] {
  const words = wordsOf(query)
  if (words.join('').length < 3) return []
  const whole = ` ${words.join(' ')}`
  const hits: Hit[] = []
  /** Rows with any of the words, for the slower look below. */
  const some: number[] = []
  for (let i = 0; i < d.plain.length; i++) {
    const name = d.plain[i]
    if (!words.some((w) => name.includes(w))) continue
    some.push(i)
    if (!words.every((w) => holds(name, w))) continue
    const away = near ? distance(near, at(d.rows[i])) / 1000 : 0
    // A name that is the words typed, and nothing more, beats one that only holds them. After that the nearest wins.
    hits.push({ i, score: (name === whole ? 0 : name.startsWith(whole) ? 6 : 14) + Math.min(away, 60) + (d.rows[i][4] ? 0 : 0.5) })
  }
  if (area && hits.length < limit) hits.push(...findNearby(d, some, words, near).filter((h) => !hits.some((x) => x.i === h.i)))
  return hits.sort((a, b) => a.score - b.score).slice(0, limit).map((h) => candidate(d, h.i))
}

const cell = (p: Point) => [Math.floor(p.lat * 100), Math.floor(p.lng * 100)]

/**
 * "zanmai sunway": a name, and where it is. Towns are known. Any other word is a
 * place when the names that hold it sit together. In this directory 86% of the names
 * with "bangsar" are in one spot and 11% of those with "sushi": areas are all above 30%.
 */
function findNearby(d: Directory, some: number[], words: string[], near: Point | null): Hit[] {
  const towns = d.towns.map((t) => `${plainOf(t)} `)
  let best: { hits: Hit[]; weight: number } = { hits: [], weight: 0 }
  for (let n = 1; n <= Math.min(3, words.length - 1); n++) {
    for (const last of [true, false]) {
      const name = last ? words.slice(0, -n) : words.slice(n)
      const said = (last ? words.slice(-n) : words.slice(0, n)).join(' ')
      if (name.join('').length < 3) continue
      const place = ` ${SHORT[said] ?? said} `
      // A few rows give a neighbourhood as their town. Only a real town is taken at its word.
      const called = new Set(towns.flatMap((t, k) => (t === place ? [k] : [])))
      const town = called.size > 0 && d.rows.reduce((sum, r) => sum + (called.has(n36(r[5] ?? '0')) ? 1 : 0), 0) > 400
      const wanted = some.filter((i) => name.every((w) => holds(d.plain[i], w)))
      if (!wanted.length) continue
      const seen = new Map<string, number>()
      let total = 0
      for (const i of town ? [] : some) {
        if (!`${d.plain[i]} `.includes(place)) continue
        const key = cell(at(d.rows[i])).join()
        seen.set(key, (seen.get(key) ?? 0) + 1)
        total++
      }
      // How many names hold the word within about 1.5 km of a spot.
      const crowd = ([y, x]: number[]) => {
        let sum = 0
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum += seen.get(`${y + a},${x + b}`) ?? 0
        return sum
      }
      const most = Math.max(0, ...[...seen.keys()].map((k) => crowd(k.split(',').map(Number))))
      if (!town && (most < 4 || most / total < 0.28)) continue
      // People mostly say the name first: "ramen shah alam" is ramen in Shah Alam.
      const weight = (town ? 1 : most / total) * (last ? 2 : 1)
      if (weight <= best.weight) continue
      const hits = wanted.flatMap((i): Hit[] => {
        const r = d.rows[i]
        const p = at(r)
        const around = town ? 0 : crowd(cell(p))
        const there = town ? towns[n36(r[5] ?? '0')]?.includes(place) : around >= Math.max(4, most * 0.2) || `${plainOf(r[6] ?? '')} `.includes(place)
        return there ? [{ i, score: 20 + (near ? Math.min(distance(near, p) / 1000, 60) : 10 - Math.min(around, 100) / 10) }] : []
      })
      if (hits.length) best = { hits, weight }
    }
  }
  return best.hits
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
export const searchWithArea = async (query: string, near: Point | null) => findIn(await loadDirectory(), query, near, 6, true)
/** What a person typed: sure answers first, then those that fit the name and the area. */
export const withArea = async (sure: Candidate[], query: string, near: Point | null) => {
  const more = await searchWithArea(query, near).catch(() => [])
  return [...sure, ...more.filter((m) => !sure.some((s) => s.lat === m.lat && s.lng === m.lng))].slice(0, 6)
}

/** Free search used when there is no sheet: the directory, then OpenStreetMap for streets and places outside it. */
export async function findPlaces(query: string, near: Point | null): Promise<Candidate[]> {
  const own = await searchDirectory(query, near).catch(() => [])
  if (own.length >= 3) return own
  const osm = await searchOpenStreetMap(query, near).catch(async (e) => {
    if (own.length || (await searchWithArea(query, near).catch(() => [])).length) return []
    throw e
  })
  return withArea([...own, ...osm], query, near)
}

/** Words many businesses share, dishes included: two shops that both sell nasi ayam are not the same shop. */
export const COMMON = new Set(
  ('the and by at in of de la cafe kafe coffee kopi restaurant restoran resto kedai makan warung gerai house shop bar bakery kitchen bistro grill food foods western ' +
    'nasi ayam mee mi mie bihun goreng lemak kandar kukus campur roti canai satay sate tomyam ikan bakar daging sup steak burger pizza sushi ramen noodle rice chicken chop dessert cake cakes cookies ice cream tea ' +
    'kuala lumpur kl shah alam petaling jaya bangi putrajaya cyberjaya mall').split(' '),
)

const tellingWords = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w.length > 1 && !COMMON.has(w))

/** The page found under one name: the same distinctive word in it, within a short walk. */
function pageUnder(d: Directory, p: Point, name: string): string {
  const mine = tellingWords(name)
  if (!mine.length) return ''
  const whole = squash(name)
  let best = { score: 0, page: '' }
  const [lat, lng] = [(p.lat - 2.6) * 1e5, (p.lng - 101.2) * 1e5]
  const around: number[] = []
  for (const dy of [-SIDE, 0, SIDE]) for (const dx of [-SIDE, 0, SIDE]) around.push(...(d.squares.get(square(lat + dy, lng + dx)) ?? []))
  // Of two that fit as well, the first in the file is taken.
  for (const i of around.sort((a, b) => a - b)) {
    const r = d.rows[i]
    const from = at(r)
    // About 250 m either way. Cheaper than the true distance.
    if (Math.abs(from.lat - p.lat) > 0.0023 || Math.abs(from.lng - p.lng) > 0.0023) continue
    const m = distance(p, from)
    if (m > 250) continue
    // "Kotak Riang88" and "KotakRiang 88" are one name.
    const same = whole.length > 5 && squash(r[0]) === whole
    if (!same && !d.plain[i].includes(` ${mine[0]}`)) continue
    const theirs = tellingWords(r[0])
    const shared = mine.filter((w) => theirs.includes(w)).length
    const score = (same ? 2 : shared / Math.max(mine.length, theirs.length) + shared / Math.min(mine.length, theirs.length || 1)) - m / 500
    if ((same || shared) && score > 1.05 && score > best.score) best = { score, page: big36(r[4]) }
  }
  return best.page
}

/** The Facebook page number of the same business, by the person's own name for it, or by the one it was matched to when that match is sure. */
export function pageOf(d: Directory, p: Place): string {
  if (!hasLocation(p)) return ''
  return pageUnder(d, p, p.name) || (p.confidence === 'high' && p.matchedName ? pageUnder(d, p, p.matchedName) : '')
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
