/**
 * Opening hours. They are kept in the short form OpenStreetMap uses,
 * "Mo-Fr 10:00-22:00; Sa,Su 09:00-23:00; We off", because a person can read it
 * in the sheet. What people type and what captions say is turned into that.
 */

import { there } from './visits'

const DAY = 1440
const WEEK = 7 * DAY
const CODES = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Open from one minute to another, counted from midnight on Sunday. The end can run past midnight. */
export type Span = [from: number, to: number]

const DAYS_RE = /(?:Su|Mo|Tu|We|Th|Fr|Sa|PH)(?:\s*-\s*(?:Su|Mo|Tu|We|Th|Fr|Sa))?/
const RULE = new RegExp(`^(?:(${DAYS_RE.source}(?:\\s*,\\s*${DAYS_RE.source})*)\\s*:?\\s*)?(off|closed|24/7|open|\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2}\\+?(?:\\s*,\\s*\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2}\\+?)*)$`, 'i')

function daysIn(text: string | undefined): number[] {
  if (!text) return [0, 1, 2, 3, 4, 5, 6]
  const out = new Set<number>()
  for (const part of text.split(',')) {
    const [a, b] = part.split('-').map((s) => CODES.findIndex((c) => c.toLowerCase() === s.trim().toLowerCase()))
    // Public holidays are not known here, so what is said about them is left out.
    if (a < 0) continue
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d)
      if (b === undefined || b < 0 || d === b) break
    }
  }
  return [...out]
}

/** What was read before. Many places keep the same hours, and the day on Insights asks about all of them again at every step. */
const read = new Map<string, readonly Span[] | null>()

/** The week as stretches of time, or null when it cannot be read for certain. */
export function readHours(text: string): readonly Span[] | null {
  let week = read.get(text)
  if (week === undefined) {
    // Somebody typing makes a new one with each letter.
    if (read.size > 2000) read.clear()
    read.set(text, (week = parse(text)))
  }
  return week
}
function parse(text: string): Span[] | null {
  const t = text.trim().replace(/[–—]/g, '-')
  if (!t || t.length > 300) return null
  const week: Span[][] = [[], [], [], [], [], [], []]
  let any = false
  // A comma starts a new rule only when a day follows a time: "Mo-Th 10:00-22:00, Fr 10:00-23:00".
  for (const raw of t.split(/;|,(?=\s*(?:Su|Mo|Tu|We|Th|Fr|Sa)\b)(?<=\d,)/i)) {
    const rule = raw.trim()
    if (!rule) continue
    if (/^PH\b/i.test(rule) && !/^PH\s*,/i.test(rule)) continue
    const m = rule.match(RULE)
    if (!m) return null
    const days = daysIn(m[1])
    const spans: Span[] = []
    if (/^(24\/7|open)$/i.test(m[2])) spans.push([0, DAY])
    else if (!/^(off|closed)$/i.test(m[2])) {
      for (const r of m[2].split(',')) {
        const [h1, m1, h2, m2] = r.match(/\d+/g)!.map(Number)
        if (h1 > 24 || h2 > 30 || m1 > 59 || m2 > 59) return null
        const from = h1 * 60 + m1
        let to = h2 * 60 + m2
        if (to <= from) to += DAY
        spans.push([from, to])
      }
    }
    any = true
    // A later rule about the same day takes its place.
    for (const d of days) week[d] = spans.map(([a, b]) => [d * DAY + a, d * DAY + b])
  }
  return any ? week.flat() : null
}

export interface Door {
  open: boolean
  /** Minutes until that changes. Null when it never does. */
  left: number | null
}

export function doorAt(spans: readonly Span[], now = there()): Door {
  const at = now.getDay() * DAY + now.getHours() * 60 + now.getMinutes()
  let end = -1
  // Stretches that touch are one: a place open round the clock has seven of them.
  for (let hop = 0, m = at; hop < 9; hop++) {
    const s = spans.flatMap(([a, b]): Span[] => [[a, b], [a - WEEK, b - WEEK], [a + WEEK, b + WEEK]]).filter(([a, b]) => a <= m && b > m)
    if (!s.length) break
    end = m = Math.max(...s.map(([, b]) => b))
  }
  if (end >= 0) return { open: true, left: end - at >= WEEK ? null : end - at }
  const next = Math.min(...spans.map(([a]) => (a - at + WEEK) % WEEK))
  return { open: false, left: Number.isFinite(next) ? next : null }
}

/** Whether it is open at a time. Null when its hours cannot be read. */
export function openAt(hours: string, at: Date): boolean | null {
  const spans = readHours(hours)
  return spans && doorAt(spans, at).open
}

/** 1320 is "10 pm", 630 is "10:30 am". */
export function sayTime(minute: number): string {
  const m = ((Math.round(minute) % DAY) + DAY) % DAY
  if (m === 0) return 'midnight'
  if (m === 720) return 'noon'
  const h = Math.floor(m / 60)
  return `${h % 12 || 12}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`
}

export interface Sign {
  state: 'open' | 'soon' | 'closed'
  text: string
}

/** What to say about the door. `away` is how many minutes it takes to get there, because that is when it matters. */
export function signOf(hours: string, away = 0, now = there()): Sign | null {
  const spans = readHours(hours)
  if (!spans) return null
  const { open, left } = doorAt(spans, now)
  if (left === null) return open ? { state: 'open', text: 'Open 24 hours' } : { state: 'closed', text: 'Closed' }
  const then = new Date(now.getTime() + left * 60_000)
  const time = sayTime(then.getHours() * 60 + then.getMinutes())
  if (open) {
    if (left <= away) return { state: 'closed', text: `Closes ${time}, before you get there` }
    return left - away < 60 ? { state: 'soon', text: `Closes ${time}` } : { state: 'open', text: `Open until ${time}` }
  }
  const today = then.getDate() === now.getDate() && left < DAY
  const nights = Math.round((new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000)
  const when = today ? time : nights === 1 ? `${time} tomorrow` : `${NAMES[then.getDay()]} ${time}`
  return left <= away ? { state: 'soon', text: `Opens ${when}` } : { state: 'closed', text: `Closed, opens ${when}` }
}

/** The whole week in words, days with the same hours together: "Monday to Friday 10 am to 10 pm, Saturday closed". */
export function sayWeek(hours: string): string {
  const spans = readHours(hours)
  if (!spans) return ''
  const of = (d: number) => spans.filter(([a]) => Math.floor(a / DAY) === d).sort((a, b) => a[0] - b[0])
    .map(([a, b]) => (b - a >= DAY ? 'all day' : `${sayTime(a)} to ${sayTime(b)}`)).join(' and ') || 'closed'
  const runs: { from: number; to: number; text: string }[] = []
  // A week starts on Monday when people say it.
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const text = of(d)
    const last = runs.at(-1)
    if (last?.text === text) last.to = d
    else runs.push({ from: d, to: d, text })
  }
  if (runs.length === 1) return runs[0].text === 'closed' ? 'Closed every day' : `Every day, ${runs[0].text}`
  // The usual hours once, then the days that differ.
  const said = runs.map((r) => `${NAMES[r.from]}${r.to === r.from ? '' : `${(r.to - r.from + 7) % 7 === 1 ? ' and' : ' to'} ${NAMES[r.to]}`} ${r.text}`)
  return said.join(', ')
}

// ---------------------------------------------------------------- what people write

const WORDS: [RegExp, string][] = [
  [/\b(?:sun(?:day)?s?|ahad)\b/g, 'Su'], [/\b(?:mon(?:day)?s?|isnin)\b/g, 'Mo'], [/\b(?:tue(?:s|sday)?s?|selasa)\b/g, 'Tu'], [/\b(?:wed(?:nesday)?s?|rabu)\b/g, 'We'],
  [/\b(?:thu(?:r|rs|rsday)?s?|khamis)\b/g, 'Th'], [/\b(?:fri(?:day)?s?|jumaat)\b/g, 'Fr'], [/\b(?:sat(?:urday)?s?|sabtu)\b/g, 'Sa'],
  [/\bweekdays?\b/g, 'Mo-Fr'], [/\bweekends?\b/g, 'Sa-Su'],
]
const T = String.raw`(\d{1,2})(?:[.:](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|pagi|petang|ptg|malam|mlm|tengah ?hari|tgh ?hari|noon|midnight)?`
const RANGE = new RegExp(`${T}\\s*(?:-|to|till?|until|hingga|sampai|sehingga)\\s*${T}`, 'i')
const later = (w: string | undefined) => (w ? /^(p|malam|mlm|tengah|tgh|noon)/i.test(w) && !/^pagi/i.test(w) : undefined)

function clock(h: number, m: number, pm: boolean | undefined): number {
  if (pm === undefined) return h * 60 + m
  return ((h % 12) + (pm ? 12 : 0)) * 60 + m
}

/** "10am-10pm, closed on Monday" becomes "10:00-22:00; Mo off". '' when there are no hours in it. */
export function tidyHours(text: string): string {
  const plain = text.trim()
  // Already in the short form, but for a missing zero or a stray space.
  if (readHours(plain)) return plain.replace(/\s*[-–—]\s*/g, '-').replace(/(^|[^\d:])(\d:\d\d)/g, '$10$2')
  let t = ` ${plain.toLowerCase()} `.replace(/[–—~]/g, '-').replace(/12\s*(?:midnight|tengah ?malam|mn)\b/g, '12 am').replace(/\bmidnight\b/g, '12 am').replace(/12\s*noon\b/g, '12 pm').replace(/\bnoon\b/g, '12 pm')
  if (/24\s*(?:hours|hrs|jam)|24\/7/.test(t)) return '24/7'
  for (const [re, code] of WORDS) t = t.replace(re, code)
  t = t.replace(/\b(Su|Mo|Tu|We|Th|Fr|Sa)\s*(?:to|until|hingga|sampai)\s*(?=(?:Su|Mo|Tu|We|Th|Fr|Sa)\b)/g, '$1-').replace(/\s*(?:&|\band\b|\bdan\b)\s*(?=(?:Su|Mo|Tu|We|Th|Fr|Sa)\b)/g, ',')
  const rules: string[] = []
  const off: string[] = []
  const days = new RegExp(`${DAYS_RE.source}(?:\\s*,\\s*${DAYS_RE.source})*`)
  let waiting = ''
  // After a time, a comma before a day starts something new. Between two days it does not.
  for (const part of t.split(/[\n;()|]|(?<=[m\d]\s*),(?=\s*(?:Su|Mo|Tu|We|Th|Fr|Sa)\b)|,(?!\s*(?:Su|Mo|Tu|We|Th|Fr|Sa)\b)|(?=\b(?:closed|tutup|off day)\b)/)) {
    const on = part.match(days)?.[0].replace(/\s+/g, '') ?? ''
    if (/\b(?:closed|tutup|off)\b/.test(part)) {
      // "Monday: closed" is cut after the day.
      if (on || waiting) off.push(on || waiting)
      waiting = ''
      continue
    }
    const m = part.replace(days, ' ').match(RANGE)
    if (!m) {
      if (on) waiting = on
      continue
    }
    const [h1, h2] = [Number(m[1]), Number(m[4])]
    if (h1 > 24 || h2 > 24) continue
    const pm2 = later(m[6])
    let pm1 = later(m[3])
    // "5-11pm" starts in the evening, "10-10pm" in the morning.
    if (pm1 === undefined && pm2 !== undefined && h1 <= 12) pm1 = pm2 ? h1 % 12 < h2 % 12 : h1 % 12 >= h2 % 12
    // Two bare numbers such as "10-20" are more often a price or a date.
    if (pm1 === undefined && pm2 === undefined && !m[2] && !m[5]) continue
    const [a, b] = [clock(h1, Number(m[2] ?? 0), pm1), clock(h2, Number(m[5] ?? 0), pm2)]
    const two = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
    rules.push(`${on || waiting ? `${on || waiting} ` : ''}${two(a)}-${two(b)}`)
    waiting = ''
  }
  if (!rules.length) return ''
  const out = [...rules.slice(0, 7), ...off.map((d) => `${d} off`)].join('; ')
  return readHours(out) ? out : ''
}

const alike = (a: string, b: string) => JSON.stringify(readHours(a)) === JSON.stringify(readHours(b))

/** For a field a person types in: in words when the words mean exactly the same, else as it is kept. */
export function typedHours(hours: string): string {
  const words = sayWeek(hours)
  return words && alike(tidyHours(words), hours) ? words : hours
}

/** What to keep of what was typed. Hours that still mean the same are left as they were written. */
export function keptHours(typed: string, was: string): string {
  const now = tidyHours(typed)
  return now && was && alike(now, was) ? was : now
}
