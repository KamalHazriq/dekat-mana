import { PERSONAL, readPeople, type Cell } from '../lib/places'
import { readDays } from '../lib/visits'
import type { NewRow, Op, Patch, Seen } from './backend'

/*
 * Two devices on one list. A change is made from what one device last read, and may reach the sheet long after another device
 * wrote there. So a change to a visit, and one that takes a place off, carries what its device knew when it was made. What the
 * sheet has beyond that is somebody else's, and is kept.
 *
 *   together     before a change goes out: puts what others wrote beside it
 *   unseen       before a place is taken off: whether somebody wrote about it meanwhile
 *   writtenOver  after a change went out: whether another device wrote over it in the same moment
 *   bringBack    for a place that is gone, although something was written about it here
 */

type Update = Op & { type: 'update' }
type Visit = Partial<Record<(typeof PERSONAL)[number], Cell>>

const text = (v: Cell) => (v === null || v === undefined ? '' : String(v).trim())
const heads = (values: Cell[][]) => (values[0] ?? []).map((h) => text(h).toLowerCase())
/** The rows of a place. One that was saved twice has two, and is shown as one. */
const rowsOf = (values: Cell[][], ids: string[]) => {
  const at = heads(values).indexOf('id')
  return ids.map((id) => values.slice(1).find((r) => text(r[at]) === id)).filter((r) => r !== undefined)
}
const daysIn = (v: Visit) => readDays([text(v.visited_at), text(v.earlier_visits)].join())
/** One person's days, stars and words, each as a line of its own. No stars and no words count too: taking them out is a change as well. */
const linesOf = (who: string, v: Visit) => [...daysIn(v).map((d) => `${who}|day|${d}`), `${who}|rating|${text(v.rating)}`, `${who}|review|${text(v.review)}`]
const isEmpty = (line: string) => line.endsWith('|rating|') || line.endsWith('|review|')

/** The rows a change is for. */
export const rowsIn = (op: Op): string[] => (op.type === 'update' ? op.ids : op.type === 'remove' ? [op.id] : [])
/** Whether it matters to a change what others wrote: it is about a visit, or it takes the place off. */
export const minds = (op: Op): op is Op & { type: 'update' | 'remove' } => op.type === 'remove' || (op.type === 'update' && (op.patch.hidden === true || PERSONAL.some((k) => op.patch[k] !== undefined)))
/** Whether a change holds something a person wrote about a visit, which must not go because the place was taken off meanwhile. */
const wrote = (op: Update) => op.patch.visited === true || Boolean(op.patch.rating) || Boolean(op.patch.review)
/** Whether a list has none of the rows a change is for. */
export const isGone = (op: Op, values: Cell[][]) => op.type === 'update' && !rowsOf(values, op.ids).length

/** What a list says about a place: this person's own visits, and everything anybody wrote. Null when it has no such place. */
export function seenIn(values: Cell[][], ids: string[], who: string): Seen | null {
  const head = heads(values)
  const rows = rowsOf(values, ids).map((row) => {
    const owner: Visit = Object.fromEntries(PERSONAL.map((k) => [k, row[head.indexOf(k)]]))
    const all = new Map<string, Visit>([['', owner], ...Object.entries(readPeople(row[head.indexOf('people')]))])
    const own = all.get(who) ?? {}
    return { own, lines: [...all.set(who, own)].flatMap(([name, v]) => linesOf(name, v ?? {})) }
  })
  if (!rows.length) return null
  // As the list shows it: the days of all its rows, and the first words and stars that there are.
  const first = (k: 'review' | 'rating') => rows.map((r) => text(r.own[k])).find(Boolean) ?? ''
  return { days: readDays(rows.flatMap((r) => daysIn(r.own)).join()), review: first('review'), rating: first('rating'), all: [...new Set(rows.flatMap((r) => r.lines))] }
}

/** The days a change leaves on the sheet. */
const daysOf = (made: Patch, seen: Seen) => (made.visited === false ? [] : made.visited_at === undefined ? seen.days : daysIn({ visited_at: made.visited_at, earlier_visits: made.earlier_visits ?? seen.days.slice(1).join() }))

/**
 * Everything this device knew of a place, or put there itself: what each change to it was made from, and what it made of it. All
 * that wait count, also later ones, for they may have arrived although the answer did not. `first` is what it all began with.
 */
function knownTo(ops: Op[], ids: string[], who: string): { first: Seen; lines: Set<string> } | null {
  let first: Seen | undefined
  const lines = new Set<string>()
  for (const op of ops) {
    if (!minds(op) || !rowsIn(op).some((id) => ids.includes(id))) continue
    // One kept by an older version does not say what it was made from, so nothing can be told about the others.
    if (!op.seen) return null
    first ??= op.seen
    for (const l of op.seen.all) lines.add(l)
    if (op.type !== 'update') continue
    const made = op.made ?? op.patch
    for (const l of linesOf(who, { visited_at: daysOf(made, op.seen).join(), rating: made.rating ?? op.seen.rating, review: made.review ?? op.seen.review })) lines.add(l)
  }
  return first ? { first, lines } : null
}

/**
 * Whether these words are kept as something else, and are not somebody else's. Google makes a day of "8/10", a time of "12:30" and a
 * number of "50%" or "RM5". It never does so to a friend's words.
 */
function isSame(mine: string, kept: string): boolean {
  if (kept === '1899-12-30') return /^\d{1,2}((:\d\d){1,2}|(:\d\d)*\s*[ap]m)$/i.test(mine)
  if (/^\d{4}-\d\d-\d\d$/.test(kept)) return /^\d+(\s*[-/.]\s*\d+){1,2}$/.test(mine) && mine.match(/\d+/g)!.every((n) => kept.split('-').some((k) => Number(k) === Number(n) || Number(k) - 2000 === Number(n)))
  const number = mine.replace(/^rm|[,%\s]/gi, '')
  if (number && kept) return Math.abs(Number(number) / (mine.endsWith('%') ? 100 : 1) - Number(kept)) < 1e-9 || mine.toLowerCase() === kept
  return false
}

/** The script keeps no more than this of a text. */
const MOST = 1000
/** Whether `long` is `short` with more behind it, or has it on lines of its own. Elsewhere in it, it may say the opposite: "good" in "not good". */
const isIn = (short: string, long: string) => !short || `\n${long}\n`.includes(`\n${short}\n`) || (long.startsWith(short) && !/^[\p{L}\p{N}]/u.test(long.slice(short.length)))
/** Two people's words, one below the other. When both are too long together, the one that has the other in it, or else the last ones. */
const beside = (theirs: string, mine: string) => {
  const both = isIn(mine, theirs) ? theirs : isIn(theirs, mine) ? mine : `${theirs}\n${mine}`
  return both.length <= MOST ? both : theirs.includes(mine) ? theirs : mine
}

/** The same change, with the days, words and stars that others have written in this person's name since. `ops` is what waits, with this change in it. */
export function together<T extends Op>(op: T, values: Cell[][], who: string, ops: Op[] = [op]): T {
  if (op.type !== 'update' || !op.seen) return op
  const known = knownTo(ops, op.ids, who)
  const now = seenIn(values, op.ids, who)
  if (!now || !known) return op
  // The sheet may be read more than once before this goes out. Each time it starts from what was written.
  const made = op.made ?? op.patch
  // Of a place with two rows, the words and stars that are news count, whichever row they stand in.
  const news = (k: 'review' | 'rating') => now.all.flatMap((l) => (l.startsWith(`${who}|${k}|`) && !isEmpty(l) && !known.lines.has(l) ? [l.slice(`${who}|${k}|`.length)] : []))
  now.rating = news('rating')[0] ?? now.rating
  now.review = news('review').filter((w) => who || !isSame(text(made.review), w)).reduce(beside, '') || now.review
  const patch: Patch = { ...made }
  const gained = now.days.filter((d) => !known.lines.has(`${who}|day|${d}`))
  // Taking a visit back takes back one's own, and not one from another device.
  if (gained.length && (made.visited === false || made.visited_at !== undefined)) {
    const [latest = '', ...rest] = readDays([...daysOf(made, op.seen), ...gained].join())
    Object.assign(patch, { visited: true, visited_at: latest, earlier_visits: rest.join(', ') })
  }
  const isNew = (k: 'review' | 'rating') => made[k] !== undefined && !known.lines.has(`${who}|${k}|${now[k]}`)
  /** This change leaves it as it was, puts it back, or only empties it. Then what another device wrote stands. */
  const yields = (k: 'review' | 'rating') => text(made[k]) === known.first[k] || (made[k] === '' && now[k] !== '')
  if (isNew('rating') && yields('rating')) patch.rating = now.rating === '' ? '' : Number(now.rating)
  if (isNew('review') && (who || !isSame(text(made.review), now.review))) {
    if (yields('review')) patch.review = now.review
    else patch.review = beside(now.review, text(made.review))
  }
  // Taken off meanwhile, but only hidden: it comes back for what was written about it, as a deleted one does.
  if (wrote(op) && patch.hidden === undefined && rowsOf(values, op.ids).every((r) => text(r[heads(values).indexOf('hidden')]).toLowerCase() === 'true')) patch.hidden = false
  return { ...op, patch, made }
}

/** Whether a change takes a place off that somebody has written about since. Whoever took it off could not know that. */
export function unseen(op: Op, values: Cell[][], who: string, ops: Op[]): boolean {
  if (op.type !== 'remove' && !(op.type === 'update' && op.patch.hidden)) return false
  const known = knownTo(ops, rowsIn(op), who)
  const now = seenIn(values, rowsIn(op), who)
  return Boolean(known && now?.all.some((l) => !isEmpty(l) && !known.lines.has(l)))
}

/**
 * For after changes were sent and the sheet was read again: those to send once more, because another device wrote over them, or
 * took the place off, in the same moment. Several to one place count as one, as they were written. One that this device took off
 * itself is left out.
 */
export function writtenOver(sent: Op[], values: Cell[][], who: string): Op[] {
  const one = new Map<string, Update>()
  for (const op of sent) {
    const [id = ''] = rowsIn(op)
    const first = one.get(id)
    if (op.type === 'remove' || (op.type === 'update' && op.patch.hidden)) one.delete(id)
    else if (op.type === 'update' && op.seen) {
      const all = [...(knownTo(sent, op.ids, who)?.lines ?? op.seen.all)]
      one.set(id, { type: 'update', ids: op.ids, patch: { ...first?.patch, ...(op.made ?? op.patch) }, seen: { ...(first?.seen ?? op.seen), all } })
    }
  }
  return [...one.values()].filter((op) => {
    const now = seenIn(values, op.ids, who)
    if (!now) return isGone(op, values) && wrote(op)
    const { patch } = together(op, values, who)
    const days = patch.visited_at !== op.patch.visited_at || patch.earlier_visits !== op.patch.earlier_visits
    return (days && daysOf(patch, op.seen!).some((d) => !now.days.includes(d))) || (patch.review !== op.patch.review && patch.review !== now.review) || patch.hidden !== op.patch.hidden
  })
}

/** For a place the sheet no longer has: its row as this device knew it, to be added before the change. Null when nothing was written about it. */
export function bringBack(op: Op, known: Cell[][], who: string): NewRow | null {
  if (op.type !== 'update' || !wrote(op)) return null
  const [row] = rowsOf(known, op.ids)
  if (!row) return null
  // Somebody else's visits stay out of it: only what belongs to all.
  const skip = new Set<string>(['people', 'hidden', 'added_at', 'source_tabs', ...(who ? PERSONAL : [])])
  const back = Object.fromEntries(heads(known).flatMap((h, i) => (h && !skip.has(h) && text(row[i]) !== '' ? [[h, row[i]]] : [])))
  return back.name ? (back as unknown as NewRow) : null
}
