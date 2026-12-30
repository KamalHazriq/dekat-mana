import { foodLabel, foodOf, isFoodPlace, saysFood } from './foods'
import { distance, isPoint, type Point } from './geo'
import { cleanDay, readDays } from './visits'

export type Category = 'food' | 'cafe' | 'activity' | 'date' | 'travel'
export type Confidence = 'high' | 'medium' | 'low' | 'none'
export type Kind = 'food' | 'activity'

/** How it was for somebody else who uses the same list. */
export interface Visitor {
  name: string
  visited: boolean
  visitedAt: string
  stars: number
  review: string
}

export interface Place {
  /** First id is the row shown. The rest are rows for the same shop, saved twice under different spellings. */
  ids: string[]
  name: string
  category: Category
  area: string
  city: string
  cuisine: string
  price: string
  lat: number | null
  lng: number | null
  address: string
  confidence: Confidence
  /** What Google Maps called the match, which is how a wrong match is spotted. */
  matchedName: string
  placeId: string
  googleRating: number | null
  googleReviews: number | null
  type: string
  visited: boolean
  visitedAt: string
  /** Days of the visits before that one, newest first. */
  earlier: string[]
  /** The person's own rating, 1 to 5, or 0. */
  stars: number
  /** What the person wrote about it after going. */
  review: string
  /** The day they mean to go, or ''. */
  planAt: string
  link: string
  notes: string
  /** Opening hours as they stand in the sheet, or ''. */
  hours: string
  /** An idea that can be done in many places, said by hand, so it is not asked about again. */
  anywhere: boolean
  others: Visitor[]
  addedInApp: boolean
  /** A public picture of the place, only in the sample list. */
  picture: string
  picturePage: string
}

export type Cell = string | number | boolean | null | undefined

const CATEGORIES: Category[] = ['food', 'cafe', 'activity', 'date', 'travel']

/** Cafes are food; date ideas are activities. Travel ideas count as activities too. */
export function kindOf(p: Pick<Place, 'category'>): Kind {
  return p.category === 'food' || p.category === 'cafe' ? 'food' : 'activity'
}

export function hasLocation(p: Place): p is Place & Point {
  return p.lat !== null && p.lng !== null
}

const str = (v: Cell): string => (v === null || v === undefined ? '' : String(v).trim())
const num = (v: Cell): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const s = str(v)
  if (s === '') return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const https = (s: string) => (/^https:\/\//i.test(s) ? s : '')

const KEEP_UPPER = new Set(['KL', 'KLCC', 'PLSC', 'SS', 'USJ', 'TTDI', 'IOI', 'BBCC', 'TRX', 'DIY', 'VR', 'PJ', 'BBQ', 'UK'])

/** Typed in capitals throughout. Short names like "KLXG" are left alone, and so is a lower-case price. */
function isShouted(name: string): boolean {
  const letters = name.replace(/\brm\s?\d/gi, '').replace(/[^A-Za-z]/g, '')
  return letters.length > 8 && letters === letters.toUpperCase()
}

/**
 * Some names were typed as adverts: "KAYAK TASIK TITIWANGSA – RM15".
 * The price moves out of the name, and all-capitals becomes title case.
 */
export function tidyName(raw: string): { name: string; price: string } {
  let name = raw.replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/[\s,;/|–—-]+$/, '').trim()
  let price = ''
  const shouted = isShouted(name)
  const cut =
    name.match(/^(.{3,}?)\s*[–—,-]\s*((?:(?:weekday|adult|from)\s+)?RM\s?\d.*|FREE)$/i) ??
    // In an all-capitals advert, anything with a number after the dash is the price.
    (shouted ? name.match(/^(.{3,}?)\s*(?:[–—]|-\s)\s*((?=.*\d).+)$/) : null)
  if (cut) {
    name = cut[1].trim()
    price = cut[2]
      .toLowerCase()
      .replace(/\brm\s?(?=\d)/g, 'RM')
      .replace(/\bfrom(?=\d)/g, 'from ')
      .trim()
    price = price.charAt(0).toUpperCase() + price.slice(1)
  }
  if (shouted) {
    name = name
      .split(' ')
      .map((w) => {
        const bare = w.replace(/[^A-Z]/g, '')
        if (KEEP_UPPER.has(bare)) return w
        return w.toLowerCase().replace(/(^|[^a-z'’])([a-z])/g, (_, a, b) => a + b.toUpperCase())
      })
      .join(' ')
  }
  return { name: name || raw.trim(), price }
}

/** "38.0" and "50-60" are ringgit. */
function money(s: string): string {
  const t = s.replace(/\.0+\b/g, '')
  return /^\d+(\s*-\s*\d+)?$/.test(t) ? `RM${t}` : t
}

/** What belongs to one person: their visits, their stars and their words. Everything else is shared. */
export const PERSONAL = ['visited', 'visited_at', 'rating', 'review', 'earlier_visits'] as const
type Own = Partial<Record<(typeof PERSONAL)[number], Cell>>

/** The column that keeps what other people on the list thought: {"Aina":{"visited":true,"rating":4}}. */
export function readPeople(cell: Cell): Record<string, Own> {
  try {
    const all: unknown = JSON.parse(str(cell) || '{}')
    return all && typeof all === 'object' && !Array.isArray(all) ? (all as Record<string, Own>) : {}
  } catch {
    return {}
  }
}

const isTrue = (v: Cell) => str(v).toLowerCase() === 'true'
const starsOf = (v: Cell) => Math.max(0, Math.min(5, Math.round(num(v) ?? 0)))

/** Whose list this is on this phone. The sheet's owner has the ordinary columns; `who` names anyone else. */
export interface Reader {
  who?: string
  owner?: string
}

/** Turns the sheet's rows into places. Columns are found by heading, so they can be moved or added to. */
export function parseSheet(values: Cell[][], { who = '', owner = '' }: Reader = {}): Place[] {
  if (values.length === 0) return []
  const head = values[0].map((h) => str(h).toLowerCase())
  if (!head.includes('id') || !head.includes('name')) {
    throw new Error('The sheet tab needs "id" and "name" headings in its first row.')
  }
  const col = new Map(head.map((h, i) => [h, i]))
  const out: Place[] = []
  for (const row of values.slice(1)) {
    const get = (name: string): Cell => {
      const i = col.get(name)
      return i === undefined ? '' : row[i]
    }
    const id = str(get('id'))
    const rawName = str(get('name'))
    if (!id || !rawName || str(get('hidden')).toLowerCase() === 'true') continue
    const lat = num(get('lat'))
    const lng = num(get('lng'))
    const located = isPoint(lat, lng)
    const tidy = tidyName(rawName)
    const category = str(get('category')).toLowerCase() as Category
    const confidence = str(get('geo_confidence')).toLowerCase()
    const cuisine = str(get('cuisine'))
    const link = str(get('source_link'))
    const people = readPeople(get('people'))
    const type = str(get('primary_type'))
    const eats = category === 'food' || category === 'cafe'
    // Google was not sure, and what it found is no place to eat.
    const wrong = confidence === 'low' || (confidence === 'medium' && eats && type !== '' && !saysFood(type))
    const inColumns: Own = Object.fromEntries(PERSONAL.map((k) => [k, get(k)]))
    const mine = who ? (Object.hasOwn(people, who) ? people[who] : {}) : inColumns
    const others = [...(who ? [[owner || 'The owner', inColumns] as const] : []), ...Object.entries(people).filter(([n]) => n !== who)]
      .map(([n, o]): Visitor => ({ name: n, visited: isTrue(o?.visited), visitedAt: cleanDay(str(o?.visited_at)), stars: starsOf(o?.rating), review: str(o?.review) }))
      .filter((o) => o.visited || o.stars > 0)
    const visitedAt = cleanDay(str(mine.visited_at))
    out.push({
      ids: [id],
      name: tidy.name,
      category: CATEGORIES.includes(category) ? category : 'activity',
      area: str(get('area')),
      city: str(get('city')),
      // A time typed into the cuisine column ("02:00:00") is not a cuisine.
      cuisine: /\d/.test(cuisine) ? '' : cuisine,
      price: money(str(get('price_raw'))) || tidy.price || str(get('price_band')),
      lat: located ? lat : null,
      lng: located ? lng : null,
      address: str(get('address')),
      confidence: !located
        ? 'none'
        : wrong
          ? 'low'
          : confidence === 'medium'
            ? 'medium'
            : 'high',
      matchedName: str(get('google_name')),
      placeId: str(get('place_id')),
      googleRating: num(get('google_rating')),
      googleReviews: num(get('google_reviews')),
      type,
      visited: isTrue(mine.visited),
      visitedAt,
      earlier: readDays(str(mine.earlier_visits)).filter((d) => d !== visitedAt),
      stars: starsOf(mine.rating),
      review: str(mine.review),
      planAt: isTrue(mine.visited) ? '' : cleanDay(str(get('plan_at'))),
      link: https(link),
      notes: str(get('notes')),
      hours: str(get('hours')),
      anywhere: !located && confidence === 'anywhere',
      others,
      addedInApp: str(get('source_tabs')) === 'App',
      picture: https(str(get('picture'))),
      picturePage: https(str(get('picture_page'))),
    })
  }
  return mergeSameShop(out)
}

/**
 * The same shop saved twice ("Senja Cafe", "Senja Kafe") matches one Google
 * place, so it shows once. Doubtful matches are never merged: those are often
 * different things that landed on the same wrong pin.
 */
export function mergeSameShop(places: Place[]): Place[] {
  const byPlace = new Map<string, Place>()
  const out: Place[] = []
  for (const p of places) {
    const key = p.placeId && p.confidence !== 'low' ? p.placeId : ''
    const first = key ? byPlace.get(key) : undefined
    if (!first) {
      const copy = { ...p, ids: [...p.ids] }
      if (key) byPlace.set(key, copy)
      out.push(copy)
      continue
    }
    first.ids.push(...p.ids)
    first.visited ||= p.visited
    const days = readDays([first.visitedAt, p.visitedAt, ...first.earlier, ...p.earlier].join())
    first.visitedAt = days[0] ?? ''
    first.earlier = days.slice(1)
    first.stars ||= p.stars
    first.review ||= p.review
    first.planAt = first.visited ? '' : first.planAt || p.planAt
    first.link ||= p.link
    first.notes ||= p.notes
    first.price ||= p.price
    first.hours ||= p.hours
    first.others = [...first.others, ...p.others.filter((o) => !first.others.some((f) => f.name === o.name))]
  }
  return out
}

export interface Near {
  place: Place & Point
  metres: number
}

export function nearestFirst(places: Place[], from: Point): Near[] {
  return places
    .filter(hasLocation)
    .map((place) => ({ place, metres: distance(from, place) }))
    .sort((a, b) => a.metres - b.metres)
}

export const fold = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").toLowerCase()

/** Everything about a place that a search looks in, put together once. */
const hays = new WeakMap<Place, string>()
export function matches(p: Place, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  let hay = hays.get(p)
  if (hay === undefined) {
    const kind = foodOf(p)
    hay = fold([p.name, kind && foodLabel(kind), p.matchedName, p.area, p.city, p.cuisine, p.type, p.notes, p.review, p.address].join(' '))
    hays.set(p, hay)
  }
  return words.every((w) => hay!.includes(w))
}

/** The same shop already in the list, by name or by Google's id for it. */
export function findDuplicate(places: Place[], name: string, placeId: string): Place | undefined {
  const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]/gu, '')
  const wanted = plain(name)
  return places.find(
    (p) => (placeId !== '' && p.placeId === placeId) || (wanted.length > 2 && (plain(p.name) === wanted || plain(p.matchedName) === wanted)),
  )
}

export interface Area extends Point {
  name: string
  count: number
}

/** Areas already in the list, placed at the middle of their places. Used when GPS is off. */
export function areasOf(places: Place[]): Area[] {
  const groups = new Map<string, { name: string; pts: Point[] }>()
  for (const p of places) {
    if (!hasLocation(p) || p.confidence === 'low') continue
    // "Seksyen 3" exists in both Shah Alam and Bangi, so the town is part of the name.
    const name = withTown(p.area, p.city)
    if (!name) continue
    const g = groups.get(fold(name)) ?? { name, pts: [] }
    g.pts.push(p)
    groups.set(fold(name), g)
  }
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  return [...groups.values()]
    .map(({ name, pts }) => ({
      name,
      count: pts.length,
      lat: median(pts.map((p) => p.lat)),
      lng: median(pts.map((p) => p.lng)),
    }))
    // The ones with the most to do come first. A name is found by typing it.
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

function withTown(area: string, city: string): string {
  if (!area) return city
  if (!city || city === 'Selangor') return area
  return /^(seksyen|section)\b/i.test(area) ? `${area}, ${city}` : area
}

/** "Bowling" is an idea and "Wangsa Bowl" is where it is done, so the second is worth saying. */
const venue = (p: Place) => {
  if (p.category !== 'date' || !p.matchedName || p.confidence !== 'high') return ''
  const [a, b] = [p.name, p.matchedName].map((s) => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim())
  return a.includes(b) || (a.includes(' ') && b.startsWith(a)) ? '' : p.matchedName
}

/** The map found some other place for it, so the rating, the kind and the address are that place's and not this one's. */
export const astray = (p: Place) => p.confidence === 'low' && p.matchedName !== ''

/** What to show under the name: the most specific thing known, never a repeat of the name. */
export function describe(p: Place): string {
  // "Restaurant" says less than "Japanese", and for a cafe its own word is better.
  const kind = foodOf(p)
  const what = p.cuisine && p.cuisine !== 'Coffee' ? p.cuisine : (kind && kind !== 'coffee' && foodLabel(kind)) || (astray(p) || (isFoodPlace(p) && !saysFood(p.type)) ? '' : p.type) || LABEL[p.category]
  const where = p.area || p.city || (astray(p) ? '' : areaFromAddress(p.address))
  return [venue(p) || what, where].filter(Boolean).join(', ')
}

export const LABEL: Record<Category, string> = {
  food: 'Food',
  cafe: 'Cafe',
  activity: 'Activity',
  date: 'Date idea',
  travel: 'Travel idea',
}

/** "…, Bandar Sunway, 46150 Petaling Jaya, Selangor" gives "Petaling Jaya". */
export function areaFromAddress(address: string): string {
  const m = address.match(/\b\d{5}\s+([^,\d][^,]*)/)
  return m ? m[1].trim() : ''
}

const PREFIX: Record<Category, string> = {
  food: 'fo', cafe: 'ca', activity: 'ac', date: 'da', travel: 'tr',
}

/** The same words always give the same id, so two phones that read the same link write the same row. */
export function idFrom(category: Category, words: string): string {
  let h = 0x811c9dc5
  for (const c of new TextEncoder().encode(words)) h = Math.imul(h ^ c, 0x01000193) >>> 0
  // One more round, or words that differ only at the end give ids that differ only a little.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = (h ^ (h >>> 13)) >>> 0
  return `${PREFIX[category]}-${h.toString(16).padStart(8, '0')}`
}

export function newId(category: Category): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return `${PREFIX[category]}-${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}
