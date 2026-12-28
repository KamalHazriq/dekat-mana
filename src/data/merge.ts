import { PERSONAL, readPeople, type Cell } from '../lib/places'
import { readDays } from '../lib/visits'
import type { NewRow, Op, Patch, Seen } from './backend'

/*
 * Two devices on one list. A change is made from what one device last read, and may reach the sheet long after another device
 * wrote there. So a change to a visit carries what was seen when it was made, and what the sheet has gained since is kept.
 */

const text = (v: Cell) => (v === null || v === undefined ? '' : String(v).trim())
const heads = (values: Cell[][]) => (values[0] ?? []).map((h) => text(h).toLowerCase())
const rowOf = (values: Cell[][], id: string) => {
  const at = heads(values).indexOf('id')
  return values.slice(1).find((r) => text(r[at]) === id)
}

/** What one person's visits and words are in a row, or null when the list has no such place. */
export function seenIn(values: Cell[][], id: string, who: string, at: number): Seen | null {
  const row = rowOf(values, id)
  if (!row) return null
  const head = heads(values)
  const of = (name: string) => row[head.indexOf(name)]
  const people = who ? readPeople(of('people')) : {}
  const mine = who ? (Object.hasOwn(people, who) ? people[who] : {}) : { visited_at: of('visited_at'), earlier_visits: of('earlier_visits'), review: of('review'), rating: of('rating') }
  return { at, days: readDays([text(mine.visited_at), text(mine.earlier_visits)].join()), review: text(mine.review), rating: text(mine.rating) }
}

/** The script keeps no more than this of a text. */
const MOST = 1000

/** Whether a change holds something a person wrote about a visit, which must not go because the place was taken off meanwhile. */
const wrote = (op: Op) => op.type === 'update' && (op.patch.visited === true || Boolean(op.patch.rating) || Boolean(op.patch.review))

/** The days a change leaves on the sheet. */
const daysOf = (made: Patch, seen: Seen) => (made.visited === false ? [] : made.visited_at === undefined ? seen.days : readDays([made.visited_at, made.earlier_visits ?? seen.days.slice(1).join()].join()))

/**
 * Everything this device had there itself: what each waiting change to the same visit was made from, and what it made of it. A
 * later one counts too, for it may have arrived although its answer did not. The first is what it all began with.
 */
function knew(op: Op & { type: 'update' }, queue: Op[]): Seen[] | null {
  const all: Seen[] = []
  for (const q of queue) {
    if (q.type !== 'update' || !q.ids.includes(op.ids[0]) || !PERSONAL.some((k) => q.patch[k] !== undefined)) continue
    // One kept by an older version does not say what it was made from, so nothing can be told about the others.
    if (!q.seen) return null
    const made = q.made ?? q.patch
    all.push(q.seen, { at: q.seen.at, days: daysOf(made, q.seen), review: made.review ?? q.seen.review, rating: String(made.rating ?? q.seen.rating) })
  }
  return all
}

/** The same change, with the days, words and stars that another device has written since. `queue` is what waits, with this change in it. */
export function together<T extends Op>(op: T, values: Cell[][], who: string, queue: Op[] = [op]): T {
  if (op.type !== 'update' || !op.seen) return op
  const had = knew(op, queue)
  const now = seenIn(values, op.ids[0], who, op.seen.at)
  if (!now || !had?.length) return op
  // The sheet may be read more than once before this goes out. Each time it starts from what was written.
  const made = op.made ?? op.patch
  const patch: Patch = { ...made }
  // Only what this device never had is somebody else's. Its own earlier words, still in the sheet, are not.
  const gained = now.days.filter((d) => !had.some((s) => s.days.includes(d)))
  if (made.visited === false) {
    // It takes back its own visit, and not one of another device.
    if (gained.length) Object.assign(patch, { visited: true, visited_at: gained[0], earlier_visits: gained.slice(1).join(', ') })
  } else if (made.visited_at !== undefined) {
    if (gained.length) {
      const [latest = '', ...rest] = readDays([...daysOf(made, op.seen), ...gained].join())
      patch.visited_at = latest
      patch.earlier_visits = rest.join(', ')
    }
  }
  /** Something else stands there now, and this change leaves it as it was, puts it back, or only empties it. */
  const theirs = (k: 'review' | 'rating') =>
    made[k] !== undefined && had.every((s) => s[k] !== now[k]) && (String(made[k]) === had[0][k] || (made[k] === '' && now[k] !== ''))
  if (theirs('rating')) patch.rating = now.rating === '' ? '' : Number(now.rating)
  if (theirs('review')) patch.review = now.review
  else if (made.review && now.review && had.every((s) => s.review !== now.review) && !made.review.includes(now.review)) {
    const both = now.review.includes(made.review) ? now.review : `${now.review}\n${made.review}`
    if (both.length <= MOST) patch.review = both
  }
  // Taken off meanwhile, but only hidden: it comes back for what was written about it, as a deleted one does.
  if (wrote(op) && patch.hidden === undefined && text(rowOf(values, op.ids[0])?.[heads(values).indexOf('hidden')]).toLowerCase() === 'true') patch.hidden = false
  return { ...op, patch, made }
}

/** For a place the sheet no longer has: its row as this device knew it, to be added before the change. Null when nothing was written about it. */
export function bringBack(op: Op, known: Cell[][], who: string): NewRow | null {
  if (op.type !== 'update' || !wrote(op)) return null
  const row = rowOf(known, op.ids[0])
  if (!row) return null
  // Somebody else's visits stay out of it: only what belongs to all.
  const skip = new Set<string>(['people', 'hidden', 'added_at', 'source_tabs', ...(who ? PERSONAL : [])])
  const back = Object.fromEntries(heads(known).flatMap((h, i) => (h && !skip.has(h) && text(row[i]) !== '' ? [[h, row[i]]] : [])))
  return back.name ? (back as unknown as NewRow) : null
}

/** Whether a list has none of the rows a change is for. */
export const gone = (op: Op, values: Cell[][]) => op.type === 'update' && !op.ids.some((id) => rowOf(values, id))
