import { PERSONAL, parseSheet, readPeople, type Cell, type Place } from '../lib/places'
import { bringBack, isGone, minds, rowsIn, seenIn, together as withOthers, unseen, writtenOver } from './merge'
import { BackendError, type Backend, type Drop, type FreshRow, type NewRow, type Op, type Reading, type Stamps } from './backend'

export interface Snapshot {
  places: Place[]
  /** When the sheet was last read, in ms. Null means only a saved or sample copy is showing. */
  readAt: number | null
  loading: boolean
  /** Changes made on this phone that the sheet does not have yet. */
  waiting: number
  problem: BackendError | null
  /** The phone could not keep these changes, because it is full or lets nothing be kept. They are lost when the app is closed before they are sent. */
  unkept: boolean
  /** They could not be kept because a second window has opened another list. */
  moved: boolean
  /** Names in the person's own tabs that are not on the list yet. */
  fresh: FreshRow[]
  tabs: Record<string, string[]>
  /** Links shared from other apps that nobody has dealt with yet. Null when the script in the sheet cannot take any. */
  drops: Drop[] | null
  /** The person this phone belongs to, on somebody else's list. '' on one's own. */
  who: string
  owner: string
}

/** A change that waits. Its mark tells it from another one that says the same. One kept by an older version has none. */
type Waiting = Op & { mark?: string }
const marked = (op: Op): Waiting => ({ ...op, mark: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}` })
/** With what the sheet said about its place when the two were compared, or without when that is not known. */
const stamped = <T extends Op>(op: T, stamps?: Stamps): T => (minds(op) && op.seen ? { ...op, stamps: stamps && Object.fromEntries(rowsIn(op).map((id) => [id, stamps[id] ?? GONE])) } : op)
/** For a row that was not there. None ever says this, so one that is back by then is noticed. */
const GONE = '-'
const nameOf = (op: Waiting) => op.mark ?? JSON.stringify(op)

interface Saved {
  values: Cell[][]
  readAt: number | null
  queue: Waiting[]
  fresh?: FreshRow[]
  tabs?: Record<string, string[]>
  drops?: Drop[]
  who?: string
  owner?: string
  /** Places whose adding was sent and not answered yet. The sheet may have them. */
  tried?: string[]
}

type Storage_ = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const KEY = 'dekat.list'
/** Which list this phone is on. It changes when another sheet or a friend's list is opened. */
const listNow = (s: Storage_ | null) => `${s?.getItem('dekat.connection')}|${s?.getItem('dekat.fromFile')}`

/** Somebody else's visit goes under their name, as the sheet does it, and leaves the owner's columns alone. */
function under(who: string, change: object, cell: Cell = ''): Record<string, Cell | undefined> {
  const own = Object.entries(change).filter(([k]) => (PERSONAL as readonly string[]).includes(k)) as [string, Cell][]
  if (!own.length) return {}
  const all = readPeople(cell)
  const mine = { ...(Object.hasOwn(all, who) ? all[who] : {}), ...Object.fromEntries(own) }
  return { ...Object.fromEntries(own.map(([k]) => [k, undefined])), people: JSON.stringify({ ...all, [who]: mine }) }
}

/** Applies queued changes on top of the last sheet read, so they show at once and survive a restart. */
export function applyOps(values: Cell[][], ops: Op[], who = ''): Cell[][] {
  if (!values.length || !ops.length) return values
  if (who) ops = ops.map((op) => (op.type === 'add' ? { ...op, row: { ...op.row, ...under(who, op.row) } as NewRow } : op))
  const head = values[0].map((h) => String(h ?? '').trim().toLowerCase())
  // Columns the sheet gets when they are first used.
  for (const op of ops) {
    if (op.type === 'link' || op.type === 'dropped' || op.type === 'remove') continue
    for (const k of [...Object.keys(op.type === 'add' ? op.row : op.patch), ...(who ? ['people'] : [])]) if (!head.includes(k)) head.push(k)
  }
  const idCol = head.indexOf('id')
  let rows = values.slice(1).map((r) => [...r])
  for (const op of ops) {
    if (op.type === 'link' || op.type === 'dropped') continue
    if (op.type === 'add') {
      const there = rows.find((r) => String(r[idCol]) === op.row.id)
      if (there) {
        // As the sheet does it: one that was only hidden is wanted back. A place nobody asked for stays off once its link was dealt with.
        if (!op.drop && head.includes('hidden')) there[head.indexOf('hidden')] = ''
        continue
      }
      const row = { source_tabs: 'App', ...op.row } as Record<string, Cell>
      rows.push(head.map((h) => row[h] ?? ''))
    } else if (op.type === 'remove') {
      rows = rows.filter((r) => String(r[idCol]) !== op.id)
    } else {
      for (const r of rows) {
        if (!op.ids.includes(String(r[idCol]))) continue
        for (const [k, v] of Object.entries(who ? { ...op.patch, ...under(who, op.patch, r[head.indexOf('people')]) } : op.patch)) {
          const c = head.indexOf(k)
          if (v === undefined) continue
          if (c >= 0) r[c] = v
        }
      }
    }
  }
  return [head, ...rows]
}

export class ListStore {
  private saved: Saved = { values: [], readAt: null, queue: [] }
  private snap: Snapshot = { places: [], readAt: null, loading: false, waiting: 0, problem: null, unkept: false, moved: false, fresh: [], tabs: {}, drops: null, who: '', owner: '' }
  private listeners = new Set<() => void>()
  private busy: Promise<void> | null = null
  private again = false
  /** How many times in a row something was sent once more. */
  private more = 0
  private closed = false
  /** Every change this window has had, so those of a second window can be told apart. */
  private mine = new Set<string>()
  private written = ''
  /** What a second window on the same list is still waiting to send. */
  private others: Waiting[] = []
  /** What stood in the queue on the phone when this window last read or wrote it. */
  private stood = new Set<string>()
  /** Whether the last try to keep everything on the phone worked. */
  private kept = true
  private moved = false
  private on = ''

  constructor(
    private backend: Backend | null,
    private storage: Storage_ | null,
    starter: Cell[][] = [],
  ) {
    this.saved.values = starter
    try {
      this.on = listNow(storage)
      const raw = storage?.getItem(KEY)
      if (raw) {
        const s = JSON.parse(raw) as Saved
        if (Array.isArray(s.values) && Array.isArray(s.queue)) this.saved = s
        if (!this.saved.values.length) this.saved.values = starter
        this.written = raw
        this.stood = new Set(this.saved.queue.map(nameOf))
      }
    } catch {
      /* unreadable copy: start from the sheet */
    }
    this.own(this.saved.queue)
    this.publish({})
  }

  /**
   * For when the list is taken off the phone, or another one takes its place. An answer that was
   * still on its way must not write the old list back.
   */
  close() {
    this.closed = true
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  get = () => this.snap

  /** Several changes at once, sent one after another. */
  changeAll(ops: Op[]) {
    if (!ops.length) return
    const all = ops.map((op) => marked(this.knowing(op)))
    this.saved.queue.push(...all)
    this.own(all)
    this.persist()
    this.publish({})
    void this.sync()
  }

  /** Shows the change now, saves it on the phone, then sends it. */
  change(change: Op) {
    // A second window may have sent the very thing that is taken back here.
    this.dropSent()
    const op = marked(this.knowing(change))
    // Undoing an add that was never sent needs no trip to the sheet, unless it is being sent right now.
    const pending = op.type === 'remove' && !this.busy
      ? this.saved.queue.findIndex((q) => q.type === 'add' && q.row.id === op.id)
      : -1
    // Another phone may have read the same link and put the place there.
    const shared = this.saved.queue.some((q, i) => i === pending && q.type === 'add' && q.drop)
    // What was changed on it since goes too.
    if (pending >= 0 && op.type === 'remove') this.saved.queue = this.saved.queue.filter((q, i) => i !== pending && !(q.type === 'update' && q.ids.includes(op.id)))
    // When only the answer was lost the sheet has it, so the sheet is told as well.
    if (pending < 0 || shared || (op.type === 'remove' && this.saved.tried?.includes(op.id))) this.saved.queue.push(op)
    this.own([op])
    this.persist()
    this.publish({})
    void this.sync()
  }

  /** Sends what is waiting, then reads the sheet. Calls made while it runs lead to one more run. */
  sync = (): Promise<void> => {
    if (!this.backend || this.closed) return Promise.resolve()
    if (this.busy) {
      this.again = true
      return this.busy
    }
    this.busy = this.run(this.backend).finally(() => {
      this.busy = null
      if (this.again) {
        this.again = false
        void this.sync()
      }
    })
    return this.busy
  }

  private async run(backend: Backend) {
    this.snap = { ...this.snap, loading: true }
    this.tell()
    // A change the sheet would not take. The list is still read, so it never goes stale behind it.
    let refused: BackendError | null = null
    let together = Boolean(backend.sendMany)
    /** Places that were put back already, so that it never goes round. */
    const back = new Set<string>()
    /** The changes that were compared with the sheet, and those it took. */
    const met = new Set<string>()
    /** How often another device was quicker, for each change. After nine times it goes as it is, as it does with an older script. */
    const late = new Map<string, number>()
    const sent: Op[] = []
    /** The place was taken off on another device. What was written about it brings it back. */
    const putBack = (op: Waiting): boolean => {
      const row = op.type === 'update' && !op.ids.some((id) => back.has(id)) ? bringBack(op, this.saved.values, this.saved.who ?? '') : null
      if (!row) return false
      back.add(row.id)
      const again = marked({ type: 'add', row })
      this.saved.queue = this.saved.queue.flatMap((q) => (q === op ? [again, op] : [q]))
      this.own([again])
      refused = new BackendError('back', `${row.name} was taken off the list on another phone. It is back, because of what you wrote about it here.`, false)
      return true
    }
    const settle = (op: Waiting, why: BackendError | null) => {
      if (why?.code === 'not_found' && putBack(op)) return
      this.saved.queue = this.saved.queue.filter((q) => q !== op)
      if (op.type === 'add') this.saved.tried = this.saved.tried?.filter((id) => id !== op.row.id)
      // It said no for good. Drop it, or it would block everything behind it.
      if (why) {
        refused = why
        return
      }
      sent.push(op)
      this.saved.values = applyOps(this.saved.values, [op], this.saved.who)
      this.saved.fresh = this.saved.fresh?.filter((f) => !(op.type === 'add' && op.from?.tab === f.tab && op.from.key === f.key) && !(op.type === 'link' && op.tab === f.tab && op.keys.includes(f.key)))
      if (op.type === 'dropped') this.saved.drops = this.saved.drops?.filter((d) => !op.ids.includes(d.id))
    }
    this.dropSent()
    try {
      while (this.saved.queue.length) {
        // Also one that was made while others were on their way.
        if (this.saved.queue.some((op) => minds(op) && op.seen && !met.has(nameOf(op)))) {
          refused = (await this.meet(backend, met, (op) => (late.get(nameOf(op)) ?? 0) < 9)) ?? refused
          if (this.closed) return
          continue
        }
        const group = this.saved.queue.slice(0, together ? 25 : 1)
        const adds = group.flatMap((op) => (op.type === 'add' && !this.saved.tried?.includes(op.row.id) ? [op.row.id] : []))
        if (adds.length) {
          this.saved.tried = [...(this.saved.tried ?? []), ...adds]
          // The app may be closed before the answer comes.
          this.persist()
        }
        try {
          if (group.length > 1) {
            const said = await backend.sendMany!(group)
            if (!said.length) throw new BackendError('failed', 'The sheet did not take the changes.', true)
            group.slice(0, said.length).forEach((op, i) => settle(op, said[i] ? new BackendError('bad_request', said[i], false) : null))
          } else {
            await backend.send(group[0])
            settle(group[0], null)
          }
        } catch (e) {
          const err = asError(e)
          if (err.code === 'offline') {
            if (!err.unsure) this.saved.tried = this.saved.tried?.filter((id) => !adds.includes(id))
            this.persist()
            throw err
          }
          if (err.retry) {
            refused = err
            break
          }
          // Another device wrote about the same place after this one had read it. It is read again, and both are put together.
          if (err.code === 'changed') {
            // Only the first one of a group is ever refused like this: the script stops there, and the next question begins with it.
            late.set(nameOf(group[0]), (late.get(nameOf(group[0])) ?? 0) + 1)
            met.clear()
            continue
          }
          // An older script in the sheet takes them one at a time.
          if (group.length > 1) together = false
          else settle(group[0], err)
        }
        this.persist()
        if (this.closed) return
        this.publish({ loading: true })
      }
      const got: Reading = backend.sync ? await backend.sync() : { rows: await backend.list(), fresh: [], tabs: {} }
      parseSheet(got.rows)
      const over = writtenOver(sent, got.rows, this.saved.who ?? '').map(marked)
      // A few times and no more, or it could go on for ever with a sheet that makes something else of it.
      if (!over.length || this.more === 5) this.more = 0
      else {
        this.more++
        // Before what was written after them, or the older one would win.
        this.saved.queue.unshift(...over)
        this.own(over)
        this.again = true
      }
      // Something waits for a place that is not in there any more. Its row is only known here, and not after this.
      for (const op of [...this.saved.queue]) {
        if (isGone(op, got.rows) && !this.saved.queue.some((q) => rowsIn(op).includes(q.type === 'add' ? q.row.id : q.type === 'remove' ? q.id : ''))) putBack(op)
      }
      this.saved.values = got.rows
      this.saved.fresh = got.fresh
      this.saved.tabs = got.tabs
      this.saved.drops = got.drops
      this.saved.who = got.who ?? ''
      this.saved.owner = got.owner ?? ''
      this.saved.readAt = Date.now()
      this.persist()
      this.publish({ loading: false, problem: refused })
    } catch (e) {
      this.publish({ loading: false, problem: asError(e) })
    }
  }

  /** A change to a visit, and one that takes a place off, remember what they were made from. */
  private knowing(op: Op): Op {
    if (!this.backend || !minds(op)) return op
    const seen = seenIn(applyOps(this.saved.values, this.saved.queue, this.saved.who), rowsIn(op), this.saved.who ?? '')
    return seen ? { ...op, seen } : op
  }

  /**
   * Before those go out the sheet is read, so that what another device wrote since is kept beside them. A place that somebody wrote
   * about meanwhile is not taken off. That cannot be undone, and whoever took it off could not know.
   */
  private async meet(backend: Backend, met: Set<string>, careful: (op: Waiting) => boolean): Promise<BackendError | null> {
    const got: Reading = backend.sync ? await backend.sync() : { rows: await backend.list(), fresh: [], tabs: {} }
    const places = parseSheet(got.rows)
    const waits = this.saved.queue
    const who = got.who ?? ''
    const stay = waits.filter((op) => unseen(op, got.rows, who, waits))
    this.saved.queue = waits.filter((op) => !stay.includes(op)).map((op) => stamped(withOthers(op, got.rows, who, waits), careful(op) ? got.stamps : undefined))
    this.own(this.saved.queue)
    for (const op of this.saved.queue) met.add(nameOf(op))
    this.persist()
    const name = places.find((p) => stay.some((op) => rowsIn(op).some((id) => p.ids.includes(id))))?.name
    return name ? new BackendError('stays', `${name} stays on the list. Someone wrote about it on another phone.`, false) : null
  }

  /** The rows of places that a change waits for. One may have to be put back. */
  private waitedFor(queue: Op[]): Cell[][] {
    const { values } = this.saved
    const at = (values[0] ?? []).findIndex((h) => String(h ?? '').trim().toLowerCase() === 'id')
    return values.filter((r, i) => !i || queue.some((op) => op.type === 'update' && op.ids.includes(String(r[at]))))
  }

  private own(ops: Waiting[]) {
    for (const op of ops) this.mine.add(nameOf(op))
  }

  /**
   * A second window may have sent what this one had waiting too. It is gone from the phone's queue then, and sending it
   * again could undo something newer.
   */
  private dropSent() {
    if (!this.storage || listNow(this.storage) !== this.on) return
    const there = this.storage.getItem(KEY)
    if (there === null || there === this.written) return
    const theirs = waitingIn(there)
    // A copy that cannot be read says nothing about what was sent.
    if (!theirs) return
    const still = new Set(theirs.map(nameOf))
    const gone = this.saved.queue.filter((op) => this.stood.has(nameOf(op)) && !still.has(nameOf(op)))
    if (!gone.length) return
    this.saved.queue = this.saved.queue.filter((op) => !gone.includes(op))
    // With no sheet nothing is ever sent, so the other window has taken it back.
    if (this.backend) this.saved.values = applyOps(this.saved.values, gone, this.saved.who)
  }

  private persist() {
    if (this.closed) return
    this.kept = false
    if (!this.storage) return
    try {
      // A second window has moved on to another list, and this one must not be written over it.
      this.moved = listNow(this.storage) !== this.on
      if (this.moved) return
      const there = this.storage.getItem(KEY)
      // A second window on the same list may have changes of its own waiting. They stay, however often this one writes.
      if (there !== this.written) this.others = there ? (waitingIn(there) ?? []).filter((op) => !this.mine.has(nameOf(op))) : []
      this.dropSent()
      const queue = [...this.saved.queue, ...this.others]
      const names = queue.map(nameOf)
      const put = (what: Saved) => {
        const text = JSON.stringify(what)
        this.storage!.setItem(KEY, text)
        this.written = text
        this.stood = new Set(names)
        this.kept = true
      }
      try {
        put({ ...this.saved, queue })
      } catch (e) {
        // A full phone. The copy of the list can be read from the sheet again and a change cannot, so the change stays.
        if (!this.backend) throw e
        if (names.length === this.stood.size && names.every((n) => this.stood.has(n))) this.kept = true
        else put({ values: this.waitedFor(queue), readAt: null, queue, who: this.saved.who, owner: this.saved.owner, tried: this.saved.tried })
      }
    } catch {
      /* storage full or blocked: the app still works while it is open, and says that it could not keep it */
    }
  }

  private publish(part: Partial<Snapshot>) {
    let places: Place[] = []
    try {
      places = this.keep(parseSheet(applyOps(this.saved.values, this.saved.queue, this.saved.who), this.saved))
    } catch {
      /* a broken saved copy shows as empty until the sheet is read */
    }
    const settled = new Set(
      this.saved.queue.flatMap((q) => (q.type === 'add' && q.from ? [`${q.from.tab}|${q.from.key}`] : q.type === 'link' ? q.keys.map((k) => `${q.tab}|${k}`) : [])),
    )
    const fresh = (this.saved.fresh ?? []).filter((f) => !settled.has(`${f.tab}|${f.key}`))
    const dealt = new Set(this.saved.queue.flatMap((q) => (q.type === 'dropped' ? q.ids : [])))
    const drops = this.saved.drops?.filter((d) => !dealt.has(d.id)) ?? null
    this.snap = { ...this.snap, fresh, drops, tabs: this.saved.tabs ?? {}, who: this.saved.who ?? '', owner: this.saved.owner ?? '', places, readAt: this.saved.readAt, waiting: this.saved.queue.length, unkept: !this.kept && this.saved.queue.length > 0, moved: this.moved, ...part }
    this.tell()
  }

  private tell() {
    for (const fn of this.listeners) fn()
  }

  /** How each place read the last time. */
  private read = new Map<string, { text: string; place: Place }>()
  /** Mostly nothing is new when the sheet is read again. A place that says the same stays the same object, so nothing on screen is drawn again for it. */
  private keep(places: Place[]): Place[] {
    const before = this.read
    this.read = new Map()
    const kept = places.map((p) => {
      const text = JSON.stringify(p)
      const old = before.get(p.ids[0])
      const place = old?.text === text ? old.place : p
      this.read.set(p.ids[0], { text, place })
      return place
    })
    const last = this.snap.places
    return kept.length === last.length && kept.every((p, i) => p === last[i]) ? last : kept
  }
}

function waitingIn(text: string): Waiting[] | null {
  try {
    const { queue } = JSON.parse(text) as Saved
    return Array.isArray(queue) ? queue : null
  } catch {
    return null
  }
}

function asError(e: unknown): BackendError {
  if (e instanceof BackendError) return e
  return new BackendError('failed', e instanceof Error ? e.message : String(e), true)
}

export function clearSaved(storage: Storage_) {
  storage.removeItem(KEY)
}

/** Adds changes to those waiting for the sheet. */
export function keepForLater(storage: Storage_, ops: Op[]) {
  if (!ops.length) return
  let old: Saved | null = null
  try {
    old = JSON.parse(storage.getItem(KEY) ?? 'null') as Saved | null
  } catch {
    /* unreadable copy */
  }
  storage.setItem(KEY, JSON.stringify({ values: [], readAt: null, ...old, queue: [...(Array.isArray(old?.queue) ? old.queue : []), ...ops] } satisfies Saved))
}

/** A list of one's own that begins on this phone. It goes to a sheet if one is ever connected. */
export function beginList(storage: Storage_, rows: NewRow[]) {
  storage.setItem(KEY, JSON.stringify({ values: [['id', 'name', 'category', 'source_tabs']], readAt: null, queue: rows.map((row) => ({ type: 'add', row })) } satisfies Saved))
}

/** Puts a list file in place of the saved list. Changes that have not reached the sheet are kept on top. */
export function replaceSaved(storage: Storage_, values: Cell[][]) {
  let queue: Op[] = []
  try {
    const old = JSON.parse(storage.getItem(KEY) ?? 'null') as Saved | null
    if (Array.isArray(old?.queue)) queue = old.queue
  } catch {
    /* unreadable copy */
  }
  storage.setItem(KEY, JSON.stringify({ values, readAt: null, queue } satisfies Saved))
}
