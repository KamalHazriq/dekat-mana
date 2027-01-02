import { distance, type Point } from '../lib/geo'
import { fold, hasLocation, type Place } from '../lib/places'
import { breaks, isEveryday, squashWords, wordsOf as spoken, type Word } from '../lib/words'
import type { Candidate } from './backend'
import { searchOpenStreetMap } from './osm'
import { SQUARES } from './squares'

/**
 * A copy of the open Overture directory for Malaysia, kept with the app.
 * Searching it needs no key and sends nothing anywhere, so it can answer on
 * every letter typed. The Klang Valley is fetched the first time it is needed,
 * and the rest a square of one degree at a time, where somebody is or looks.
 * Everything fetched goes into one book, which only grows: a line keeps its number.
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

/** The book with the Klang Valley, and with what there is around each of these points. */
export async function loadDirectory(...around: (Point | null | undefined)[]): Promise<Directory> {
  loading ??= fetch(FILE)
    .then((r) => {
      if (!r.ok) throw new Error(`directory ${r.status}`)
      return r.text()
    })
    .then((t) => readGently(t))
    .catch((e) => {
      loading = null
      throw e
    })
  const d = await loading
  await Promise.all([...new Set(around.flatMap((p) => (p ? squaresBy(p) : [])))].map((k) => addSquare(d, k)))
  return d
}

/** How far around a point the directory has to reach, in degrees: about 33 km. */
const REACH = 0.3
/** The files to have for a point: its own square of one degree, and those whose edge is near. */
export function squaresBy(p: Point): string[] {
  const out = new Set<string>()
  for (const dy of [-REACH, 0, REACH]) for (const dx of [-REACH, 0, REACH]) out.add(`${Math.floor(p.lat + dy)}-${Math.floor(p.lng + dx)}`)
  return [...out].filter((k) => SQUARES.has(k))
}
const fileOf = (k: string) => `./places/my/${k}.txt`
const added = new WeakMap<Directory, Map<string, Promise<void>>>()
/** Without a signal a square is left out, and asked for again the next time. What is there already still answers. */
function addSquare(d: Directory, k: string): Promise<void> {
  const have = added.get(d) ?? new Map<string, Promise<void>>()
  added.set(d, have)
  const there = have.get(k)
  if (there) return there
  const one = fetch(fileOf(k))
    .then((r) => {
      if (!r.ok) throw new Error(`directory ${r.status}`)
      return r.text()
    })
    .then(async (text) => void (await readGently(text, d)))
    .catch(() => void have.delete(k))
  have.set(k, one)
  return one
}

const plainOf = (name: string) => ` ${fold(name).replace(/[^\p{L}\p{N}]+/gu, ' ')}`

const empty = (): Directory => ({ towns: [], rows: [], names: [], plain: [], squares: new Map() })

/** Adds a file to a book. Two can be read at the same time, a little of each in turn. */
function* reading(text: string, d: Directory): Generator<undefined, Directory> {
  const lines = text.split('\n')
  const before = d.towns.length
  d.towns.push(...lines[0].split('\x1f'))
  for (let i = 1; i < lines.length; i++) {
    const row = lines[i].split('\t')
    // A file numbers its own towns from nought.
    if (before) row[5] = (n36(row[5] || '0') + before).toString(36)
    const n = d.rows.push(row) - 1
    d.names.push(row[0])
    d.plain.push(plainOf(row[0]))
    if (row[4]) {
      const k = square(n36(row[1]), n36(row[2]))
      const there = d.squares.get(k)
      if (there) there.push(n)
      else d.squares.set(k, [n])
    }
    if (i % 200 === 0) yield
  }
  return d
}

export function readDirectory(text: string, into = empty()): Directory {
  for (const r = reading(text, into); ; ) {
    const step = r.next()
    if (step.done) return step.value
  }
}

/** Reading 78,000 lines at once would freeze a phone for a second, so it stops for breath in between, soon enough that no frame is missed. */
async function readGently(text: string, into = empty()): Promise<Directory> {
  let since = performance.now()
  for (const r = reading(text, into); ; ) {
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
  const town = d.towns[n36(r[5] || '0')] ?? ''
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
      const town = called.size > 0 && d.rows.reduce((sum, r) => sum + (called.has(n36(r[5] || '0')) ? 1 : 0), 0) > 400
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
        const there = town ? towns[n36(r[5] || '0')]?.includes(place) : around >= Math.max(4, most * 0.2) || `${plainOf(r[6] ?? '')} `.includes(place)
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
export async function keepDirectory(near?: Point | null) {
  const link = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  if (!navigator.onLine || link?.saveData || !navigator.serviceWorker?.controller || !('caches' in window)) return
  for (const f of [FILE, ...(near ? squaresBy(near).map(fileOf) : [])]) if (!(await caches.match(f))) await fetch(f)
}

/** Every place within so many metres of a point, in no order. Its squares have to be in the book. */
export function placesAround(d: Directory, p: Point, metres: number): Candidate[] {
  const far = metres / 111_000
  const out: Candidate[] = []
  d.rows.forEach((r, i) => {
    const q = at(r)
    if (Math.abs(q.lat - p.lat) < far && Math.abs(q.lng - p.lng) < far && distance(p, q) <= metres) out.push(candidate(d, i))
  })
  return out
}

/** What the town around a point is called, or ''. From the places within about 5 km, so it needs no service to ask. */
export async function townNear(p: Point): Promise<string> {
  const d = await loadDirectory(p)
  const votes = new Map<string, [name: string, n: number]>()
  for (const r of d.rows) {
    const q = at(r)
    if (Math.abs(q.lat - p.lat) > 0.045 || Math.abs(q.lng - p.lng) > 0.045) continue
    const name = (d.towns[n36(r[5] || '0')] ?? '').split(',')[0].trim()
    if (!/^\p{Lu}\p{Ll}/u.test(name)) continue
    const k = plainOf(name)
    votes.set(k, [votes.get(k)?.[0] ?? name, (votes.get(k)?.[1] ?? 0) + 1])
  }
  const best = [...votes.values()].sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 5 ? best[0] : ''
}

export const searchDirectory = async (query: string, near: Point | null) => findIn(await loadDirectory(near), query, near)
export const searchWithArea = async (query: string, near: Point | null) => findIn(await loadDirectory(near), query, near, 6, true)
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

/** The line found under one name: the same distinctive word in it, within a short walk. */
function lineUnder(d: Directory, p: Point, name: string): string[] | null {
  const mine = tellingWords(name)
  if (!mine.length) return null
  const whole = squash(name)
  let best: { score: number; row: string[] | null } = { score: 0, row: null }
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
    if ((same || shared) && score > 1.05 && score > best.score) best = { score, row: r }
  }
  return best.row
}

/** The line of the same business, by the person's own name for it, or by the one it was matched to when that match is sure. */
function lineOf(d: Directory, p: Place): string[] | null {
  if (!hasLocation(p)) return null
  return lineUnder(d, p, p.name) ?? (p.confidence === 'high' && p.matchedName ? lineUnder(d, p, p.matchedName) : null)
}
/** The Facebook page number of the same business. */
export function pageOf(d: Directory, p: Place): string {
  const row = lineOf(d, p)
  return row ? big36(row[4]) : ''
}

/** What the shop bot found on shops' own websites (scripts/shops.py), read the same way. */
let shops: Promise<Directory> | null = null
export const loadShops = () => (shops ??= fetch('./places/shops.txt').then((r) => (r.ok ? r.text() : '')).then((t) => readGently(t)).catch((e) => {
  shops = null
  throw e
}))
const web = (s: string | undefined) => (s && /^https:\/\/[^\s"'<>]+$/.test(s) ? s : '')
/** The picture and the menu a shop shows on its own website. Either can be ''. */
export function shopOf(d: Directory, p: Place): { picture: string; menu: string } {
  const row = lineOf(d, p)
  return { picture: web(row?.[4]), menu: web(row?.[5]) }
}

/** For names written without spaces, such as #monographdining or @cowboysbarbecuengrill. Built the first time it is needed. */
interface Index {
  of: Directory
  /** How many lines are in it. The book can have grown since. */
  upto: number
  /** Every row with a name, by its letters. */
  map: Map<string, number[]>
  /** The same by a shorter name: "ZUS Coffee - KIPMall" is a ZUS Coffee, and "Restoran Teng Fung" is called Teng Fung. */
  short: Map<string, number[]>
  count: Map<string, number>
  first: Map<string, number[]>
}
let squashed: Index | null = null
const squash = (s: string) => fold(s).replace(/&amp;|&|\band\b/g, 'n').replace(/[^\p{L}\p{N}]/gu, '')
const push = <K>(m: Map<K, number[]>, k: K, i: number) => {
  const there = m.get(k)
  if (there) there.push(i)
  else m.set(k, [i])
}

/** A name without its branch. */
const baseOf = (name: string) => name.split(/\s+[-–|]\s+|\s*[,(@|]/)[0].trim()

/** Goes on where the last one stopped. Two at the same time share the work, and no line is put in twice. */
function* indexing(d: Directory): Generator<undefined, Index> {
  if (squashed?.of !== d) squashed = { of: d, upto: 0, map: new Map(), short: new Map(), count: new Map(), first: new Map() }
  const x = squashed
  while (x.upto < d.names.length) {
    const i = x.upto++
    const name = d.names[i]
    const key = squash(name)
    push(x.map, key, i)
    const base = baseOf(name)
    const bare = base.replace(/^(?:restoran|restaurant|kedai makan|kedai kopi|the)\s+/i, '').replace(/\s+(?:restaurant|restoran|sdn\.? bhd\.?|malaysia|kl)$/i, '')
    for (const s of new Set([squash(base), squash(bare)])) if (s !== key && s.length >= 6) push(x.short, s, i)
    const words = d.plain[i].trim().split(' ')
    for (const w of new Set(words)) x.count.set(w, (x.count.get(w) ?? 0) + 1)
    push(x.first, words[0], i)
    if (i % 200 === 0) yield
  }
  return x
}
function index(d: Directory): Index {
  if (squashed?.of === d && squashed.upto === d.names.length) return squashed
  for (const r = indexing(d); ; ) {
    const step = r.next()
    if (step.done) return step.value
  }
}
/** The same in small steps, so that a phone keeps answering to a finger. For before several posts are read in a row. */
export async function indexGently(d: Directory) {
  if (squashed?.of === d && squashed.upto === d.names.length) return
  let since = performance.now()
  for (const r = indexing(d); ; ) {
    const step = r.next()
    if (step.done) return
    if (performance.now() - since > 5) {
      await new Promise((ok) => setTimeout(ok))
      since = performance.now()
    }
  }
}

const distinctive = (d: Directory, i: number) => d.plain[i].trim().split(' ').some((w) => w.length > 2 && !COMMON.has(w))

/** The businesses a tag or handle spells out. */
export function fromTag(d: Directory, tag: string): number[] {
  return (index(d).map.get(squash(tag)) ?? []).filter((i) => distinctive(d, i))
}

/** The longest name of a business that begins at a word, as its rows and how many words it takes. */
export function nameAt(d: Directory, words: Word[], from: number, most = 9): { rows: number[]; n: number; name: string } | null {
  const { map, short } = index(d)
  if (from >= words.length) return null
  let last = 1
  while (last < most && from + last < words.length && !breaks(words[from + last].gap)) last++
  for (let n = last; n > 0; n--) {
    const key = squashWords(words, from, n)
    if (key.length < 3) continue
    // "Village Park's nasi lemak" is about Village Park.
    const whole = map.get(key) ?? (/['’`]s$/i.test(words[from + n - 1].raw) ? map.get(key.slice(0, -1)) : undefined)
    // One word is too little to leave the rest of a name out.
    const rows = whole ?? (n > 1 ? short.get(key) : undefined)
    if (!rows) continue
    const said = words.slice(from, from + n)
    // Small letters say nothing about how a shop writes its name. The directory does.
    const small = said.every((w) => w.raw === w.raw.toLowerCase())
    return { rows, n, name: small ? (whole ? d.names[rows[0]] : baseOf(d.names[rows[0]])) : textOf(said).replace(/['’`]s$/i, (s) => (whole && map.get(key) ? s : '')) }
  }
  return null
}

export interface Resolved {
  spot: Candidate | null
  /** How sure that spot is: the only one there is, one of several branches, or none where the post says it is. */
  how: 'only' | 'branches' | 'elsewhere' | 'unknown'
  /** Whether a business has exactly this name, and not only a longer one. */
  exact: boolean
}

/**
 * Where a name is. With `fits` only rows that can be where the post says count. Rows with the same name within a short
 * walk are one place. A longer name that begins with this one is a branch, or another shop: either way it is not the only one.
 */
export function placeOf(d: Directory, name: string, fits: ((p: Point) => boolean) | null, near: Point | null): Resolved {
  const { map, short, first } = index(d)
  const key = squash(name)
  const named = [...new Set([...(map.get(key) ?? []), ...(short.get(key) ?? [])])]
  const words = plainOf(name)
  const longer = key.length > 4 && words.trim() ? (first.get(words.trim().split(' ')[0]) ?? []).filter((i) => d.plain[i].startsWith(`${words.trimEnd()} `) && !named.includes(i)) : []
  const spots = (rows: number[]) => {
    const out: Candidate[] = []
    for (const i of rows) {
      const c = candidate(d, i)
      if (fits && !fits(c)) continue
      // The first of a group stays: it is the one whose name is closest.
      if (!out.some((o) => distance(o, c) < 400)) out.push(c)
    }
    return out
  }
  if (!named.length && !longer.length) return { spot: null, how: 'unknown', exact: false }
  const own = spots(named)
  const all = [...own, ...spots(longer).filter((c) => !own.some((o) => distance(o, c) < 400))]
  if (!all.length) return { spot: null, how: 'elsewhere', exact: named.length > 0 }
  const pool = own.length ? own : all
  const spot = near ? pool.reduce((a, b) => (distance(near, b) < distance(near, a) ? b : a)) : pool[0]
  return { spot, how: all.length === 1 ? 'only' : 'branches', exact: own.length > 0 }
}

export interface Named {
  rows: number[]
  name: string
  /** Where in the words it begins, and how many it takes. */
  from: number
  n: number
  /** Only its first word is there, one that hardly any other business uses. */
  part: boolean
}

/** Businesses named in running text. Either it holds the whole name, or a first word that hardly any other business uses. */
export function namedIn(d: Directory, text: Word[] | string): Named[] {
  const { count, first } = index(d)
  const words = typeof text === 'string' ? spoken(text) : text
  const out: Named[] = []
  for (let from = 0; from < words.length; ) {
    // "nama kedai Kamrai": the name begins after both words.
    const hit = words[from].w === 'kedai' && words[from - 1]?.w === 'nama' ? null : nameAt(d, words, from)
    if (hit) {
      out.push({ ...hit, from, part: false })
      from += hit.n
      continue
    }
    const { w } = words[from]
    if (w.length >= 5 && !COMMON.has(w) && !isEveryday(w) && (count.get(w) ?? 0) <= 3) for (const i of (first.get(w) ?? []).slice(0, 2)) out.push({ rows: [i], name: d.names[i], from, n: 1, part: true })
    from++
  }
  return out
}
export const rowName = (d: Directory, i: number) => d.names[i]
/** Words as they were written, with what stood between them. */
export const textOf = (words: Word[]) => words.map((w, i) => (i ? w.gap : '') + w.raw).join('').replace(/\s+/g, ' ').trim()
