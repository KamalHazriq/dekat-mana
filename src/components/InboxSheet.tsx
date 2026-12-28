import { useMemo, useState } from 'react'
import type { Backend, FreshRow, Op } from '../data/backend'
import { linkOps, locate, newRow, sortInbox, type InboxRow } from '../data/inbox'
import type { Point } from '../lib/geo'
import type { Place } from '../lib/places'
import { Button, heading, Sheet } from './ui'

const keyOf = (r: InboxRow) => `${r.item.tab}|${r.item.key}`

/** Finds where each new name is, a few at a time, then adds them all. Used by the review and for short lists. */
export async function addFresh(items: FreshRow[], backend: Backend, near: Point | null, onDone: (n: number) => void): Promise<Op[]> {
  const ops: Op[] = []
  const wait = [...items]
  let done = 0
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let item = wait.shift(); item; item = wait.shift()) {
        ops.push(newRow(item, await locate(item, backend, near).catch(() => null)))
        onDone(++done)
      }
    }),
  )
  return ops
}

/** Names typed into the sheet by hand that the app has not seen, sorted into "already have it" and "new". */
export function InboxSheet({ fresh, places, tabs, backend, near, onApply, onClose }: {
  fresh: FreshRow[]
  places: Place[]
  tabs: Record<string, string[]>
  backend: Backend
  near: Point | null
  onApply: (ops: Op[], added: number, joined: number) => void
  onClose: () => void
}) {
  // Worked out once: the list must not move under a finger while the sheet is read again.
  const [rows] = useState(() => sortInbox(fresh, places, tabs))
  /** Unticked rows. A pair becomes a new place, a new name is left out. */
  const [off, setOff] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState<number | null>(null)
  const known = useMemo(() => rows.filter((r) => r.same), [rows])
  const unknown = useMemo(() => rows.filter((r) => !r.same), [rows])
  const on = (r: InboxRow) => !off.has(keyOf(r))
  const adds = [...known.filter((r) => !on(r)), ...unknown.filter(on)]
  const pairs = known.filter(on)
  const flip = (list: InboxRow[], tick: boolean) =>
    setOff((old) => {
      const next = new Set(old)
      for (const r of list) tick ? next.delete(keyOf(r)) : next.add(keyOf(r))
      return next
    })

  async function apply() {
    setBusy(0)
    const links = pairs.flatMap((r) => (r.same ? linkOps({ ...r, same: r.same }) : []))
    const left = new Map<string, string[]>()
    for (const r of unknown) if (!on(r)) left.set(r.item.tab, [...(left.get(r.item.tab) ?? []), r.item.key])
    const skips: Op[] = [...left].map(([tab, keys]) => ({ type: 'link', tab, keys, id: '' }))
    onApply([...links, ...skips, ...(await addFresh(adds.map((r) => r.item), backend, near, setBusy))], adds.length, pairs.length)
  }

  return (
    <Sheet
      title="New in your sheet"
      onClose={onClose}
      footer={
        <Button look="main" className="tnum w-full text-[1.1875rem]" disabled={busy !== null} onClick={() => void apply()}>
          {busy !== null ? `Finding where they are, ${busy} of ${adds.length}` : adds.length ? `Add ${adds.length} ${adds.length === 1 ? 'place' : 'places'}` : 'Done'}
        </Button>
      }
    >
      {unknown.length > 0 && (
        <Group title="Not in the app yet" about="Untick any you do not want. They stay in your sheet." rows={unknown} on={on} onFlip={flip}
          detail={(r) => [r.item.area, r.item.what, r.item.price].filter(Boolean).join(', ') || r.item.tab} />
      )}
      {known.length > 0 && (
        <Group title="You seem to have these" about="Ticked means it is the same place. Untick one to add it as a new place." rows={known} on={on} onFlip={flip}
          detail={(r) => `In the app as “${r.same!.name}”`} />
      )}
    </Sheet>
  )
}

function Group({ title, about, rows, on, onFlip, detail }: {
  title: string
  about: string
  rows: InboxRow[]
  on: (r: InboxRow) => boolean
  onFlip: (rows: InboxRow[], tick: boolean) => void
  detail: (r: InboxRow) => string
}) {
  const all = rows.every(on)
  return (
    <section className="@container mb-7 last:mb-2">
      <div className="flex items-center justify-between gap-4 @max-[15rem]:flex-wrap @max-[15rem]:gap-y-0">
        <h3 className={heading}>{title} <span className="tnum font-normal text-muted">{rows.length}</span></h3>
        <Button look="quiet" className="-mr-4 shrink-0 @max-[15rem]:mr-0 @max-[15rem]:-ml-4" onClick={() => onFlip(rows, !all)}>{all ? 'Untick all' : 'Tick all'}</Button>
      </div>
      <p className="mb-2 text-[0.9375rem] leading-snug text-muted">{about}</p>
      <ul className="divide-y divide-rule border-y border-rule">
        {rows.map((r) => (
          <li key={keyOf(r)}>
            <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2 @max-[9rem]:flex-wrap @max-[9rem]:gap-y-2 active:opacity-70">
              <span className="min-w-0 flex-1 leading-snug @max-[9rem]:basis-full">
                <span className="line-clamp-2 @max-[15rem]:line-clamp-none font-bold">{r.item.name}</span>
                <span className="line-clamp-1 @max-[15rem]:line-clamp-none text-[0.9375rem] text-muted">{detail(r)}</span>
              </span>
              <input type="checkbox" className="tick" checked={on(r)} onChange={(e) => onFlip([r], e.target.checked)} />
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}
