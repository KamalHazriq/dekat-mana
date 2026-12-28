import type { Connection } from '../data/bridge'

type Shelf = Pick<Storage, 'getItem'>
const read = <T>(text: string | null | undefined): T | null => {
  try {
    return JSON.parse(text ?? 'null') as T | null
  } catch {
    return null
  }
}

export interface Replaces {
  /** Changes on this phone that no sheet has yet. */
  waiting: number
  /** Whether a sheet is connected already. Without one the list lives on this phone alone. */
  sheet: boolean
}

/** What of one's own a connection would take the place of, or null when there is nothing to ask about. */
export function replaces(storage: Shelf | null, next: Connection): Replaces | null {
  // A friend's list opens beside one's own.
  if (!storage || next.owner !== undefined) return null
  let mine = read<Connection>(storage.getItem('dekat.connection'))
  let list = storage.getItem('dekat.list')
  if (mine?.owner !== undefined) {
    // While a friend's list is open, one's own is put aside.
    const aside = read<{ connection: string | null; list: string | null }>(storage.getItem('dekat.aside'))
    mine = read<Connection>(aside?.connection)
    list = aside?.list ?? null
  }
  if (mine && mine.url === next.url && mine.key === next.key) return null
  const queue = read<{ queue?: unknown }>(list)?.queue
  const waiting = Array.isArray(queue) ? queue.length : 0
  return mine || waiting ? { waiting, sheet: Boolean(mine) } : null
}
