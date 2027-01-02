import type { Cell } from '../lib/places'
import { BackendError, type Backend, type Candidate, type HoursReply, type Op, type People, type Reading, type TikTokInfo } from './backend'
import { saysElsewhere, searchDirectory, withArea } from './directory'
import type { Reply } from './finds'
import { searchOpenStreetMap } from './osm'

export interface Connection {
  url: string
  key: string
  /** Set in a link given to a friend: whose list it is. */
  owner?: string
}

/** Reads the code from the sheet's Dekat menu. Only a Google Apps Script address is accepted. */
export function readConnectCode(text: string): Connection | null {
  const m = text.trim().match(/dekat:([A-Za-z0-9_-]+)/)
  if (!m) return null
  try {
    const { u, k, o } = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))
    const ok =
      typeof u === 'string' && typeof k === 'string' &&
      /^https:\/\/script\.google\.com\/(?:[\w.-]+\/)*macros\/(?:[\w.-]+\/)*s\/[\w-]+\/exec$/.test(u) && k.length >= 32
    return ok ? { url: u, key: k, ...(typeof o === 'string' ? { owner: o.slice(0, 30) } : {}) } : null
  } catch {
    return null
  }
}

export function writeConnectCode({ url, key, owner }: Connection): string {
  return `dekat:${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ u: url, k: key, ...(owner === undefined ? {} : { o: owner }) })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

/** What follows # never leaves the browser, so the code reaches no server on its way to another phone. */
export const connectLink = (c: Connection) => `${location.origin}${location.pathname}#connect=${writeConnectCode(c)}`

/** Takes the code out of a connect link, and out of the address bar and history with it. */
export function takeConnectLink(): Connection | null {
  if (!location.hash.startsWith('#connect=')) return null
  let text = location.hash.slice(9)
  try {
    text = decodeURIComponent(text)
  } catch {
    /* a stray % is fine */
  }
  const c = readConnectCode(text)
  history.replaceState(null, '', location.pathname + location.search)
  return c
}

/** For an action the script in the sheet does not have yet. */
const oldScript = (e: unknown): never => {
  if (e instanceof BackendError && e.message === 'Unknown action.') throw new BackendError(e.code, 'The script in your sheet has to be updated first.', false)
  throw e
}

export function bridge({ url, key }: Connection): Backend {
  async function call<T>(action: string, args: object = {}, patience = 30_000): Promise<T> {
    let res: Response
    let body: { ok: boolean; data?: T; error?: string; message?: string }
    try {
      // text/plain keeps this a simple request: Apps Script cannot answer a CORS preflight.
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...args, action, key }),
        signal: AbortSignal.timeout(patience),
      })
    } catch {
      throw new BackendError('offline', 'Could not reach your sheet.', true, navigator.onLine !== false)
    }
    try {
      body = await res.json()
    } catch {
      // Google answers with a web page when the script is not deployed for "Anyone".
      throw new BackendError('not_deployed', 'The sheet answered with a web page, not your list. Check that the web app is deployed with access set to "Anyone".', true)
    }
    if (!body.ok) {
      const code = body.error ?? 'failed'
      const retry = ['busy', 'failed', 'bad_key', 'no_tab', 'no_headings'].includes(code)
      throw new BackendError(code, body.message ?? 'The sheet refused that.', retry)
    }
    return body.data as T
  }

  const wire = (op: Op): { action: string } & Record<string, unknown> =>
    op.type === 'add' ? { action: 'add', row: op.row, from: op.from, drop: op.drop }
    : op.type === 'update' ? { action: 'update', ids: op.ids, patch: op.patch, stamps: op.stamps, took: op.took }
    : op.type === 'link' ? { action: 'link', tab: op.tab, keys: op.keys, id: op.id || '-' }
    : op.type === 'dropped' ? { action: 'dropped', ids: op.ids }
    : { action: 'remove', id: op.id, stamps: op.stamps }

  return {
    canRemove: true,
    list: () => call<Cell[][]>('list'),
    async sync() {
      try {
        return await call<Reading>('sync')
      } catch (e) {
        // The script in the sheet is from before it knew about the other tabs.
        if (!(e instanceof BackendError) || e.code !== 'bad_request') throw e
        return { rows: await call<Cell[][]>('list'), fresh: [], tabs: {} }
      }
    },
    async send(op: Op) {
      const { action, ...args } = wire(op)
      await call(action, args)
    },
    sendMany: async (ops) => (await call<{ said: string[] }>('many', { ops: ops.map(wire) })).said,
    async lookup(query, near) {
      const own = await searchDirectory(query, near).catch(() => [])
      if (own.length >= 3 && !saysElsewhere(query, near)) return own
      const google = await call<Candidate[]>('lookup', { query, near })
      if (google.some((c) => c.exact)) return withArea([...google, ...own], query, near)
      // Google's geocoder knows addresses better than small shops, so ask a second map too.
      const osm = await searchOpenStreetMap(query, near).catch(() => [])
      return withArea([...own, ...osm, ...google], query, near)
    },
    tiktok: (link) => call<TikTokInfo>('tiktok', { url: link }),
    youtube: (link) => call<TikTokInfo>('youtube', { url: link }).catch(oldScript),
    dropAddress: async (fresh) => `${url}?drop=${(await call<{ key: string }>('dropkey', { fresh }).catch(oldScript)).key}&link=`,
    expandMapsLink: async (link) => (await call<{ url: string }>('mapslink', { url: link })).url,
    trending: (topic, area, how) => call<Reply>('trending', { topic, area, ...how }, 150_000),
    people: () => call<People>('people').catch(oldScript),
    invite: (name, me) => call<{ name: string; me: string; key: string }>('invite', { name, me }).catch(oldScript),
    uninvite: (name) => call<void>('uninvite', { name }),
    async hours(place) {
      return call<HoursReply>('hours', place, 90_000).catch(oldScript)
    },
  }
}
