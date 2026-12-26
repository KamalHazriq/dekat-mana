import { fold, type Category, type Place } from './places'

/** Letters that differ between two words, counted no further than 2. */
function apart(a: string, b: string): number {
  if (a === b) return 0
  if (Math.abs(a.length - b.length) > 1) return 2
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const [ra, rb] = [a.slice(i), b.slice(i)]
  // One letter wrong, missing, extra, or two swapped.
  if (ra.slice(1) === rb.slice(1) || ra === rb.slice(1) || ra.slice(1) === rb) return 1
  return ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2) ? 1 : 2
}

const alike = (a: string, b: string) =>
  a === b || (a.length > 4 && b.length > 4 && apart(a, b) < 2) || (Math.min(a.length, b.length) > 4 && (a.startsWith(b) || b.startsWith(a)))

/** The same name but for spaces, signs and a slip of the finger. */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [a, b].map((s) => fold(s).replace(/[^\p{L}\p{N}]/gu, ''))
  return x === y || (x.length > 5 && apart(x, y) < 2)
}

const FILLER = new Set('the a an and at in of by with to for from per pax person date day night all rm free adult weekday weekend hour play experience session adventure visit studio malaysia kl park indoor theme center centre'.split(' '))
const wordsOf = (s: string) => fold(s).replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter((w) => w && !/^\d+$/.test(w) && !/^rm\d+$/.test(w))
const prices = (s: string) => new Set([...s.matchAll(/\d{1,4}/g)].map((m) => m[0]).filter((n) => Number(n) > 9))

export interface Named {
  name: string
  area: string
  price: string
}

/**
 * Finds the place a row in the sheet is about when the names differ, such as
 * "Lilin Pottery Studio" and "LILIN, POTTERY, MYMALL". Rare words count
 * for more than common ones; the area and the price settle close calls.
 */
export function matcher(places: Place[]) {
  const all = places.map((p) => {
    const words = wordsOf(p.name)
    return { p, words, more: wordsOf([p.name, p.area, p.city, p.address, p.matchedName].join(' ')), price: prices(p.price) }
  })
  const count = new Map<string, number>()
  for (const { words } of all) for (const w of new Set(words)) count.set(w, (count.get(w) ?? 0) + 1)
  const weight = (w: string) => (FILLER.has(w) ? 0.25 : 1) * Math.log(1 + (all.length + 1) / ((count.get(w) ?? 0) + 1))
  const sum = (ws: string[]) => ws.reduce((t, w) => t + weight(w), 0)

  return (item: Named, allowed: (p: Place) => boolean): { place: Place; score: number } | null => {
    // "Pizza Uno, Subang": the name as it is, with the area typed after it.
    const bare = item.name.split(',')[0]
    const exact = bare === item.name ? [] : all.filter((o) => allowed(o.p) && sameName(o.p.name, bare))
    if (exact.length === 1) return { place: exact[0].p, score: 1 }
    const mine = [...new Set(wordsOf(item.name))]
    const whole = [...mine, ...wordsOf(item.area)]
    const cost = prices(item.price)
    let best: { place: Place; score: number } | null = null
    for (const o of all) {
      if (!allowed(o.p) || !o.words.length || !mine.length) continue
      const theirs = o.words.filter((w) => whole.some((m) => alike(m, w)))
      const ours = mine.filter((m) => o.more.some((w) => alike(m, w)))
      // A shared filler word proves nothing.
      if (!mine.some((m) => !FILLER.has(m) && o.words.some((w) => alike(m, w)))) continue
      let score = (sum(theirs) / sum(o.words)) * 0.6 + (sum(ours) / sum(mine)) * 0.4
      if ([...cost].some((c) => o.price.has(c))) score += 0.12
      if (!best || score > best.score) best = { place: o.p, score }
    }
    return best && best.score >= 0.62 ? best : null
  }
}

export const KINDS: Record<string, Category[]> = {
  food: ['food', 'cafe'],
  activity: ['activity', 'travel', 'date'],
  date: ['date', 'activity', 'travel'],
}
