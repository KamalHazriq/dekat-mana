import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Filled } from '../src/data/autofill'
import { BackendError, type Backend, type Drop, type Op } from '../src/data/backend'
import { DropBox } from '../src/data/drops'
import type { ReadPost } from '../src/data/posts'
import { applyOps, ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'

/** What each made-up link says. */
const posts: Record<string, Partial<Filled> | 'no answer' | 'closed'> = {}
const asked: string[] = []
let gate: Promise<void> | null = null
vi.mock('../src/data/posts', () => ({
  readLink: async (link: string): Promise<ReadPost> => {
    asked.push(link)
    if (gate) await gate
    const p = posts[link]
    if (typeof p === 'string') return { site: 'tiktok', link, info: null, filled: null, why: p }
    return { site: 'tiktok', link, info: null, filled: { name: '', others: [], spot: null, hint: '', category: 'food', cuisine: '', price: '', notes: '', hours: '', sure: true, clear: false, several: [], ...p } }
  },
}))

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const spot = (name: string, lat = 3.1, lng = 101.6) => ({ name, lat, lng, address: 'Jalan 1', placeId: '', area: 'Contoh', city: 'Contoh', exact: true })
const HEAD = ['id', 'name', 'lat', 'lng', 'source_link', 'visited', 'source_tabs', 'area']
const L = 'https://vt.tiktok.com/'

/** A sheet with links waiting, that treats them the way the script does. */
function sheet(drops: Drop[], rows: Cell[][] = []) {
  const f = { values: [HEAD, ...rows] as Cell[][], drops: drops as Drop[] | undefined, online: true, sent: [] as Op[] }
  const take = (op: Op) => {
    f.sent.push(op)
    if (op.type === 'add' && op.drop && !f.drops?.some((d) => d.id === op.drop)) return
    if (op.type === 'dropped') f.drops = f.drops?.filter((d) => !op.ids.includes(d.id))
    else f.values = applyOps(f.values, [op])
  }
  const backend: Backend = {
    canRemove: true,
    list: async () => f.values,
    async sync() {
      if (!f.online) throw new BackendError('offline', 'no signal', true)
      return { rows: f.values, fresh: [], tabs: {}, drops: f.drops }
    },
    send: async (op) => take(op),
    sendMany: async (ops) => (ops.forEach(take), ops.map(() => '')),
  }
  return { f, backend }
}
const drop = (id: string): Drop => ({ id, link: L + id, at: '2026-12-29' })
const quiet = async (s: ListStore) => {
  for (let i = 0; i < 12; i++) await new Promise((ok) => setTimeout(ok, 0))
  await s.sync()
  for (let i = 0; i < 12; i++) await new Promise((ok) => setTimeout(ok, 0))
}
/** One phone that opens the app. `disk` is what it kept the last time. */
function phone(own: Backend, disk = memory()) {
  const at = { on: true }
  const off = () => { if (!at.on) throw new BackendError('offline', 'no signal', true) }
  const backend: Backend = { ...own, sync: async () => (off(), own.sync!()), send: async (op) => (off(), own.send(op)), sendMany: async (ops) => (off(), own.sendMany!(ops)) }
  const store = new ListStore(backend, disk)
  const box = new DropBox(store, backend)
  const said: string[][] = []
  box.onAdded = (a) => said.push(a.map((s) => s.name))
  return { store, box, said, disk, at, close: box.open() }
}
const names = (rows: Cell[][]) => rows.slice(1).map((r) => r[1])

/** What each phone keeps for itself. The app reads it from one place, so it is changed over when another phone is in hand. */
const own = () => { const m = memory(); vi.stubGlobal('localStorage', m); return m }
const hand = (m: ReturnType<typeof memory>) => vi.stubGlobal('localStorage', m)

beforeEach(() => {
  vi.stubGlobal('localStorage', memory())
  for (const k of Object.keys(posts)) delete posts[k]
  asked.length = 0
  gate = null
})

describe('two phones and a link', () => {
  it('a place undone before it was sent does not come back from the other phone', async () => {
    posts[`${L}a`] = { name: 'Salah', spot: spot('Salah'), clear: true }
    const { f, backend } = sheet([drop('a')])
    let go = () => {}
    gate = new Promise((ok) => (go = ok))
    const mine = own()
    const a = phone(backend)
    await a.store.sync()
    // The signal goes while the post is being read, so the place is only on this phone.
    a.at.on = false
    go()
    await quiet(a.store)
    expect(a.store.get().places.map((p) => p.name)).toEqual(['Salah'])
    a.box.undo(a.box.get().settled[0])
    await quiet(a.store)
    expect(a.store.get().places).toEqual([])
    // The other phone finds the same link.
    own()
    const b = phone(backend)
    await quiet(b.store)
    hand(mine)
    a.at.on = true
    await quiet(a.store)
    await quiet(b.store)
    expect(names(f.values)).toEqual([])
    expect(a.box.get().asking).toHaveLength(1)
  })
  it('places that a person ticked with no signal are not left out because the other phone threw the link away', async () => {
    const all = ['Satu', 'Dua'].map((n, i) => ({ name: `Kedai ${n}`, spot: spot(`Kedai ${n}`, 3 + i) }))
    posts[`${L}b`] = { name: 'Kedai Satu', several: all }
    const { f, backend } = sheet([drop('b')])
    const mine = own()
    const a = phone(backend)
    await quiet(a.store)
    own()
    const b = phone(backend)
    await quiet(b.store)
    hand(mine)
    a.at.on = false
    a.box.add(a.box.get().asking[0], all)
    await quiet(a.store)
    b.box.skip(b.box.get().asking[0])
    await quiet(b.store)
    a.at.on = true
    await quiet(a.store)
    expect(names(f.values)).toEqual(['Kedai Satu', 'Kedai Dua'])
  })
})

describe('two windows of one phone', () => {
  it('do not lose the question that came back after Undo', async () => {
    posts[`${L}a`] = { name: 'Salah', spot: spot('Salah'), clear: true }
    posts[`${L}b`] = 'closed'
    const { f, backend } = sheet([drop('a')])
    const disk = memory()
    const one = phone(backend, disk), two = phone(backend, disk)
    await quiet(one.store)
    await quiet(two.store)
    one.box.undo(one.box.get().settled[0])
    await quiet(one.store)
    expect(one.box.get().asking).toHaveLength(1)
    // The other window reads the next link and keeps it.
    f.drops = [drop('b')]
    await quiet(two.store)
    one.close()
    two.close()
    const again = phone(backend, disk)
    await quiet(again.store)
    expect(again.box.get().asking.map((x) => x.drop.id).sort()).toEqual(['a', 'b'])
  })
})

describe('which place a link is', () => {
  it('two map links that differ only after the question mark are two places', async () => {
    const [x, y] = ['https://maps.google.com/?cid=1111', 'https://maps.google.com/?cid=2222']
    posts[x] = { name: 'Kedai Peta', spot: spot('Kedai Peta', 3.1), clear: true }
    posts[y] = { name: 'Taman Lain', spot: spot('Taman Lain', 3.4), clear: true }
    const { f, backend } = sheet([{ id: 'a', link: x, at: '' }, { id: 'b', link: y, at: '' }])
    const p = phone(backend)
    await quiet(p.store)
    await quiet(p.store)
    expect(names(f.values)).toEqual(['Kedai Peta', 'Taman Lain'])
  })
  it('two branches with one name in one post are both saved', async () => {
    const all = [{ name: 'Kopi Cawangan', spot: spot('Kopi Cawangan', 3.1) }, { name: 'Kopi Cawangan', spot: spot('Kopi Cawangan', 3.4) }]
    posts[`${L}a`] = { name: 'Kopi Cawangan', several: all }
    const { f, backend } = sheet([drop('a')])
    const p = phone(backend)
    await quiet(p.store)
    p.box.add(p.box.get().asking[0], all)
    await quiet(p.store)
    expect(names(f.values)).toHaveLength(2)
  })
  it('Undo of a place that was on the list already takes the link off it too', async () => {
    posts[`${L}a`] = { name: 'Zz Kopi', spot: spot('Zz Kopi'), clear: true }
    const { f, backend } = sheet([drop('a')], [['ca-1', 'Zz Kopi', 3.1001, 101.6001, '', false, 'App', 'Contoh']])
    const p = phone(backend)
    await quiet(p.store)
    expect(f.values[1][4]).toBe(`${L}a`)
    p.box.undo(p.box.get().settled[0])
    await quiet(p.store)
    expect(f.values[1][4]).toBe('')
  })
})

describe('a phone that goes to another list', () => {
  it('does not ask there about a link of the list before', async () => {
    posts[`${L}a`] = { name: 'Salah', spot: spot('Salah'), clear: true }
    const p = phone(sheet([drop('a')]).backend)
    await quiet(p.store)
    p.box.undo(p.box.get().settled[0])
    await quiet(p.store)
    p.close()
    p.store.close()
    localStorage.setItem('dekat.connection', JSON.stringify({ url: 'https://sheet.example/two' }))
    const next = phone(sheet([]).backend)
    await quiet(next.store)
    expect(next.box.get().asking).toEqual([])
  })
})
