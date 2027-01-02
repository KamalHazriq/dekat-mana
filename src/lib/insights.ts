import { foodLabel, foodOf, type Food } from './foods'
import { bearing, compassWord, distance, walkMinutes, walks, type Point } from './geo'
import { sayTime } from './hours'
import { sortOf, type Sort } from './kinds'
import { astray, hasLocation, type Place } from './places'
import { paceOf, trafficAt, type Pace } from './traffic'
import { parseDay, readDays, shortMonth } from './visits'

/**
 * What the list can say when all of it is looked at together. Everything here is worked out on the phone,
 * from the pins, the usual traffic and the visits. Nothing is asked of anyone.
 */

/** A place as seen from where you are. */
export interface Spot {
  place: Place & Point
  metres: number
  /** Degrees from north. */
  bearing: number
  /** Seconds on an empty road, or null for a walk. */
  clear: number | null
  /** Metres by road, when they are known. */
  road?: number
  /** Nobody has worked out the drive, so it is guessed from the distance. */
  guessed: boolean
  /** How busy the roads are between here and there. Without it, as in the Klang Valley. */
  pace?: Pace
}

/** `known` gives a drive that was worked out, `guess` the seconds for a distance. Both are for an empty road. */
export function spotsFrom(places: Place[], from: Point, rough: boolean, known: (p: Place & Point) => { clear: number; metres: number } | undefined, guess: (metres: number) => number): Spot[] {
  return places.filter(hasLocation).map((place) => {
    const metres = distance(from, place)
    if (walks(metres, rough && metres < 500)) return { place, metres, bearing: bearing(from, place), clear: null, guessed: false }
    const drive = known(place)
    return { place, metres, bearing: bearing(from, place), clear: drive?.clear ?? guess(metres), road: drive?.metres, guessed: !drive, pace: paceOf(from, place) }
  })
}

/** Minutes to get there when leaving at that time, rounded as the list says them. */
export const minutesTo = (s: Spot, when: Date): number => minutesAt([s], when)[0]
/** The same for all of them, in the same order. */
export function minutesAt(spots: Spot[], when: Date): number[] {
  const slow = trafficAt(when)
  return spots.map((s) => (s.clear === null ? walkMinutes(s.metres) : Math.max(1, Math.round(slow(s.clear, s.pace) / 60))))
}

// ---------------------------------------------------------------- the day

/** How many places are in reach when leaving at `at`, which is in minutes after midnight and may run past 1440. */
export interface Moment {
  at: number
  n: number
}
/** The hours people go out in. */
export const OPENS = 6 * 60
export const ENDS = 26 * 60
const STEP = 20
/** Nobody wants to be told that the roads are clear at one in the morning, or at six. */
const LATE = 22.5 * 60
const EARLY = 9 * 60

export const momentOf = (day: Date, at: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, at)
export const inReach = (spots: Spot[], limit: number, when: Date) => minutesAt(spots, when).reduce((n, m) => n + (m <= limit ? 1 : 0), 0)

export function dayCurve(spots: Spot[], limit: number, day: Date, from = OPENS): Moment[] {
  // Traffic only ever adds to a drive, so what is out of reach on an empty road stays out, and a walk is the same all day.
  const drives = spots.filter((s) => s.clear !== null && s.clear < (limit + 1) * 60)
  const walked = spots.filter((s) => s.clear === null && walkMinutes(s.metres) <= limit).length
  const out: Moment[] = []
  for (let at = from; at <= ENDS; at += STEP) out.push({ at, n: walked + inReach(drives, limit, momentOf(day, at)) })
  return out
}

/** What is worth saying about the day: wait for it, go now, or it makes no difference. */
export type Advice =
  | { say: 'wait'; at: number; more: number }
  | { say: 'go'; at: number; fewer: number }
  | { say: 'best'; at: number; n: number; worst: Moment }
  | { say: 'same' }
  | { say: 'none' }

/** `now` is where in the day it is and how many are in reach, or null when the day is another one. */
export function adviceOn(curve: Moment[], now: Moment | null): Advice {
  // At four in the morning the day is still to come, and "go now" is no help.
  if (now && now.at < OPENS) now = null
  const ahead = curve.filter((m) => m.at <= LATE && (now ? m.at > now.at : m.at >= EARLY))
  const most = Math.max(now?.n ?? 0, ...ahead.map((m) => m.n))
  if (most === 0) return { say: 'none' }
  if (!ahead.length) return { say: 'same' }
  // One place more or less is not worth changing a plan for.
  const counts = Math.max(2, Math.ceil(most * 0.1))
  const worst = ahead.reduce((a, b) => (b.n < a.n ? b : a))
  if (!now) {
    const best = ahead.reduce((a, b) => (b.n > a.n ? b : a))
    return best.n - worst.n >= counts ? { say: 'best', at: best.at, n: best.n, worst } : { say: 'same' }
  }
  if (most - now.n >= counts) {
    // The first time that is nearly as good as the best, so nobody waits an hour for one more.
    const soon = ahead.find((m) => m.n - now.n >= Math.max(counts, (most - now.n) * 0.85))!
    return { say: 'wait', at: soon.at, more: soon.n - now.n }
  }
  if (now.n - worst.n >= counts) {
    // The first time that is nearly as bad as the worst, because by then it is too late.
    const soon = ahead.find((m) => now.n - m.n >= Math.max(counts, (now.n - worst.n) * 0.85))!
    return { say: 'go', at: soon.at, fewer: now.n - soon.n }
  }
  return { say: 'same' }
}

/** The same in words. Before the day has begun more is in reach than at any hour to come, so "best" is said of later on. */
export function sayAdvice(a: Advice, limit: number, today: boolean): string {
  switch (a.say) {
    case 'wait': return `Leave at ${sayTime(a.at)} and ${a.more} more come into reach.`
    case 'go': return `Go now. By ${sayTime(a.at)} the roads put ${a.fewer} of these out of reach.`
    case 'best': return `${today ? 'Later today it is best at' : 'Best at'} ${sayTime(a.at)}, with ${a.n} in reach. At ${sayTime(a.worst.at)} it is ${a.worst.n}.`
    default: return today ? `The roads make little difference ${limit <= 10 ? 'this close to you' : 'for the rest of today'}.` : 'The roads make little difference that day.'
  }
}

/** Which side of you most of them are on, when it is plainly one side. */
export function sideOf(spots: Spot[]): string {
  if (spots.length < 6) return ''
  const sides = [0, 45, 90, 135, 180, 225, 270, 315].map((b) => ({ b, n: spots.filter((s) => Math.abs(((s.bearing - b + 540) % 360) - 180) <= 45).length }))
  const best = sides.reduce((a, b) => (b.n > a.n ? b : a))
  return best.n / spots.length >= 0.5 ? compassWord(best.b) : ''
}

// ---------------------------------------------------------------- one trip, several places

export interface Cluster {
  places: (Place & Point)[]
  /** Where that is, or '' when none of them says. */
  area: string
  /** The longest walk between any two of them. */
  walk: number
  /** To the nearest of them. */
  minutes: number
}
const WALKABLE = 600
/** Farther than this is a day out by itself, not an evening. */
const FAR = 75

/** Who stands around whom. A long list has a great many pairs and they do not change with the hour, so it is worked out once. */
const rings = new WeakMap<Spot[], number[][]>()
function ringsOf(spots: Spot[]): number[][] {
  let out = rings.get(spots)
  if (!out) {
    const sure = spots.map((s) => s.place.confidence !== 'low')
    // A degree from north to south is about 111 km, so this leaves out most of them before the real distance is worked out.
    const near = (a: Point, b: Point) => Math.abs(a.lat - b.lat) < 0.006 && Math.abs(a.lng - b.lng) < 0.02 && distance(a, b) <= WALKABLE
    rings.set(spots, (out = spots.map((c, i) => (sure[i] ? spots.flatMap((x, j) => (sure[j] && near(c.place, x.place) ? [j] : [])) : []))))
  }
  return out
}

/** Where several saved places stand close enough to park once. The most for the least driving comes first, and no place is in two of them. */
export function clustersOf(spots: Spot[], when: Date, most = 3): Cluster[] {
  const minutes = minutesAt(spots, when)
  const all = spots.map((s, i) => ({ s, min: minutes[i] }))
  const around = ringsOf(spots)
  const used = new Set<number>()
  const out: Cluster[] = []
  while (out.length < most) {
    let best: { group: number[]; worth: number } | null = null
    for (const [i, ring] of around.entries()) {
      if (used.has(i) || ring.length < 3 || minutes[i] > FAR) continue
      const group = ring.filter((j) => !used.has(j) && minutes[j] <= FAR)
      if (group.length < 3) continue
      const worth = group.length / (1 + Math.min(...group.map((j) => all[j].min)) / 30)
      if (!best || worth > best.worth) best = { group, worth }
    }
    if (!best) break
    best.group.forEach((j) => used.add(j))
    const group = best.group.map((j) => all[j]).sort((a, b) => a.min - b.min || a.s.metres - b.s.metres)
    const places = group.map((x) => x.s.place)
    const across = Math.max(...places.flatMap((a, i) => places.slice(i + 1).map((b) => distance(a, b))))
    out.push({ places, area: commonest(places.map((p) => p.area || p.city)), walk: walkMinutes(across), minutes: group[0].min })
  }
  return out
}

function commonest(words: string[]): string {
  const n = new Map<string, number>()
  for (const w of words) if (w) n.set(w, (n.get(w) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

const MIX: Record<Sort, [one: string, many: string]> = { food: ['to eat at', 'to eat at'], cafe: ['cafe', 'cafes'], activity: ['thing to do', 'things to do'], date: ['date idea', 'date ideas'] }
/** "3 to eat at, 1 cafe". */
export function sayMix(places: Place[]): string {
  return (Object.keys(MIX) as Sort[]).flatMap((k) => {
    const n = places.filter((p) => sortOf(p) === k).length
    return n ? [`${n} ${MIX[k][n === 1 ? 0 : 1]}`] : []
  }).join(', ')
}

// ---------------------------------------------------------------- what is saved, and what is done about it

export interface Habit {
  label: string
  sort: Sort
  food: Food | ''
  saved: number
  been: number
}
const GROUP: Record<Sort, string> = { food: 'Other food', cafe: 'Cafes', activity: 'Activities', date: 'Dates and trips' }

/** Kinds of food that are named after where they come from. */
const FROM: Food[] = ['malay', 'indian', 'chinese', 'japanese', 'korean', 'thai', 'arab', 'western']
/** "Japanese food", "pizza and pasta", "cafes": as it reads in the middle of a sentence. */
export const sayHabit = (h: Habit): string => (h.food && FROM.includes(h.food) ? `${h.label} food` : h.label[0].toLowerCase() + h.label.slice(1))

/** Food by its kind, and everything else by what it is. The most saved first. */
export function habitsOf(places: Place[]): Habit[] {
  const out = new Map<string, Habit>()
  for (const p of places) {
    const sort = sortOf(p)
    const food = sort === 'food' ? foodOf(p) : ''
    const label = food ? foodLabel(food) : GROUP[sort]
    const h = out.get(label) ?? { label, sort, food, saved: 0, been: 0 }
    h.saved++
    if (p.visited) h.been++
    out.set(label, h)
  }
  return [...out.values()].sort((a, b) => b.saved - a.saved || a.label.localeCompare(b.label))
}

// ---------------------------------------------------------------- your stars beside everybody's

export interface Gap {
  place: Place
  mine: number
  google: number
}
/** Where they differ most comes first. A pin on the wrong place has the rating of that place, so it is left out. */
export function starGaps(places: Place[]): Gap[] {
  return places
    .flatMap((place) => (place.visited && place.stars > 0 && place.googleRating !== null && !astray(place) ? [{ place, mine: place.stars, google: place.googleRating }] : []))
    .sort((a, b) => Math.abs(b.mine - b.google) - Math.abs(a.mine - a.google) || a.place.name.localeCompare(b.place.name))
}
export function sayGaps(gaps: Gap[]): string {
  if (gaps.length < 3) return ''
  const mean = gaps.reduce((t, g) => t + g.mine - g.google, 0) / gaps.length
  return mean > 0.25 ? 'You are kinder than Google' : mean < -0.25 ? 'You are harder to please than Google' : 'You and Google mostly agree'
}

// ---------------------------------------------------------------- the last twelve months

export interface MonthCount {
  key: string
  label: string
  n: number
}
/** Every visit counts, not only the latest to each place. */
export function visitMonths(places: Place[], now = new Date(), months = 12): MonthCount[] {
  const n = new Map<string, number>()
  for (const p of places) if (p.visited) for (const d of readDays([p.visitedAt, ...p.earlier].join())) n.set(d.slice(0, 7), (n.get(d.slice(0, 7)) ?? 0) + 1)
  return Array.from({ length: months }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (months - 1 - i), 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    return { key, label: shortMonth(parseDay(`${key}-01`)!), n: n.get(key) ?? 0 }
  })
}
