import type { Connection } from './bridge'

/**
 * Somebody else's list is opened beside one's own, never mixed with it. While it is
 * open, one's own list, with any changes still to be sent, is put aside on this phone.
 */
interface Aside {
  connection: string | null
  fromFile: string | null
  list: string | null
}
type Shelf = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const PLACES = { connection: 'dekat.connection', fromFile: 'dekat.fromFile', list: 'dekat.list' } as const
const ASIDE = 'dekat.aside'

const read = <T>(storage: Shelf, key: string): T | null => {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}
const put = (storage: Shelf, key: string, value: string | null) => (value === null ? storage.removeItem(key) : storage.setItem(key, value))

/** A connection to a list that belongs to somebody else says whose it is. */
export const isGuest = (c: Connection | null) => c?.owner !== undefined

/** Opens a friend's list. Opening the same one again changes nothing. */
export function visit(storage: Shelf, next: Connection) {
  const now = read<Connection>(storage, PLACES.connection)
  if (now?.key === next.key) return put(storage, PLACES.connection, JSON.stringify(next))
  if (!isGuest(now)) {
    const mine: Aside = { connection: storage.getItem(PLACES.connection), fromFile: storage.getItem(PLACES.fromFile), list: storage.getItem(PLACES.list) }
    put(storage, ASIDE, JSON.stringify(mine))
  }
  put(storage, PLACES.list, null)
  put(storage, PLACES.fromFile, null)
  put(storage, PLACES.connection, JSON.stringify(next))
}

/** Back to one's own list, as it was left. */
export function goHome(storage: Shelf): { connection: Connection | null; fromFile: number } {
  const mine = read<Aside>(storage, ASIDE)
  for (const k of ['connection', 'fromFile', 'list'] as const) put(storage, PLACES[k], mine?.[k] ?? null)
  put(storage, ASIDE, null)
  return { connection: read<Connection>(storage, PLACES.connection), fromFile: read<number>(storage, PLACES.fromFile) ?? 0 }
}
