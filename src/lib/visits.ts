import type { Place } from './places'

/**
 * What a clock in Malaysia shows, for the usual getHours and getDay. Doors open and roads fill by that clock, also when the phone
 * is in another country. Malaysia has one time zone and no summer time. A visit keeps the day where the phone is.
 */
export function there(at = new Date()): Date {
  const d = new Date(at.getTime() + 8 * 3_600_000)
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds())
}

/** So many minutes later on that clock. Adding them to the time itself would follow the phone's own summer time. */
export function plus(at: Date, minutes: number): Date {
  const d = new Date(at)
  d.setMinutes(d.getMinutes() + Math.round(minutes))
  return d
}

/** Days are kept the way the sheet keeps them, 2026-12-26, and mean the day where the phone is. */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function daysAgo(n: number, now = new Date()): string {
  return dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n))
}

/** Reads 2026-12-26, and 26/12/2026 as it is typed by hand here. */
export function parseDay(text: string): Date | null {
  const a = text.match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})/)
  const b = a ? null : text.match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\s*$/)
  const [y, m, d] = a ? [+a[1], +a[2], +a[3]] : b ? [+b[3] + (b[3].length === 2 ? 2000 : 0), +b[2], +b[1]] : [0, 0, 0]
  const out = new Date(y, m - 1, d)
  return y > 1999 && out.getMonth() === m - 1 && out.getDate() === d ? out : null
}

export const cleanDay = (text: string): string => {
  const d = parseDay(text)
  return d ? dayKey(d) : ''
}

/** A list of days in one cell. Each once, newest first. */
export const readDays = (text: string): string[] => [...new Set(text.split(/[,;\n]/).map(cleanDay).filter(Boolean))].sort().reverse()

/** One more visit. The latest day stays where it always was, and the others are kept beside it. */
export function visitAgain(p: Pick<Place, 'visitedAt' | 'earlier'>, day: string): { visited_at: string; earlier_visits: string } {
  const [latest = '', ...rest] = readDays([day, p.visitedAt, ...p.earlier].join())
  return { visited_at: latest, earlier_visits: rest.join(', ') }
}

/** "Before that, on 16 November and on 3 August." */
export function sayEarlier(days: string[], now = new Date()): string {
  if (!days.length) return ''
  const said = days.slice(0, 2).map((d) => sayDay(d, now))
  const more = days.length - said.length
  if (more) said.push(`${more} more ${more === 1 ? 'time' : 'times'}`)
  return `Before that, ${said.length > 1 ? `${said.slice(0, -1).join(', ')} and ${said.at(-1)}` : said[0]}`
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const shortMonth = (d: Date) => MONTHS[d.getMonth()].slice(0, 3)

const apart = (d: Date, now: Date) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000)

/** "today", "yesterday", "on Saturday", "on 2 January", "on 2 January 2025". */
export function sayDay(text: string, now = new Date()): string {
  const d = parseDay(text)
  if (!d) return ''
  const n = apart(d, now)
  if (n === 0) return 'today'
  if (n === -1) return 'yesterday'
  if (n === 1) return 'tomorrow'
  if (n > 1 && n < 7) return `on ${DAYS[d.getDay()]}`
  return `on ${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() || Math.abs(n) < 180 ? '' : ` ${d.getFullYear()}`}`
}

/** What is trending is only "now" for about six weeks. After that it is said by its month. */
export function trendedIn(at: number, now = Date.now()): string {
  const days = (now - at) / 86_400_000
  if (days < 45) return ''
  const d = new Date(at)
  return `Trending in ${MONTHS[d.getMonth()]}${days > 300 ? ` ${d.getFullYear()}` : ''}`
}

/** The last day of something that ends: "today", "4 January", or the words as they came when they are not a date. */
export function sayUntil(text: string, now = there()): string {
  const d = parseDay(text)
  if (!d) return text
  const n = apart(d, now)
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `${d.getDate()} ${MONTHS[d.getMonth()]}${n > 0 && n < 300 ? '' : ` ${d.getFullYear()}`}`
}

/** Whether it ended before today. Words that are not a date have not ended. */
export const isOver = (text: string, now = there()): boolean => {
  const d = parseDay(text)
  return d !== null && apart(d, now) < 0
}

/** Today, tomorrow and the coming weekend, for choosing a day to go. */
export function soon(now = there()): { label: string; day: string }[] {
  const at = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n)
  const out = [{ label: 'Today', day: dayKey(now) }, { label: 'Tomorrow', day: dayKey(at(1)) }]
  for (let n = 2; n < 9; n++) {
    const d = at(n)
    if (d.getDay() === 6 || d.getDay() === 0) out.push({ label: DAYS[d.getDay()], day: dayKey(d) })
  }
  return out.slice(0, 4)
}

export interface Month {
  label: string
  places: Place[]
}

/** The diary: newest first, under its month. Visits with no day come last. */
export function byMonth(places: Place[]): Month[] {
  const dated = places
    .map((p) => ({ p, d: parseDay(p.visitedAt) }))
    .sort((a, b) => (b.d?.getTime() ?? 0) - (a.d?.getTime() ?? 0) || a.p.name.localeCompare(b.p.name))
  const out = new Map<string, Place[]>()
  for (const { p, d } of dated) {
    const label = d ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : 'No date'
    out.set(label, [...(out.get(label) ?? []), p])
  }
  return [...out].map(([label, places]) => ({ label, places }))
}

const KIND_WORDS: Record<string, string> = { food: 'food', cafe: 'cafes', activity: 'activities', date: 'dates', travel: 'dates' }

/** One line about what somebody likes, once there are enough stars to say it. */
export function taste(places: Place[]): string {
  const rated = places.filter((p) => p.stars > 0)
  if (rated.length < 5) return ''
  const mean = (list: Place[]) => list.reduce((t, p) => t + p.stars, 0) / list.length
  const kinds = new Map<string, Place[]>()
  for (const p of rated) {
    const k = KIND_WORDS[p.category]
    kinds.set(k, [...(kinds.get(k) ?? []), p])
  }
  const [first, second] = [...kinds].filter(([, l]) => l.length >= 3).map(([k, l]) => ({ k, m: mean(l) })).sort((a, b) => b.m - a.m)
  return first && second && first.m - second.m >= 0.2 ? `You like ${first.k} best` : `${rated.length} rated, ${mean(rated).toFixed(1)} on average`
}

export const WORDS = ['', 'Not for me', 'It was okay', 'Good', 'Really good', 'One of the best']

/** The favourites: best first, under the words for their stars. Those with none come last. */
export function byStars(places: Place[]): Month[] {
  const newest = [...places].sort((a, b) => b.visitedAt.localeCompare(a.visitedAt) || a.name.localeCompare(b.name))
  return [5, 4, 3, 2, 1, 0].map((n) => ({ label: WORDS[n] || 'Not rated yet', places: newest.filter((p) => p.stars === n) })).filter((g) => g.places.length)
}
