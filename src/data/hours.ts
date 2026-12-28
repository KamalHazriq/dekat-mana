import { distance, type Point } from '../lib/geo'
import { readHours } from '../lib/hours'
import { sameName } from '../lib/match'
import { fold, hasLocation, type Place } from '../lib/places'
import { COMMON } from './directory'

/** Opening hours from OpenStreetMap, kept with the app. They cover perhaps one place in ten. */
interface Known extends Point {
  name: string
  hours: string
  mall: boolean
}
type Book = Map<string, Known[]>

const n36 = (s: string) => parseInt(s, 36)
const cell = (p: Point, dy = 0, dx = 0) => `${Math.floor(p.lat * 400) + dy},${Math.floor(p.lng * 400) + dx}`

export function readBook(text: string): Book {
  const book: Book = new Map()
  for (const line of text.split('\n')) {
    const [name, lat, lng, hours, mall] = line.split('\t')
    if (!hours || !readHours(hours)) continue
    const k: Known = { name, hours, mall: mall === 'm', lat: 2.6 + n36(lat) / 1e5, lng: 101.2 + n36(lng) / 1e5 }
    const key = cell(k)
    book.set(key, [...(book.get(key) ?? []), k])
  }
  return book
}

let loading: Promise<Book> | null = null
export function loadBook(): Promise<Book> {
  loading ??= fetch('./places/hours.txt', { priority: 'low' }).then((r) => {
    if (!r.ok) throw new Error(`hours ${r.status}`)
    return r.text()
  }).then(readBook).catch((e) => {
    loading = null
    throw e
  })
  return loading
}

const telling = (s: string) => fold(s).replace(/['’]s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w.length > 1 && !COMMON.has(w))

/** The same business: the same name, or the same telling words, within a short walk. Wrong hours are worse than none, so it is strict. */
export function hoursIn(book: Book, p: Place): string {
  if (!hasLocation(p) || p.confidence === 'low') return ''
  const names = [p.name, p.matchedName].filter(Boolean)
  let best: { hours: string; m: number } | null = null
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      for (const k of book.get(cell(p, dy, dx)) ?? []) {
        const m = distance(p, k)
        if (m > 220 || (best && best.m <= m)) continue
        const theirs = telling(k.name)
        const same = names.some((n) => {
          if (sameName(n, k.name)) return true
          if (k.mall) return false
          const mine = telling(n)
          const shared = mine.filter((w) => theirs.includes(w)).length
          return shared > 0 && shared === Math.min(mine.length, theirs.length) && shared / Math.max(mine.length, theirs.length) > 0.6
        })
        if (same) best = { hours: k.hours, m }
      }
    }
  }
  return best?.hours ?? ''
}
