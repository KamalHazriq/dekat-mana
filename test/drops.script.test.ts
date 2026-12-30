import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Filled } from '../src/data/autofill'
import { bridge } from '../src/data/bridge'
import { BackendError, type Backend } from '../src/data/backend'
import { DropBox } from '../src/data/drops'
import type { ReadPost } from '../src/data/posts'
import { ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

// The app's half and the real script together, where the other tests have a sheet that only behaves like it.

const posts: Record<string, Partial<Filled>> = {}
/** Runs while a post is being read. */
let meanwhile = () => {}
vi.mock('../src/data/posts', () => ({
  readLink: async (link: string): Promise<ReadPost> => (meanwhile(), {
    site: 'tiktok', link, info: null,
    filled: { name: '', others: [], spot: null, hint: '', category: 'food', cuisine: '', price: '', notes: '', hours: '', sure: true, clear: false, several: [], ...posts[link] },
  }),
}))

const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'visited', 'visited_at', 'source_link', 'source_tabs', 'hidden', 'area', 'place_id']
const FOODIES = ['No', 'Name', 'Area', 'Food', 'Done', 'Link']
const L = 'https://vt.tiktok.com/ZSabc/'
const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const rest = async (s: ListStore) => {
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 12; j++) await new Promise((ok) => setTimeout(ok, 0))
    await s.sync()
  }
}

let b: ReturnType<typeof loadBridge>
const open = (rows: Cell[][], typed: Cell[][] = []) => {
  b = loadBridge([[...HEAD], ...rows] as never, { tabs: { Foodies: [[...FOODIES], ...typed] as never } })
  vi.stubGlobal('fetch', async (_: string, r: RequestInit) => new Response(JSON.stringify(b.raw(r.body as string))))
  b.get(`drop=${b.call('dropkey').data.key}&link=${L}`)
}
/** Each phone has a memory of its own, so only one can be in hand. `away` puts it down, and `hand` takes it up again. */
function phone() {
  const disk = memory()
  vi.stubGlobal('localStorage', disk)
  const real = bridge({ url: 'https://script.google.com/macros/s/A/exec', key: b.key })
  const at = { on: true }
  const off = () => { if (!at.on) throw new BackendError('offline', 'no signal', true) }
  const backend: Backend = { ...real, sync: async () => (off(), real.sync!()), send: async (op) => (off(), real.send(op)), sendMany: async (ops) => (off(), real.sendMany!(ops)) }
  const store = new ListStore(backend, disk)
  const box = new DropBox(store, backend)
  let away = box.open()
  const hand = () => {
    vi.stubGlobal('localStorage', disk)
    away = box.open()
  }
  return { store, box, at, hand, away: () => away(), names: () => store.get().places.map((p) => p.name) }
}

beforeEach(() => {
  meanwhile = () => {}
  for (const k of Object.keys(posts)) delete posts[k]
})

describe('a shared link and the real script', () => {
  it('goes on the list, and Undo takes it off again', async () => {
    posts[L] = { name: 'Kedai Contoh', clear: true }
    open([])
    const a = phone()
    await rest(a.store)
    expect(a.names()).toEqual(['Kedai Contoh'])
    expect(b.call('sync').data.drops).toEqual([])
    a.box.undo(a.box.get().settled[0])
    await rest(a.store)
    expect(a.names()).toEqual([])
  })
  it('a place that was undone stays off when a second phone sends the same one later, also when the sheet only hid it', async () => {
    posts[L] = { name: 'Kedai Contoh', clear: true }
    // The name is typed in the person's own tab as well, so the script hides the row and does not delete it.
    open([], [[1, 'Kedai Contoh', 'Contoh', 'Nasi', false, '']])
    const second = phone()
    meanwhile = () => void (second.at.on = false)
    await rest(second.store)
    meanwhile = () => {}
    expect(second.names()).toEqual(['Kedai Contoh'])
    second.away()
    const a = phone()
    await rest(a.store)
    a.box.undo(a.box.get().settled[0])
    await rest(a.store)
    expect(a.names()).toEqual([])
    // Without this the script would have deleted the row, and there would be nothing to bring back.
    expect(b.grid[1][HEAD.indexOf('hidden')]).toBe(true)
    a.away()
    second.hand()
    second.at.on = true
    await rest(second.store)
    second.away()
    a.hand()
    await rest(a.store)
    expect(a.names()).toEqual([])
  })
  it('Undo takes the link off a place that was there already, also in the person’s own tab', async () => {
    posts[L] = { name: 'Zz Kopi', clear: true }
    open([['fo-00000001', 'Zz Kopi', 'food', 3.1, 101.6, false, '', '', 'Foodies', '', 'Contoh']], [[1, 'Zz Kopi', 'Contoh', 'Kopi', false, '']])
    const a = phone()
    await rest(a.store)
    expect(a.store.get().places[0].link).toBe(L)
    // Also when there is no signal just then, and the app was closed in between.
    a.at.on = false
    a.box.undo(a.box.get().settled[0])
    expect(a.store.get().places[0].link).toBe('')
    await rest(a.store)
    a.at.on = true
    await rest(a.store)
    expect(a.store.get().places[0].link).toBe('')
  })
  it('Undo takes the link off every row of a place that stands in the table twice', async () => {
    posts[L] = { name: 'Zz Kopi', clear: true }
    const row = (id: string, tab: string): Cell[] => [id, 'Zz Kopi', 'food', 3.1, 101.6, false, '', '', tab, '', 'Contoh', 'PLACE-1']
    open([row('fo-00000001', 'Foodies'), row('fo-00000002', 'Foodies')], [[1, 'Zz Kopi', 'Contoh', 'Kopi', false, '']])
    const a = phone()
    await rest(a.store)
    expect(a.store.get().places.map((p) => [p.ids.length, p.link])).toEqual([[2, L]])
    a.box.undo(a.box.get().settled[0])
    await rest(a.store)
    expect(a.store.get().places.map((p) => p.link)).toEqual([''])
    expect(b.call('sync').data.rows.slice(1).map((r: Cell[]) => r[HEAD.indexOf('source_link')])).toEqual(['', ''])
  })
  it('a link that the person typed in their own tab stays when it is cleared in the app', async () => {
    for (const typed of ['https://vt.tiktok.com/ZSmine/', L]) {
      open([['fo-00000001', 'Zz Kopi', 'food', 3.1, 101.6, false, '', L, 'Foodies', '', 'Contoh']], [[1, 'Zz Kopi', 'Contoh', 'Kopi', false, typed]])
      const link = () => b.call('sync').data.rows[1][HEAD.indexOf('source_link')]
      const patch = { source_link: '' }
      b.call('update', { ids: ['fo-00000001'], patch })
      expect(link()).toBe(typed)
      b.call('update', { ids: ['fo-00000001'], patch, took: 'https://vt.tiktok.com/ZSother/' })
      expect(link()).toBe(typed)
      // Only the person whose sheet it is takes anything out of their tab.
      b.call('update', { ids: ['fo-00000001'], patch, took: typed }, b.call('invite', { name: 'Mira', me: 'Danial' }).data.key)
      expect(link()).toBe(typed)
    }
  })
})
