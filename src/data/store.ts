import { parseSheet, type Cell, type Place } from '../lib/places'
import { BackendError, type Backend, type Op } from './backend'

export interface Snapshot {
  places: Place[]
  /** When the sheet was last read, in ms. Null means only a saved or sample copy is showing. */
  readAt: number | null
  loading: boolean
  /** Changes made on this phone that the sheet does not have yet. */
  waiting: number
  problem: BackendError | null
}

interface Saved {
  values: Cell[][]
  readAt: number | null
  queue: Op[]
}

type Storage_ = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const KEY = 'dekat.list'

/** Applies queued changes on top of the last sheet read, so they show at once and survive a restart. */
export function applyOps(values: Cell[][], ops: Op[]): Cell[][] {
  if (!values.length || !ops.length) return values
  const head = values[0].map((h) => String(h ?? '').trim().toLowerCase())
  const idCol = head.indexOf('id')
  let rows = values.slice(1).map((r) => [...r])
  for (const op of ops) {
    if (op.type === 'add') {
      if (rows.some((r) => String(r[idCol]) === op.row.id)) continue
      const row = { source_tabs: 'App', ...op.row } as Record<string, Cell>
      rows.push(head.map((h) => row[h] ?? ''))
    } else if (op.type === 'remove') {
      rows = rows.filter((r) => String(r[idCol]) !== op.id)
    } else {
      for (const r of rows) {
        if (!op.ids.includes(String(r[idCol]))) continue
        for (const [k, v] of Object.entries(op.patch)) {
          const c = head.indexOf(k)
          if (c >= 0) r[c] = v
        }
      }
    }
  }
  return [values[0], ...rows]
}

export class ListStore {
  private saved: Saved = { values: [], readAt: null, queue: [] }
  private snap: Snapshot = { places: [], readAt: null, loading: false, waiting: 0, problem: null }
  private listeners = new Set<() => void>()
  private busy: Promise<void> | null = null
  private again = false

  constructor(
    private backend: Backend | null,
    private storage: Storage_ | null,
    starter: Cell[][] = [],
  ) {
    this.saved.values = starter
    try {
      const raw = storage?.getItem(KEY)
      if (raw) {
        const s = JSON.parse(raw) as Saved
        if (Array.isArray(s.values) && Array.isArray(s.queue)) this.saved = s
        if (!this.saved.values.length) this.saved.values = starter
      }
    } catch {
      /* unreadable copy: start from the sheet */
    }
    this.publish({})
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  get = () => this.snap

  /** Shows the change now, saves it on the phone, then sends it. */
  change(op: Op) {
    // Undoing an add that was never sent needs no trip to the sheet, unless it is being sent right now.
    const pending = op.type === 'remove' && !this.busy
      ? this.saved.queue.findIndex((q) => q.type === 'add' && q.row.id === op.id)
      : -1
    if (pending >= 0) this.saved.queue.splice(pending, 1)
    else this.saved.queue.push(op)
    this.persist()
    this.publish({})
    void this.sync()
  }

  /** Sends what is waiting, then reads the sheet. Calls made while it runs lead to one more run. */
  sync = (): Promise<void> => {
    if (!this.backend) return Promise.resolve()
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
    this.publish({ loading: true })
    // A change the sheet would not take. The list is still read, so it never goes stale behind it.
    let refused: BackendError | null = null
    try {
      while (this.saved.queue.length) {
        const op = this.saved.queue[0]
        try {
          await backend.send(op)
          this.saved.values = applyOps(this.saved.values, [op])
        } catch (e) {
          const err = asError(e)
          if (err.code === 'offline') throw err
          if (err.retry) {
            refused = err
            break
          }
          // It said no for good. Drop it, or it would block everything behind it.
          refused = err
        }
        this.saved.queue.shift()
        this.persist()
      }
      const values = await backend.list()
      parseSheet(values)
      this.saved.values = values
      this.saved.readAt = Date.now()
      this.persist()
      this.publish({ loading: false, problem: refused })
    } catch (e) {
      this.publish({ loading: false, problem: asError(e) })
    }
  }

  private persist() {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.saved))
    } catch {
      /* storage full or blocked: the app still works while it is open */
    }
  }

  private publish(part: Partial<Snapshot>) {
    let places: Place[] = []
    try {
      places = parseSheet(applyOps(this.saved.values, this.saved.queue))
    } catch {
      /* a broken saved copy shows as empty until the sheet is read */
    }
    this.snap = { ...this.snap, places, readAt: this.saved.readAt, waiting: this.saved.queue.length, ...part }
    for (const fn of this.listeners) fn()
  }
}

function asError(e: unknown): BackendError {
  if (e instanceof BackendError) return e
  return new BackendError('failed', e instanceof Error ? e.message : String(e), true)
}

export function clearSaved(storage: Storage_) {
  storage.removeItem(KEY)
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
