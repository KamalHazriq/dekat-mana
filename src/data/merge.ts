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
  const mine = who ? (Object.hasOwn(people, who) ? people[who] : {}) : { visited_at: of('visited_at'), earlier_visits: of('earlier_visits'), review: of('review') }
  return { at, days: readDays([text(mine.visited_at), text(mine.earlier_visits)].join()), review: text(mine.review) }
}

/** The script keeps no more than this of a text. */
const MOST = 1000

/** Whether a change holds something a person wrote about a visit, which must not go because the place was taken off meanwhile. */
const wrote = (op: Op) => op.type === 'update' && (op.patch.visited === true || Boolean(op.patch.rating) || Boolean(op.patch.review))

/** The same change, with the days and the words that another device has written since. */
export function together<T extends Op>(op: T, values: Cell[][], who: string): T {
  if (op.type !== 'update' || !op.seen) return op
  const seen = op.seen
  const now = seenIn(values, op.ids[0], who, seen.at)
  if (!now) return op
  const patch: Patch = { ...op.patch }
  if (patch.visited !== false && patch.visited_at !== undefined) {
    const sent = readDays([patch.visited_at, patch.earlier_visits ?? seen.days.slice(1).join()].join())
    const gained = now.days.filter((d) => !seen.days.includes(d) && !sent.includes(d))
    if (gained.length) {
      const [latest = '', ...rest] = readDays([...sent, ...gained].join())
      patch.visited_at = latest
      patch.earlier_visits = rest.join(', ')
    }
  }
  if (patch.review && now.review && now.review !== seen.review && !patch.review.includes(now.review)) {
    const both = now.review.includes(patch.review) ? now.review : `${now.review}\n${patch.review}`
    if (both.length <= MOST) patch.review = both
  }
  // Taken off meanwhile, but only hidden: it comes back for what was written about it, as a deleted one does.
  if (wrote(op) && patch.hidden === undefined && text(rowOf(values, op.ids[0])?.[heads(values).indexOf('hidden')]).toLowerCase() === 'true') patch.hidden = false
  return { ...op, patch }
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
