import { distance, type Point } from '../lib/geo'
import { sameName } from '../lib/match'
import { load, save } from '../lib/device'
import { fold, newId, type Category, type Place } from '../lib/places'
import { MONTHS, parseDay } from '../lib/visits'
import { BackendError, type Backend, type Candidate, type NewRow } from './backend'
import { searchDirectory } from './directory'

/** A place that is not on the list: one people are talking about, or one that was searched for. */
export interface Find extends Place {
  /** Why it is worth a look. Empty for a search result. */
  why: string
  /** What to order or do there. */
  get: string
  until: string
  source: string
  sourceTitle: string
  /** From an earlier look, so it stands below the new ones. */
  before: boolean
}

export type Topic = 'food' | 'cafe' | 'activity' | 'date'
export const TOPICS: Topic[] = ['food', 'cafe', 'activity', 'date']

/** One place as the sheet's script sends it. */
export interface RawFind {
  name: string
  area: string
  city: string
  what: string
  why: string
  get: string
  price: string
  until: string
  source: string
  title: string
  lat?: number
  lng?: number
  address?: string
  placeId?: string
  /** A shop found by its name, not only its area. */
  exact?: boolean
  /** When it was found, once a newer look has come. */
  at?: number
}

export interface Look {
  topic: Topic
  area: string
  at: number
  places: RawFind[]
  /** For a list that comes with the app: the middle of where it is for. */
  middle?: Point
  /** Sights that are worth a trip at any time. Nobody says that people talk about them now, and the page must not either. */
  sights?: boolean
  /** What earlier looks found, newest first. */
  before?: RawFind[]
}

export type Reply = { state: 'off' } | { state: 'busy' } | { state: 'none' } | ({ state: 'done' } & Look)

export const blank: Place = {
  ids: [''], name: '', category: 'food', area: '', city: '', cuisine: '', price: '', lat: null, lng: null, address: '', confidence: 'none', matchedName: '', placeId: '',
  googleRating: null, googleReviews: null, type: '', visited: false, visitedAt: '', earlier: [], stars: 0, review: '', planAt: '', link: '', notes: '', hours: '', anywhere: false, others: [], addedInApp: false, picture: '', picturePage: '',
}
const isFood = (c: Category) => c === 'food' || c === 'cafe'
const slug = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')

/** The id says what it is, so the same find keeps its picture and its place in the pile. */
export const isFind = (p: Place): p is Find => p.ids[0].startsWith('find:')

export function toFind(raw: RawFind, topic: Topic, before = false): Find {
  const located = typeof raw.lat === 'number' && typeof raw.lng === 'number'
  return {
    ...blank, ids: [`find:${slug(`${raw.name} ${raw.area || raw.city}`)}`], name: raw.name, category: topic, area: raw.area, city: raw.city,
    ...(isFood(topic) ? { cuisine: raw.what } : { type: raw.what }),
    price: raw.price, lat: located ? raw.lat! : null, lng: located ? raw.lng! : null, address: raw.address ?? '', placeId: raw.placeId ?? '',
    confidence: !located ? 'none' : raw.exact ? 'high' : 'low',
    why: raw.why, get: raw.get, until: raw.until, source: raw.source, sourceTitle: raw.title, before,
  }
}

export function fromCandidate(c: Candidate, fallback: string): Find {
  const category = c.category ?? 'food'
  return {
    ...blank, ids: [`find:${slug(`${c.name || fallback} ${c.lat.toFixed(4)} ${c.lng.toFixed(4)}`)}`], name: c.name || fallback, category, area: c.area, city: c.city, lat: c.lat, lng: c.lng,
    address: c.address, placeId: c.placeId, matchedName: c.name, confidence: c.exact ? 'high' : 'medium', why: '', get: '', until: '', source: '', sourceTitle: '', before: false,
  }
}

/** Notes are read long after, so a date in them carries its year. */
const fullDay = (text: string) => {
  const d = parseDay(text)
  return d ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : text
}

/** The row a find becomes on the list. Why it was saved goes into the notes, with where that was read. */
export function rowOf(f: Find): NewRow {
  const notes = [f.why, f.get && `Try: ${f.get}`, f.until && `Until ${fullDay(f.until)}`].filter(Boolean).join('\n')
  return {
    id: newId(f.category), name: f.name, category: f.category, area: f.area, city: f.city, notes, source_link: f.source, visited: false, price_raw: f.price,
    ...(isFood(f.category) ? { cuisine: f.cuisine } : { primary_type: f.type }),
    ...(f.lat !== null && f.lng !== null
      ? { lat: f.lat, lng: f.lng, address: f.address, google_name: f.matchedName || f.name, place_id: f.placeId, geo_confidence: f.confidence }
      : { lat: '' as const, lng: '' as const, geo_confidence: 'skipped' }),
  }
}

// ---------------------------------------------------------------- what is trending

type Shelf = Partial<Record<Topic, Look>>
export const keptLooks = (): Shelf => load<Shelf>('looks', {})
export const keepLook = (l: Look) => save('looks', { ...keptLooks(), [l.topic]: { ...l, before: earlierFinds(l, [keptLooks()[l.topic]]) } })

/** Nothing trends for longer than this. */
const STALE = 90 * 86_400_000

/** What the looks before this one found and it did not, so a new look adds to the page and takes nothing away. */
export function earlierFinds(now: Look, looks: (Look | undefined)[]): RawFind[] {
  const key = (p: RawFind) => slug(p.name)
  const seen = new Set(now.places.map(key))
  return looks
    .flatMap((l) => (l ? [...l.places.map((p) => ({ ...p, at: l.at })), ...(l.before ?? [])] : []))
    .filter((p) => now.at - (p.at ?? 0) < STALE && !seen.has(key(p)) && seen.add(key(p)))
    .slice(0, 40)
}

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

/**
 * Asks for a new look. It can take a minute or two, and a phone that sleeps loses the
 * connection, so after a lost one the sheet is asked whether the answer is ready.
 */
export async function lookFor(backend: Backend, topic: Topic, area: string, again: boolean | 'resume', pause = 5_000): Promise<Look | 'off' | 'none'> {
  if (!backend.trending) return 'off'
  // Coming back to a look that was already paid for only asks how it went.
  let ask: { again?: boolean; peek?: boolean } = again === 'resume' ? { peek: true } : { again }
  let lost = 0
  for (const start = Date.now(); Date.now() - start < 330_000; ) {
    try {
      const got = await backend.trending(topic, area, ask)
      if (got.state === 'off') return 'off'
      if (got.state === 'done') return { topic: got.topic, area: got.area, at: got.at, places: got.places }
      // The first request never arrived, so nothing was started.
      if (got.state === 'none') {
        if (again === 'resume') return 'none'
        if (lost > 2) break
        ask = { again }
        lost++
        continue
      }
    } catch (e) {
      // A script from before this existed.
      if (e instanceof BackendError && e.code === 'bad_request') return 'off'
      if (!(e instanceof BackendError) || e.code !== 'offline') throw e
      if (++lost > 12) throw e
    }
    ask = { peek: true }
    await wait(pause)
  }
  throw new BackendError('no_trends', 'Claude is taking too long. Try again in a moment.', false)
}

/** Finds where each place is: the shop itself, or failing that the middle of its area. */
export async function locateFinds(raw: RawFind[], backend: Backend, near: Point | null): Promise<RawFind[]> {
  const areas = new Map<string, Promise<Candidate | undefined>>()
  const ask = (q: string) => backend.lookup?.(q, near).catch(() => [] as Candidate[]) ?? Promise.resolve([] as Candidate[])
  const out = [...raw]
  const todo = raw.map((_, i) => i).filter((i) => typeof raw[i].lat !== 'number')
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      for (let i = todo.shift(); i !== undefined; i = todo.shift()) {
        const p = raw[i]
        const where = [p.area, p.city].filter(Boolean).join(', ')
        const middle = areas.get(where) ?? ask(where).then((c) => c[0])
        if (where) areas.set(where, middle)
        const [own, full, mid] = await Promise.all([searchDirectory(p.name, near).catch(() => []), ask([p.name, where].filter(Boolean).join(', ')), where ? middle : undefined])
        const same = [...full, ...own].filter((c) => c.name && sameName(c.name, p.name))
        // A chain has many branches. The one in the named area is meant.
        const hit = mid ? same.sort((a, b) => distance(a, mid) - distance(b, mid)).find((c) => distance(c, mid) < 6_000) : same[0]
        const at = hit ?? mid
        if (at) out[i] = { ...p, lat: at.lat, lng: at.lng, address: hit?.address ?? '', placeId: hit?.placeId ?? '', exact: Boolean(hit) }
      }
    }),
  )
  return out
}
