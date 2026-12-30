import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Filled } from '../src/data/autofill'
import { BackendError, type Backend, type Drop, type Op } from '../src/data/backend'
import { DropBox } from '../src/data/drops'
import type { ReadPost } from '../src/data/posts'
import { applyOps, ListStore } from '../src/data/store'
import { idFrom, type Cell } from '../src/lib/places'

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
/** One phone that opens the app. */
function phone(backend: Backend) {
  const store = new ListStore(backend, memory())
  const box = new DropBox(store, backend)
  const said: string[][] = []
  box.onAdded = (a) => said.push(a.map((s) => s.name))
  return { store, box, said, close: box.open() }
}
const names = (rows: Cell[][]) => rows.slice(1).map((r) => r[1])

describe('links shared from another app', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memory())
    for (const k of Object.keys(posts)) delete posts[k]
    asked.length = 0
    gate = null
  })

  it('puts a clear place on the list, says so, and lets go of the link', async () => {
    posts[`${L}a`] = { name: 'Warung Contoh', spot: spot('Warung Contoh'), clear: true, price: 'RM12', notes: 'Sedap' }
    const { f, backend } = sheet([drop('a')])
    const p = phone(backend)
    await p.store.sync()
    await quiet(p.store)
    expect(names(f.values)).toEqual(['Warung Contoh'])
    expect(f.drops).toEqual([])
    expect(p.said).toEqual([['Warung Contoh']])
    expect(p.box.get()).toMatchObject({ reading: 0, asking: [], settled: [{ name: 'Warung Contoh', before: false }] })
    expect(f.sent[0]).toMatchObject({ type: 'add', drop: 'a', row: { source_link: `${L}a`, price_raw: 'RM12', notes: 'Sedap', geo_confidence: 'high' } })
    p.box.told()
    expect(p.box.get().settled).toEqual([])
  })

  it('can still undo from the message at the bottom, after the list of links was closed', async () => {
    posts[`${L}a`] = { name: 'Warung Contoh', spot: spot('Warung Contoh'), clear: true }
    const { f, backend } = sheet([drop('a')])
    const p = phone(backend)
    await quiet(p.store)
    const [one] = p.box.get().settled
    p.box.told()
    p.box.undo(one)
    await quiet(p.store)
    expect(names(f.values)).toEqual([])
    expect(p.box.get()).toMatchObject({ asking: [{ drop: { id: 'a' } }], settled: [] })
    // Twice does no more than once.
    p.box.undo(one)
    expect(p.box.get().asking).toHaveLength(1)
  })

  it('knows a YouTube video that is on the list under another form of its link', async () => {
    const link = 'https://www.youtube.com/watch?v=contohVid01'
    posts[link] = { name: 'Nama Lain', spot: spot('Nama Lain', 4), clear: true }
    const { f, backend } = sheet([{ id: 'y', link, at: '2026-12-29' }], [['fo-1', 'Kedai Tiub', 3, 101, 'https://youtu.be/contohVid01?si=x', false, 'App', 'Contoh']])
    const p = phone(backend)
    await quiet(p.store)
    expect(names(f.values)).toEqual(['Kedai Tiub'])
    expect(f.drops).toEqual([])
  })

  it('asks when the post is not clear, and never reads it twice', async () => {
    posts[`${L}b`] = { name: 'Kopi Entah', others: [{ name: 'Kopi Satu', spot: spot('Kopi Satu') }] }
    const { f, backend } = sheet([drop('b')])
    const p = phone(backend)
    await quiet(p.store)
    await quiet(p.store)
    expect(names(f.values)).toEqual([])
    expect(f.drops).toHaveLength(1)
    expect(asked).toHaveLength(1)
    p.close()
    // The app is closed and opened again.
    const again = phone(backend)
    await quiet(again.store)
    expect(asked).toHaveLength(1)
    const [a] = again.box.get().asking
    again.box.add(a, [{ name: 'Kopi Satu', spot: spot('Kopi Satu') }])
    await quiet(again.store)
    expect(names(f.values)).toEqual(['Kopi Satu'])
    expect(f.drops).toEqual([])
    expect(again.box.get()).toMatchObject({ asking: [], settled: [{ name: 'Kopi Satu' }] })
  })

  it('does not trust the copy on the phone about which links wait', async () => {
    posts[`${L}c`] = { name: 'Lama', spot: spot('Lama'), clear: true }
    const { f, backend } = sheet([drop('c')])
    f.online = false
    const p = phone(backend)
    await quiet(p.store)
    expect(asked).toEqual([])
    expect(p.box.get().reading).toBe(0)
  })

  it('saves the ticked places of one post together', async () => {
    const all = ['Satu', 'Dua Kopi', 'Tiga'].map((n, i) => ({ name: `Kedai ${n}`, spot: spot(`Kedai ${n}`, 3 + i, 101) }))
    posts[`${L}d`] = { name: 'Kedai Satu', spot: all[0].spot, clear: true, several: all, price: 'RM9' }
    const { f, backend } = sheet([drop('d')])
    const p = phone(backend)
    await quiet(p.store)
    expect(p.box.get().asking).toHaveLength(1)
    p.box.add(p.box.get().asking[0], [all[0], all[2]])
    await quiet(p.store)
    expect(names(f.values)).toEqual(['Kedai Satu', 'Kedai Tiga'])
    expect(f.sent.map((o) => o.type)).toEqual(['add', 'add', 'dropped'])
    // What the post says about price is not about each of them.
    expect(f.sent[0]).toMatchObject({ row: { price_raw: '' } })
    p.box.undo(p.box.get().settled[0])
    await quiet(p.store)
    expect(names(f.values)).toEqual(['Kedai Tiga'])
    expect(p.box.get()).toMatchObject({ asking: [], settled: [{ name: 'Kedai Tiga' }] })
  })

  it('asks again after Undo, and the next answer still reaches the sheet', async () => {
    posts[`${L}e`] = { name: 'Salah', spot: spot('Salah'), clear: true, others: [{ name: 'Betul', spot: spot('Betul') }] }
    const { f, backend } = sheet([drop('e')])
    const p = phone(backend)
    await quiet(p.store)
    p.box.undo(p.box.get().settled[0])
    await quiet(p.store)
    expect(names(f.values)).toEqual([])
    expect(p.box.get()).toMatchObject({ settled: [], asking: [{ drop: { id: 'e' } }] })
    p.box.add(p.box.get().asking[0], [{ name: 'Betul', spot: spot('Betul') }])
    await quiet(p.store)
    expect(names(f.values)).toEqual(['Betul'])
  })

  it('knows a place that is on the list, but not another branch of it', async () => {
    posts[`${L}f`] = { name: 'Zz Kopi', spot: spot('Zz Kopi', 3.1, 101.6), clear: true }
    posts[`${L}g`] = { name: 'Zz Kopi', spot: spot('Zz Kopi', 3.3, 101.9), clear: true }
    const { f, backend } = sheet([drop('f'), drop('g')], [['ca-1', 'Zz Kopi', 3.1001, 101.6001, '', false, 'App', 'Contoh']])
    const p = phone(backend)
    await quiet(p.store)
    expect(p.box.get().settled).toMatchObject([{ id: 'ca-1', before: true }, { before: false }])
    expect(p.said).toEqual([['Zz Kopi']])
    expect(f.values).toHaveLength(3)
    // It had no link of its own yet.
    expect(f.values[1][4]).toBe(`${L}f`)
    expect(f.drops).toEqual([])
  })

  it('makes one row when two phones read the same link at the same moment', async () => {
    posts[`${L}h`] = { name: 'Bersama', spot: spot('Bersama'), clear: true }
    const { f, backend } = sheet([drop('h')])
    let go = () => {}
    gate = new Promise((ok) => (go = ok))
    const [a, b] = [phone(backend), phone(backend)]
    await a.store.sync()
    await b.store.sync()
    go()
    await quiet(a.store)
    await quiet(b.store)
    await quiet(a.store)
    expect(names(f.values)).toEqual(['Bersama'])
    expect(names(f.values)).toHaveLength(1)
    expect(a.store.get().places).toHaveLength(1)
    expect(b.store.get().places).toHaveLength(1)
  })

  it('tries again when a post gives no answer, and asks in the end', async () => {
    vi.useFakeTimers()
    try {
      posts[`${L}i`] = 'no answer'
      const { backend } = sheet([drop('i')])
      const p = phone(backend)
      await vi.advanceTimersByTimeAsync(10)
      await p.store.sync()
      await vi.advanceTimersByTimeAsync(10)
      expect(asked).toHaveLength(1)
      expect(p.box.get()).toMatchObject({ reading: 1, asking: [] })
      await vi.advanceTimersByTimeAsync(3 * 61_500)
      expect(asked).toHaveLength(3)
      expect(p.box.get()).toMatchObject({ reading: 0, asking: [{ filled: null }] })
    } finally {
      vi.useRealTimers()
    }
  })

  it('throws a link away, and brings it back', async () => {
    posts[`${L}j`] = 'closed'
    const { f, backend } = sheet([drop('j')])
    const p = phone(backend)
    await quiet(p.store)
    const back = p.box.skip(p.box.get().asking[0])
    await quiet(p.store)
    expect(f.drops).toEqual([])
    expect(p.box.get().asking).toEqual([])
    back()
    expect(p.box.get().asking).toHaveLength(1)
    await quiet(p.store)
    expect(p.box.get().asking).toHaveLength(1)
  })

  it('forgets a question that was answered on another phone', async () => {
    posts[`${L}k`] = 'closed'
    const { f, backend } = sheet([drop('k')])
    const p = phone(backend)
    await quiet(p.store)
    expect(p.box.get().asking).toHaveLength(1)
    f.drops = []
    await quiet(p.store)
    expect(p.box.get().asking).toEqual([])
  })

  it('keeps what a second window on the same phone wrote', async () => {
    posts[`${L}l`] = { name: 'Salah', spot: spot('Salah'), clear: true }
    posts[`${L}m`] = 'closed'
    const { f, backend } = sheet([drop('l')])
    const [a, b] = [phone(backend), phone(backend)]
    await quiet(a.store)
    await quiet(b.store)
    a.box.undo(a.box.get().settled[0])
    await quiet(a.store)
    // The other window reads one more link, and writes down that it has to be asked about.
    f.drops = [drop('m')]
    await quiet(b.store)
    a.close()
    b.close()
    const later = phone(backend)
    await quiet(later.store)
    expect(later.box.get().asking.map((x) => x.drop.id).sort()).toEqual(['l', 'm'])
    expect(names(f.values)).toEqual([])
  })

  it('stays away with a script that knows nothing of links', async () => {
    const { f, backend } = sheet([])
    f.drops = undefined
    const p = phone(backend)
    await quiet(p.store)
    expect(p.store.get().drops).toBeNull()
    expect(p.box.get()).toEqual({ reading: 0, asking: [], settled: [] })
  })
})

describe('the id of a place that came from a link', () => {
  it('is always the same for the same words, and has the form the sheet takes', () => {
    expect(idFrom('food', 'a1b2|warung')).toBe(idFrom('food', 'a1b2|warung'))
    const all = new Set(Array.from({ length: 5000 }, (_, i) => idFrom('cafe', `drop${i}|kedai kopi`)))
    expect(all.size).toBe(5000)
    for (const id of all) expect(id).toMatch(/^ca-[0-9a-f]{8}$/)
  })

  it('one that was typed says what it became while others wait, and Undo asks about it again', async () => {
    const row = (id: string, name: string) => ({ id, name, category: 'food' as const, source_link: L + 'a' })
    const { f, backend } = sheet([drop('a'), drop('b')])
    const { store, box } = phone(backend)
    await quiet(store)
    expect(box.get().asking).toHaveLength(2)
    const save = (at: number, r: ReturnType<typeof row>) => {
      store.change({ type: 'add', row: r })
      return box.typed(box.get().asking[at], [r])
    }
    expect(save(0, row('fo-00000001', 'Kedai Taip')).more).toBe(true)
    expect(box.get()).toMatchObject({ asking: [{ drop: { id: 'b' } }], settled: [{ id: 'fo-00000001', name: 'Kedai Taip', before: false }] })
    box.undo(box.get().settled[0])
    await quiet(store)
    expect(names(f.values)).toEqual([])
    expect(box.get().asking.map((a) => a.drop.id)).toEqual(['b', 'a'])
    // The last one: nothing is left to look at, so its message has the Undo.
    save(0, row('fo-00000002', 'Kedai Dua'))
    const last = save(0, row('fo-00000003', 'Kedai Tiga'))
    expect(last.more).toBe(false)
    expect(box.get().asking).toEqual([])
    last.back()
    expect(box.get().asking.map((a) => a.drop.id)).toEqual(['a'])
    await quiet(store)
    expect(f.drops).toEqual([])
  })
})
