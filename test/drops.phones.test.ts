import { AsyncLocalStorage } from 'node:async_hooks'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Filled } from '../src/data/autofill'
import { BackendError, type Backend, type Drop, type Op } from '../src/data/backend'
import { bridge } from '../src/data/bridge'
import { DropBox } from '../src/data/drops'
import type { ReadPost } from '../src/data/posts'
import { applyOps, ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

/** What each made-up link says. */
const posts: Record<string, Partial<Filled> | 'no answer' | 'closed'> = {}
const asked: string[] = []
let gate: Promise<void> | null = null
let slow = async () => {}
let answer = (link: string) => posts[link]
vi.mock('../src/data/posts', () => ({
  readLink: async (link: string): Promise<ReadPost> => {
    asked.push(link)
    if (gate) await gate
    await slow()
    const p = answer(link)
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
  slow = async () => {}
  answer = (link) => posts[link]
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

describe('two people who answer the same question', () => {
  it('make one row of it, also when their phones find the shop a few steps apart', async () => {
    posts[`${L}a`] = { name: '', others: [{ name: 'Kopi Cuba', spot: null }] }
    const { f, backend } = sheet([drop('a')])
    const mine = own()
    const a = phone(backend)
    await quiet(a.store)
    own()
    const b = phone(backend)
    await quiet(b.store)
    b.box.add(b.box.get().asking[0], [{ name: 'Kopi Cuba', spot: spot('Kopi Cuba', 3.1004) }])
    hand(mine)
    a.at.on = false
    a.box.add(a.box.get().asking[0], [{ name: 'Kopi Cuba', spot: spot('Kopi Cuba', 3.1006) }])
    await quiet(b.store)
    a.at.on = true
    await quiet(a.store)
    expect(names(f.values)).toEqual(['Kopi Cuba'])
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

describe('a place that was undone and is picked again', () => {
  const COLS = ['id', 'name', 'category', 'area', 'lat', 'lng', 'visited', 'rating', 'source_link', 'source_tabs', 'hidden', 'people']
  it.each([['deleted its row', false], ['only hid its row, because a friend had written about it', true]])('is there again, once, when the script %s', async (_, friend) => {
    const b = loadBridge([[...COLS]])
    const url = 'https://sheet.test/x'
    vi.stubGlobal('fetch', async (_url: string, how: { body: string }) => { const said = b.raw(how.body); return { json: async () => said } })
    b.get(`drop=${b.call('dropkey').data.key}&link=${L}a`)
    posts[`${L}a`] = { name: 'Kopi Cuba', spot: spot('Kopi Cuba'), clear: true }
    const p = phone(bridge({ url, key: b.key }))
    await quiet(p.store)
    const row = () => b.grid.slice(1).map((r) => [r[1], String(r[10])])
    expect(row()).toEqual([['Kopi Cuba', '']])
    if (friend) {
      const aina = b.call('invite', { name: 'Aina', me: 'Siti' }).data.key
      expect(b.call('update', { ids: [b.grid[1][0]], patch: { visited: true, rating: 4 } }, aina).ok).toBe(true)
      await quiet(p.store)
    }
    p.box.undo(p.box.get().settled[0])
    await quiet(p.store)
    expect(row()).toEqual(friend ? [['Kopi Cuba', 'true']] : [])
    expect(p.store.get().places).toEqual([])
    p.box.add(p.box.get().asking[0], [{ name: 'Kopi Cuba', spot: spot('Kopi Cuba') }])
    // On the screen at once, and not only when the sheet has answered.
    expect(p.store.get().places.map((x) => x.name)).toEqual(['Kopi Cuba'])
    await quiet(p.store)
    expect(row()).toEqual([['Kopi Cuba', '']])
    expect(p.store.get().places.map((x) => [x.name, x.others.length])).toEqual([['Kopi Cuba', friend ? 1 : 0]])
    expect(p.box.get()).toMatchObject({ asking: [], settled: [{ name: 'Kopi Cuba' }] })
  })
})

describe('three phones and many links on the real script, at random', () => {
  const dice = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5 | 0), ((seed ^ (seed >>> 14)) >>> 0) / 2 ** 32)
  const COLS = ['id', 'name', 'category', 'area', 'city', 'lat', 'lng', 'geo_confidence', 'visited', 'visited_at', 'rating', 'review', 'notes', 'source_link', 'added_at', 'source_tabs', 'hidden', 'people']
  const old = (o: Record<string, Cell>) => COLS.map((h) => ({ category: 'food', area: 'Contoh', geo_confidence: 'high', visited: false, source_tabs: 'App', ...o })[h] ?? '') as (string | number | boolean)[]
  it('lose no link, make no place twice, and bring nothing back that was undone', async () => {
    const bad: string[] = []
    const whose = new AsyncLocalStorage<ReturnType<typeof memory>>()
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-29T04:00:00Z') })
    try {
      for (let game = 1; game <= Number(process.env.GAMES ?? 25); game++) {
        const roll = dice(game * 7919 * Number(process.env.SEED ?? 1)), pick = <T,>(of: T[]) => of[Math.floor(roll() * of.length)]
        const wait = async (most: number) => { for (let i = Math.floor(roll() * most); i > 0; i--) await new Promise((ok) => setImmediate(ok)) }
        vi.stubGlobal('localStorage', { getItem: (k: string) => whose.getStore()!.getItem(k), setItem: (k: string, v: string) => whose.getStore()!.setItem(k, v), removeItem: (k: string) => whose.getStore()!.removeItem(k) })
        slow = () => wait(6)
        const b = loadBridge([[...COLS], old({ id: 'fo-0000000a', name: 'Lama Satu', lat: 3.5, lng: 101.5, visited: true, visited_at: '2026-12-01', rating: 5, review: 'Kata saya', notes: 'Catatan', people: '{"Aina":{"visited":true,"rating":2}}' }), old({ id: 'fo-0000000b', name: 'Lama Dua', lat: 3.6, lng: 101.5, notes: 'Lagi', source_link: 'https://contoh.example/x' })])
        const share = b.call('dropkey').data.key
        const left = () => (b.call('sync').data.drops as Drop[]).map((d) => codeOf(d.link))
        const codeOf = (link: string) => link.slice(L.length)
        const links = Array.from({ length: 6 }, (_, i) => `g${game}n${i}`)
        const kind = new Map(links.map((id) => [id, pick(['clear', 'clear', 'unclear', 'several', 'before', 'closed', 'silent'])]))
        answer = (link) => {
          const id = codeOf(link), at = 3 + links.indexOf(id) / 20
          const of = (n: string) => ({ name: `Kedai ${n} ${id}`, spot: spot(`Kedai ${n} ${id}`, at) })
          switch (kind.get(id)) {
            case 'clear': return { ...of('Satu'), clear: true }
            case 'unclear': return { ...of('Satu'), others: [of('Dua')] }
            case 'several': return { ...of('Satu'), several: [of('Satu'), of('Dua'), of('Tiga')] }
            case 'before': return { name: 'Lama Satu', spot: spot('Lama Satu', 3.5, 101.5), clear: true }
            case 'silent': return roll() < 0.5 ? 'no answer' : { ...of('Satu'), clear: true }
            default: return 'closed'
          }
        }
        const net = new Map<string, { on: boolean; lost: number }>()
        vi.stubGlobal('fetch', async (url: string, how: { body: string }) => {
          const line = net.get(url)!
          await wait(4)
          if (!line.on) throw new TypeError('Failed to fetch')
          const said = b.raw(how.body)
          await wait(4)
          if (line.lost > 0) { line.lost--; throw new TypeError('Failed to fetch') }
          return { json: async () => said }
        })
        const phones = [0, 1, 2].map((n) => {
          const url = `https://sheet.test/${n}`, line = { on: true, lost: 0 }
          net.set(url, line)
          return { n, line, disk: memory(), keep: memory(), now: null as unknown as ReturnType<typeof phone>, net: bridge({ url, key: b.key }) }
        })
        type P = (typeof phones)[number]
        const hold = <T,>(p: P, go: () => T) => whose.run(p.keep, go)
        const start = (p: P) => hold(p, () => {
          p.now?.close()
          p.now?.store.close()
          p.now = phone(p.net, p.disk)
          void p.now.store.sync()
        })
        phones.forEach(start)
        const log: string[] = []
        /** What a person decided about a link, and by name: which phones picked it, and which took it off as the last thing they did with it. */
        const decided = new Set<string>(), picked = new Map<string, Set<number>>(), off = new Map<string, Set<number>>()
        const mark = (m: typeof off, name: string, n: number) => void m.set(name, (m.get(name) ?? new Set()).add(n))
        for (let step = 0; step < 40; step++) {
          const p = pick(phones), what = roll()
          vi.setSystemTime(Date.now() + Math.floor(roll() * 50_000))
          if (step % 6 === 0 && links[step / 6]) { b.get(`drop=${share}&link=${L}${links[step / 6]}`); log.push(`shared ${links[step / 6]} ${kind.get(links[step / 6])}`) }
          hold(p, () => {
            const { asking, settled } = p.now.box.get()
            if (what < 0.25 && asking.length) {
              const a = pick(asking), all = a.filled ? [...a.filled.several, ...a.filled.others, ...(a.filled.name && !a.filled.several.length ? [{ name: a.filled.name, spot: a.filled.spot }] : [])] : [{ name: `Kedai Taip ${codeOf(a.drop.link)}`, spot: null }]
              const some = all.filter(() => roll() < 0.6)
              if (!some.length) return
              p.now.box.add(a, some)
              decided.add(codeOf(a.drop.link))
              some.forEach((x) => { mark(picked, x.name, p.n); off.get(x.name)?.delete(p.n) })
              log.push(`${p.n} picks ${some.map((x) => x.name)}`)
            } else if (what < 0.32 && asking.length) {
              const a = pick(asking)
              decided.add(codeOf(a.drop.link))
              const back = p.now.box.skip(a), again = roll() < 0.3
              if (again) back()
              log.push(`${p.n} throws away ${codeOf(a.drop.link)}${again ? ' and back' : ''}`)
            } else if (what < 0.45 && settled.length) {
              const one = pick(settled)
              p.now.box.undo(one)
              decided.add(codeOf(one.drop.link))
              if (!one.before) { mark(off, one.name, p.n); picked.get(one.name)?.delete(p.n) }
              log.push(`${p.n} undoes ${one.name}${one.before ? ' (was there)' : ''}`)
            } else if (what < 0.5) p.now.box.told()
            else if (what < 0.6) { p.line.on = !p.line.on; log.push(`${p.n} ${p.line.on ? 'on' : 'off'}`) }
            else if (what < 0.66) { p.line.lost = 1; log.push(`${p.n} loses an answer`) }
            else if (what < 0.74) { start(p); log.push(`${p.n} opens again`) }
            else void p.now.store.sync()
          })
          await wait(12)
        }
        for (let round = 0; round < 8; round++) {
          vi.setSystemTime(Date.now() + 70_000)
          for (const p of phones) await hold(p, async () => { p.line.on = true; p.line.lost = 0; await quiet(p.now.store) })
        }
        const shown = b.grid.slice(1).filter((r) => String(r[COLS.indexOf('hidden')]) !== 'true')
        const got = shown.map((r) => String(r[1])), before = bad.length, say = (t: string) => bad.push(`game ${game}: ${t}`)
        got.forEach((n, i) => { if (got.indexOf(n) !== i) say(`${n} is there twice`) })
        for (const id of links) {
          const there = got.some((n) => n.endsWith(` ${id}`)) || kind.get(id) === 'before' || decided.has(id)
          const asks = phones.some((p) => p.now.box.get().asking.some((a) => codeOf(a.drop.link) === id))
          if (!there && !asks) say(`${id} (${kind.get(id)}) is lost`)
          if (left().includes(id) && !asks) say(`${id} (${kind.get(id)}) waits and nobody is asked`)
        }
        for (const [n, by] of off) if (by.size && !picked.get(n)?.size && got.includes(n)) say(`${n} is back after Undo`)
        for (const [n, by] of picked) if (by.size && !off.get(n)?.size && !got.includes(n)) say(`${n} was picked and is not there`)
        const kept = (r: unknown[]) => JSON.stringify([1, 8, 9, 10, 11, 12, 17].map((c) => r[c]))
        if (kept(b.grid[1]) !== '["Lama Satu",true,"2026-12-01",5,"Kata saya","Catatan","{\\"Aina\\":{\\"visited\\":true,\\"rating\\":2}}"]' || kept(b.grid[2]) !== '["Lama Dua",false,"","","","Lagi",""]' || b.grid[2][13] !== 'https://contoh.example/x') say(`an old place changed ${kept(b.grid[1])}`)
        for (const p of phones) { if (p.now.store.get().waiting) say('something still waits'); hold(p, () => { p.now.close(); p.now.store.close() }) }
        if (process.env.SHOW && bad.length > before) console.log(`${bad.slice(before).join('\n')}\n    ${log.join('; ')}`)
      }
    } finally {
      vi.useRealTimers()
    }
    expect(bad).toEqual([])
  }, 600_000)
})
