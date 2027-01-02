import { A_DAY, areaAt, areasIn, inArea, isAway, isHome, isWide, looksIn, whichArea, type Area } from '../lib/areas'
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
  /** Where each line is, and its town, read once: taking them out of the text for every line on every letter typed is slow. */
  lat: number[]
  lng: number[]
  town: number[]
  /** For each town its name as it is compared, how many lines it has, and the sum of where they are. */
  called: string[]
  tally: { n: number; lat: number; lng: number }[]
  /** Which of the towns came with the file of the Klang Valley: from, and up to. */
  home: [from: number, to: number] | null
}

const FILE = './places/klang-valley.txt'
const n36 = (s: string) => parseInt(s, 36)
/** The side of a square, in the file's own steps of 0.00001 degrees. It has to be wider than anybody looks. */
const SIDE = 500
const square = (lat: number, lng: number) => Math.floor(lat / SIDE) * 100_000 + Math.floor(lng / SIDE)
/** Base 36 numbers longer than 10 digits do not fit in a plain number. */
const big36 = (s: string) => [...s].reduce((t, c) => t * 36n + BigInt(parseInt(c, 36)), 0n).toString()

/** How long to wait for a part of it, in ms. Somebody who types gets what there is. A list or a post has nothing to say without it. */
const WHILE_TYPING = 1_200
const AT_MOST = 8_000
/** So near the Klang Valley that its file says what is around, in metres from its middle. */
const BY_HOME = 110_000
const byHome = (p: Point) => distance(p, { lat: 3.1, lng: 101.6 }) < BY_HOME
/**
 * The book with what there is around each of these points. What is slow goes into it later. The Klang Valley has to be there, or
 * this fails, for somebody near it, for a point that is not known, and when no point is given. Anybody else does without it.
 */
export async function loadDirectory(...around: (Point | null | undefined)[]): Promise<Directory> {
  const home = part(book, HOME)
  const squares = partsBy(around)
  const needed = !around.length || around.some((p) => !p || byHome(p))
  await Promise.all([needed && home.ready, arrive(squares, AT_MOST)])
  if (needed && !book.home) throw new Error('no directory')
  return book
}
/** The same for a search, which is asked again with the next letter: whatever is there in a moment. */
async function loadSoon(...around: (Point | null | undefined)[]): Promise<Directory> {
  const home = part(book, HOME)
  await arrive([home, ...partsBy(around)], WHILE_TYPING)
  // With nothing in it at all there is nothing to search.
  if (!book.rows.length) await home.ready
  if (!book.rows.length) throw new Error('no directory')
  return book
}
const partsBy = (around: (Point | null | undefined)[]) => [...new Set(around.flatMap((p) => (p ? squaresBy(p) : [])))].map((k) => part(book, k))
/** Waits for parts, counted from when each was asked for: one that was slow for the last letter does not hold up the next. */
async function arrive(parts: Part[], ms: number) {
  const open = parts.filter((s) => !s.done)
  const left = Math.max(0, ...open.map((s) => s.since + ms - Date.now()))
  if (!left) return
  let timer: ReturnType<typeof setTimeout> | undefined
  await Promise.race([Promise.all(open.map((s) => s.ready)), new Promise((ok) => (timer = setTimeout(ok, left)))])
  clearTimeout(timer)
}

class NotThere extends Error {}
/** The text of a directory file. A page that some wifi shows before it lets anybody in is none. */
async function fileText(url: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  if (r.status === 404) throw new NotThere()
  if (!r.ok) throw new Error(`directory ${r.status}`)
  const text = await r.text()
  const second = text.slice(text.indexOf('\n') + 1, text.indexOf('\n') + 2000)
  if (!/^[^\t]+\t-?[0-9a-z]+\t-?[0-9a-z]+\t[fca](?:\t|\n|$)/.test(second)) throw new Error('not the directory')
  return text
}

/** How far around a point the directory has to reach, in degrees: about 33 km. */
const REACH = 0.3
/** The files to have for a point: its own square of one degree, and those whose edge is near. */
export function squaresBy(p: Point): string[] {
  const out = new Set<string>()
  for (const dy of [-REACH, 0, REACH]) for (const dx of [-REACH, 0, REACH]) out.add(`${Math.floor(p.lat + dy)}-${Math.floor(p.lng + dx)}`)
  return [...out].filter((k) => SQUARES.has(k))
}
const HOME = 'home'
const fileOf = (k: string) => (k === HOME ? FILE : `./places/my/${k}.txt`)
/** A file of the directory: a square, or the Klang Valley. */
interface Part {
  ready: Promise<void>
  since: number
  done: boolean
  /** When to ask for it once more, after it did not come. */
  again: number
}
const parts = new Map<string, Part>()
/** How long one that did not come is left alone, in ms. */
const REST = 30_000
/** Without a signal a part is left out, and asked for again a little later. What is there already still answers. */
function part(d: Directory, k: string): Part {
  const there = parts.get(k)
  if (there && Date.now() < there.again) return there
  const one: Part = { ready: Promise.resolve(), since: Date.now(), done: false, again: Infinity }
  one.ready = fileText(fileOf(k))
    .then(async (text) => void (await readGently(text, d, k === HOME)))
    .catch((e) => {
      // A square that is not on the site will not be there with the next letter either.
      if (!(e instanceof NotThere) || k === HOME) one.again = Date.now() + REST
    })
    .then(() => void (one.done = true))
  parts.set(k, one)
  return one
}
if (typeof window !== 'undefined') window.addEventListener('online', () => parts.forEach((s) => { if (s.again < Infinity) s.again = 0 }))

const plainOf = (name: string) => ` ${fold(name).replace(/[^\p{L}\p{N}]+/gu, ' ')}`

const empty = (): Directory => ({ towns: [], rows: [], names: [], plain: [], squares: new Map(), lat: [], lng: [], town: [], called: [], tally: [], home: null })
/** The one book. */
const book = empty()

/** Lets go of the page for a moment when it was held for five milliseconds, so that it keeps answering to a finger. */
export function breather(): () => Promise<void> | undefined {
  let since = performance.now()
  return () => {
    if (performance.now() - since < 5) return
    return new Promise<void>((ok) => setTimeout(ok)).then(() => void (since = performance.now()))
  }
}
/** Work in small steps, all at once. */
function atOnce<T>(steps: Generator<undefined, T>): T {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}
/** The same work, and the page goes on answering. */
async function gently<T>(steps: Generator<undefined, T>): Promise<T> {
  const breathe = breather()
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
    await breathe()
  }
}

/** Adds a file to a book. Two can be read at the same time, a little of each in turn. */
function* reading(text: string, d: Directory, home: boolean): Generator<undefined, Directory> {
  // A line at a time: cutting five megabytes up at once would hold up a phone by itself.
  let from = 0
  const line = () => {
    const end = text.indexOf('\n', from)
    const one = text.slice(from, end < 0 ? undefined : end)
    from = end < 0 ? Infinity : end + 1
    return one
  }
  const before = d.towns.length
  for (const t of line().split('\x1f')) {
    d.towns.push(t)
    d.called.push(`${plainOf(t).trimEnd()} `)
    d.tally.push({ n: 0, lat: 0, lng: 0 })
  }
  if (home) d.home = [before, d.towns.length]
  for (let i = 1; from < Infinity; i++) {
    const row = line().split('\t')
    // A file numbers its own towns from nought.
    const town = n36(row[5] || '0') + before
    const p = { lat: 2.6 + n36(row[1]) / 1e5, lng: 101.2 + n36(row[2]) / 1e5 }
    const n = d.rows.push(row) - 1
    d.lat.push(p.lat)
    d.lng.push(p.lng)
    d.town.push(town)
    const sum = d.tally[town]
    if (sum && p.lat) {
      sum.n++
      sum.lat += p.lat
      sum.lng += p.lng
    }
    d.names.push(row[0])
    d.plain.push(plainOf(row[0]))
    if (row[4]) {
      const k = square(n36(row[1]), n36(row[2]))
      const there = d.squares.get(k)
      if (there) there.push(n)
      else d.squares.set(k, [n])
    }
    if (i % 100 === 0) yield
  }
  return d
}

export const readDirectory = (text: string, into = empty()): Directory => atOnce(reading(text, into, !into.rows.length))
/** Reading 78,000 lines at once would freeze a phone for a second. */
const readGently = (text: string, into = empty(), home = false): Promise<Directory> => gently(reading(text, into, home))

const KIND = { f: 'food', c: 'cafe', a: 'activity' } as const
const at = (d: Directory, i: number): Point => ({ lat: d.lat[i], lng: d.lng[i] })

function candidate(d: Directory, i: number): Candidate {
  const r = d.rows[i]
  const town = d.towns[d.town[i]] ?? ''
  return {
    ...at(d, i), name: r[0], address: [...(r[6] ?? '').split(','), town].map((x) => x.trim()).filter(Boolean).join(', '), placeId: '', area: '', city: town, exact: true,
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
export const findIn = (d: Directory, query: string, near: Point | null, limit = 6, area = false): Candidate[] => atOnce(finding(d, query, near, limit, area))
function* finding(d: Directory, query: string, near: Point | null, limit: number, area: boolean): Generator<undefined, Candidate[]> {
  const words = wordsOf(query)
  if (words.join('').length < 3) return []
  const whole = ` ${words.join(' ')}`
  const hits: Hit[] = []
  /** Rows with any of the words, for the slower look below. */
  const some: number[] = []
  // The longest word is in the fewest names, so it is asked about first. Most names are passed over after one look.
  const rare = [...words].sort((a, b) => b.length - a.length)
  for (let i = 0; i < d.plain.length; i++) {
    if (i % 500 === 499) yield
    const name = d.plain[i]
    if (area ? !words.some((w) => name.includes(w)) : !SHORT[rare[0]] && !name.includes(rare[0])) continue
    if (area) some.push(i)
    if (!rare.every((w) => holds(name, w))) continue
    const away = near ? distance(near, at(d, i)) / 1000 : 0
    // A name that is the words typed, and nothing more, beats one that only holds them. After that the nearest wins.
    hits.push({ i, score: (name === whole ? 0 : name.startsWith(whole) ? 6 : 14) + Math.min(away, 60) + (d.rows[i][4] ? 0 : 0.5) })
  }
  const there = area ? areaSaid(words, near) : null
  if (there) {
    // "nasi kandar penang": the best names there, beside what is called just that.
    const name = words.filter((_, i) => i < there.from || i >= there.from + there.n)
    const found: Hit[] = []
    for (let k = name.join('').length < 3 ? some.length : 0; k < some.length; k++) {
      if (k % 500 === 499) yield
      const i = some[k]
      if (name.every((w) => holds(d.plain[i], w)) && inArea(at(d, i), there.area)) found.push({ i, score: (d.plain[i].startsWith(` ${name.join(' ')}`) ? 0 : 8) + distance(there.area, at(d, i)) / 1000 })
    }
    const by = (a: Hit, b: Hit) => a.score - b.score
    const own = new Set(found.map((f) => f.i))
    const called = hits.filter((h) => !own.has(h.i)).sort(by)
    const few = found.sort(by).slice(0, Math.max(Math.ceil(limit / 2), limit - called.length))
    if (few.length) return [...called.slice(0, limit - few.length), ...few].map((h) => candidate(d, h.i))
  }
  if (area && hits.length < limit) {
    const own = new Set(hits.map((h) => h.i))
    hits.push(...(yield* findingNearby(d, some, words, near)).filter((h) => !own.has(h.i)))
  }
  return hits.sort((a, b) => a.score - b.score).slice(0, limit).map((h) => candidate(d, h.i))
}

/** The area that a search names, when it is a day's drive from the person, and which of its words say so. */
function areaSaid(words: string[], near: Point | null): { area: Area; from: number; n: number } | null {
  const all: { area: Area; from: number; n: number }[] = []
  for (let i = 0; i < words.length; ) {
    const hit = areaAt(words, i)
    if (hit) all.push({ ...hit, from: i })
    i += hit?.n ?? 1
  }
  const areas = all.map((a) => a.area)
  for (const one of all.sort((a, b) => a.area.reach - b.area.reach)) {
    // A person looks at what comes of a search, so the only Taman Molek there is will do.
    const area = whichArea(one.area, areas, near) ?? (one.area.also ? null : one.area)
    if (area && isElsewhere(area, near)) return { ...one, area }
  }
  return null
}
/** Whether an area is too far away for somebody to have its squares already. */
export const isElsewhere = (a: Area, near: Point | null) => !isAway(a) && (near ? distance(near, a) > A_DAY + a.reach * 1000 : !isHome(a))

/** Where else to have the directory for, going by the areas that a text names. At most three, because each can be a megabyte. */
export function pointsSaid(text: string, near: Point | null): Point[] {
  const all = areasIn(text)
  const named = all.flatMap((a) => whichArea(a, all, near) ?? []).filter((a) => !isHome(a) && !isAway(a))
  // A town says more than the state it is in.
  const some = named.filter((a) => !isWide(a) || !named.some((b) => !isWide(b) && inArea(b, a)))
  return some.sort((a, b) => a.reach - b.reach).flatMap(looksIn).filter((p, i, l) => l.findIndex((q) => distance(p, q) < 30_000) === i).slice(0, 3)
}

/** Fewer lines than this can be a street or a slip. */
const SMALL_TOWN = 30
const ROW = 100_000
/** The square of about a kilometre that a point is in, as one number. */
const cell = (lat: number, lng: number) => Math.floor(lat * 100) * ROW + Math.floor(lng * 100)

/**
 * "zanmai sunway": a name, and where it is. Towns are known. Any other word is a
 * place when the names that hold it sit together. In this directory 86% of the names
 * with "bangsar" are in one spot and 11% of those with "sushi": areas are all above 30%.
 */
function* findingNearby(d: Directory, some: number[], words: string[], near: Point | null): Generator<undefined, Hit[]> {
  const towns = d.called
  const [from, to] = d.home ?? [0, 0]
  const grown = d.towns.length > to - from
  // With other states in the book, a name that many towns share would seem to sit nowhere. Only what is around the person counts then.
  const round = grown && near ? some.filter((i) => Math.abs(d.lat[i] - near.lat) < 0.9 && Math.abs(d.lng[i] - near.lng) < 0.9) : some
  let best: { hits: Hit[]; weight: number } = { hits: [], weight: 0 }
  for (let n = 1; n <= Math.min(3, words.length - 1); n++) {
    for (const last of [true, false]) {
      const name = last ? words.slice(0, -n) : words.slice(n)
      const said = (last ? words.slice(-n) : words.slice(0, n)).join(' ')
      if (name.join('').length < 3) continue
      const place = ` ${SHORT[said] ?? said} `
      // A few rows give a neighbourhood as their town. Only a real town is taken at its word.
      // Outside the Klang Valley towns are small, and their lines say which they belong to.
      const lines = (home: boolean) => towns.reduce((sum, t, k) => sum + (t === place && (k >= from && k < to) === home ? d.tally[k].n : 0), 0)
      const big = lines(true) > 400
      const town = big || (grown && lines(false) >= SMALL_TOWN)
      const wanted: number[] = []
      for (let k = 0; k < some.length; k++) {
        if (k % 500 === 499) yield
        if (name.every((w) => holds(d.plain[some[k]], w))) wanted.push(some[k])
      }
      if (!wanted.length) continue
      const seen = new Map<number, number>()
      let total = 0
      const ends = place.trimEnd()
      for (let k = town ? round.length : 0; k < round.length; k++) {
        if (k % 500 === 499) yield
        const i = round[k]
        const p = d.plain[i]
        // A name has no space behind its last word.
        if (!p.includes(place) && !p.endsWith(ends)) continue
        const key = cell(d.lat[i], d.lng[i])
        seen.set(key, (seen.get(key) ?? 0) + 1)
        total++
      }
      // How many names hold the word within about 1.5 km of a spot.
      const crowd = (key: number) => {
        let sum = 0
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum += seen.get(key + a * ROW + b) ?? 0
        return sum
      }
      const most = Math.max(0, ...[...seen.keys()].map(crowd))
      if (!town && (most < 4 || most / total < 0.28)) continue
      // People mostly say the name first: "ramen shah alam" is ramen in Shah Alam.
      const weight = (town ? 1 : most / total) * (last ? 2 : 1)
      if (weight <= best.weight) continue
      const hits: Hit[] = []
      for (let k = 0; k < wanted.length; k++) {
        if (k % 500 === 499) yield
        const i = wanted[k]
        const p = at(d, i)
        const around = town ? 0 : crowd(cell(p.lat, p.lng))
        const street = () => `${plainOf(d.rows[i][6] ?? '')} `.includes(place)
        const there = town ? towns[d.town[i]]?.includes(place) || (!big && street()) : around >= Math.max(4, most * 0.2) || street()
        if (there) hits.push({ i, score: 20 + (near ? Math.min(distance(near, p) / 1000, 60) : 10 - Math.min(around, 100) / 10) })
      }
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
  const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined
  if (link?.saveData || !worker || !('caches' in window)) return
  // On the very first visit it is still on its way, and nothing is kept without it.
  if (!worker.controller) await new Promise((ok) => worker.addEventListener('controllerchange', ok, { once: true }))
  if (!navigator.onLine) return
  for (const f of [FILE, ...(near ? squaresBy(near).map(fileOf) : [])]) if (!(await caches.match(f))) await fetch(f)
}

/** The lines, of one kind or of all, within so many metres of a point, the nearest first. Its squares have to be in the book. */
export async function linesAround(d: Directory, p: Point, metres: number, kind?: Candidate['category']): Promise<{ i: number; m: number }[]> {
  const far = metres / 111_000
  const letter = Object.entries(KIND).find(([, k]) => k === kind)?.[0]
  const breathe = breather()
  const out: { i: number; m: number }[] = []
  for (let i = 0; i < d.rows.length; i++) {
    if (i % 500 === 499) await breathe()
    if (Math.abs(d.lat[i] - p.lat) >= far || Math.abs(d.lng[i] - p.lng) >= far || (letter && d.rows[i][3] !== letter)) continue
    const m = distance(p, at(d, i))
    if (m <= metres) out.push({ i, m })
  }
  return out.sort((a, b) => a.m - b.m)
}
export const lineAt = (d: Directory, i: number): Candidate => candidate(d, i)

/** What the town around a point is called, or ''. From the places within about 5 km, so it needs no service to ask. */
export async function townNear(p: Point): Promise<string> {
  const d = await loadDirectory(p)
  const lines = new Map<number, number>()
  for (let i = 0; i < d.rows.length; i++) if (Math.abs(d.lat[i] - p.lat) <= 0.045 && Math.abs(d.lng[i] - p.lng) <= 0.045) lines.set(d.town[i], (lines.get(d.town[i]) ?? 0) + 1)
  const votes = new Map<string, [name: string, n: number]>()
  for (const [town, n] of lines) {
    const name = (d.towns[town] ?? '').split(',')[0].trim()
    if (!/^\p{Lu}\p{Ll}/u.test(name)) continue
    const k = plainOf(name)
    votes.set(k, [votes.get(k)?.[0] ?? name, (votes.get(k)?.[1] ?? 0) + n])
  }
  const best = [...votes.values()].sort((a, b) => b[1] - a[1])[0]
  return best && best[1] >= 5 ? best[0] : ''
}

export const searchDirectory = async (query: string, near: Point | null) => gently(finding(await loadSoon(near), query, near, 6, false))
export const searchWithArea = async (query: string, near: Point | null) => {
  const there = areaSaid(wordsOf(query), near)
  return gently(finding(await loadSoon(near, ...(there ? looksIn(there.area).slice(0, 3) : [])), query, near, 6, true))
}
/** What a person typed: sure answers first, then those that fit the name and the area. */
export const withArea = async (sure: Candidate[], query: string, near: Point | null) => {
  const more = await searchWithArea(query, near).catch(() => [])
  // Room is kept for what is in the town that was named.
  return [...(saysElsewhere(query, near) ? sure.slice(0, 3) : sure), ...more.filter((m) => !sure.some((s) => s.lat === m.lat && s.lng === m.lng))].slice(0, 6)
}

/** Whether what somebody typed names an area far from them. Names near home are only half an answer then. */
export const saysElsewhere = (query: string, near: Point | null) => areaSaid(wordsOf(query), near) !== null

/** Free search used when there is no sheet: the directory, then OpenStreetMap for streets and places outside it. */
export async function findPlaces(query: string, near: Point | null): Promise<Candidate[]> {
  const own = await searchDirectory(query, near).catch(() => [])
  // Three shops near home that are called "Nasi Kandar Penang" are no answer to somebody who looks for one there.
  if (own.length >= 3 && !saysElsewhere(query, near)) return own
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
    const from = at(d, i)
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
    if (i % 100 === 0) yield
  }
  return x
}
const index = (d: Directory): Index => (squashed?.of === d && squashed.upto === d.names.length ? squashed : atOnce(indexing(d)))
/** The same in small steps, so that a phone keeps answering to a finger. For before several posts are read in a row. */
export async function indexGently(d: Directory) {
  if (squashed?.of !== d || squashed.upto !== d.names.length) await gently(indexing(d))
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
