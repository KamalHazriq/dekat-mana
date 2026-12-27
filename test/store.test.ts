import { describe, expect, it } from 'vitest'
import { BackendError, type Backend, type Op } from '../src/data/backend'
import { readConnectCode } from '../src/data/bridge'
import { applyOps, clearSaved, ListStore } from '../src/data/store'
import { carryTryout, SAMPLE, tryout } from '../src/data/sample'
import type { Cell } from '../src/lib/places'

const HEAD = ['id', 'name', 'lat', 'lng', 'visited', 'source_tabs']
const add = (id: string, name: string): Op => ({ type: 'add', row: { id, name, category: 'food' } })
const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const names = (s: ListStore) => s.get().places.map((p) => p.name)

function fakeSheet() {
  const f = {
    values: [HEAD, ['fo-1', 'Senja', 3, 101, false, '']] as Cell[][],
    online: true,
    sent: [] as Op[],
    refuse: '' as string,
    gate: null as Promise<void> | null,
  }
  const backend: Backend = {
    canRemove: true,
    async list() {
      if (!f.online) throw new BackendError('offline', 'no signal', true)
      return f.values
    },
    async send(op) {
      if (f.gate) await f.gate
      if (!f.online) throw new BackendError('offline', 'no signal', true)
      if (op.type === 'add' && op.row.id === f.refuse) throw new BackendError('bad_request', 'no', false)
      f.sent.push(op)
      f.values = applyOps(f.values, [op])
    },
  }
  return { f, backend }
}

describe('the list on the phone', () => {
  it('does not write the list back when an answer arrives after it was taken off the phone', async () => {
    const { f, backend } = fakeSheet()
    const disk = memory()
    const s = new ListStore(backend, disk)
    let answer = () => {}
    f.gate = new Promise((ok) => (answer = ok))
    s.change(add('fo-2', 'Roti'))
    s.change(add('fo-3', 'Teh'))
    const going = s.sync()
    s.close()
    clearSaved(disk)
    answer()
    await going
    expect(disk.getItem('dekat.list')).toBeNull()
    // What was on its way has gone. What was still waiting was given up with the list.
    expect(f.sent.length).toBe(1)
  })
  it('does not let an old connection write over what a new one is keeping', async () => {
    const { f, backend } = fakeSheet()
    const disk = memory()
    const old = new ListStore(backend, disk)
    await old.sync()
    let answer = () => {}
    f.gate = new Promise((ok) => (answer = ok))
    old.change(add('fo-2', 'Roti'))
    old.close()
    const next = new ListStore(null, disk)
    next.change(add('fo-3', 'Teh'))
    answer()
    await old.sync()
    await new Promise((ok) => setTimeout(ok, 5))
    expect(names(new ListStore(null, disk))).toEqual(['Senja', 'Roti', 'Teh'])
  })
  it('keeps the last list for when there is no signal', async () => {
    const { f, backend } = fakeSheet()
    const disk = memory()
    await new ListStore(backend, disk).sync()
    f.online = false
    const reopened = new ListStore(backend, disk)
    expect(names(reopened)).toEqual(['Senja'])
    await reopened.sync()
    expect(names(reopened)).toEqual(['Senja'])
    expect(reopened.get().problem?.code).toBe('offline')
  })
  it('keeps changes made offline through a restart and sends them once, in order', async () => {
    const { f, backend } = fakeSheet()
    const disk = memory()
    const s = new ListStore(backend, disk)
    await s.sync()
    f.online = false
    s.change(add('fo-2', 'Roti'))
    s.change({ type: 'update', ids: ['fo-2'], patch: { visited: true } })
    await s.sync()
    expect(names(s)).toEqual(['Senja', 'Roti'])
    expect(s.get().waiting).toBe(2)

    f.online = true
    const reopened = new ListStore(backend, disk)
    expect(reopened.get().places[1].visited).toBe(true)
    await reopened.sync()
    expect(f.sent.map((o) => o.type)).toEqual(['add', 'update'])
    expect(reopened.get()).toMatchObject({ waiting: 0, problem: null })
    expect(names(reopened)).toEqual(['Senja', 'Roti'])
  })
  it('does not let one refused change block the rest', async () => {
    const { f, backend } = fakeSheet()
    f.refuse = 'fo-bad'
    const s = new ListStore(backend, memory())
    s.change(add('fo-bad', 'Bad'))
    s.change(add('fo-3', 'Good'))
    await s.sync()
    await s.sync()
    expect(names(s)).toEqual(['Senja', 'Good'])
    expect(s.get().waiting).toBe(0)
  })
  it('still reads the list when the sheet keeps failing to take a change', async () => {
    const { f, backend } = fakeSheet()
    const stuck: Backend = { ...backend, send: async () => { throw new BackendError('failed', 'protected cell', true) } }
    const s = new ListStore(stuck, memory())
    s.change(add('fo-7', 'Mine'))
    f.values = [...f.values, ['fo-8', 'Added in the sheet', 3, 101, false, '']]
    await s.sync()
    expect(names(s)).toEqual(['Senja', 'Added in the sheet', 'Mine'])
    expect(s.get()).toMatchObject({ waiting: 1, problem: { message: 'protected cell' } })
  })
  it('sends a change made while another is on its way', async () => {
    const { f, backend } = fakeSheet()
    const s = new ListStore(backend, memory())
    await s.sync()
    let open = () => {}
    f.gate = new Promise((r) => (open = r))
    s.change(add('fo-4', 'First'))
    s.change(add('fo-5', 'Second'))
    s.change({ type: 'remove', id: 'fo-4' })
    expect(names(s)).toEqual(['Senja', 'Second'])
    f.gate = null
    open()
    await s.sync()
    await new Promise((r) => setTimeout(r, 5))
    await s.sync()
    expect(f.values.slice(1).map((r) => r[1])).toEqual(['Senja', 'Second'])
    expect(names(s)).toEqual(['Senja', 'Second'])
  })
  it('sends a long list in few trips, going on from where the sheet stopped', async () => {
    const trips: number[] = []
    const backend: Backend = {
      canRemove: true, list: async () => fakeSheet().f.values, send: async () => void trips.push(1),
      sendMany: async (ops) => {
        const n = Math.min(ops.length, 20)
        trips.push(n)
        return ops.slice(0, n).map((_, i) => (trips.length === 1 && i === 3 ? 'No.' : ''))
      },
    }
    const s = new ListStore(backend, memory())
    await s.sync()
    const said = new Set<string>()
    s.subscribe(() => said.add(s.get().problem?.message ?? ''))
    s.changeAll(Array.from({ length: 41 }, (_, i): Op => ({ type: 'add', row: { id: `fo-${String(i).padStart(8, '0')}`, name: `Zz ${i}`, category: 'food' } })))
    await s.sync()
    expect(trips).toEqual([20, 20, 1])
    expect(s.get().waiting).toBe(0)
    expect(said).toContain('No.')
  })
  it('sends them one at a time to an older script', async () => {
    let one = 0
    const backend: Backend = {
      canRemove: true, list: async () => fakeSheet().f.values, send: async () => void one++,
      sendMany: async () => { throw new BackendError('bad_request', 'Unknown action.', false) },
    }
    const s = new ListStore(backend, memory())
    s.changeAll([{ type: 'remove', id: 'fo-00000001' }, { type: 'remove', id: 'fo-00000002' }])
    await s.sync()
    expect(one).toBe(2)
    expect(s.get().waiting).toBe(0)
  })
  it('undoing an add that was never sent leaves nothing to send', async () => {
    const { f, backend } = fakeSheet()
    const s = new ListStore(backend, memory())
    await s.sync()
    f.online = false
    s.change(add('fo-6', 'Oops'))
    await s.sync()
    s.change({ type: 'remove', id: 'fo-6' })
    expect(s.get().waiting).toBe(0)
  })
  it('gives back the same places when the sheet says nothing new, and a new one only for what changed', async () => {
    const { f, backend } = fakeSheet()
    f.values = [HEAD, ['fo-1', 'Senja', 3, 101, false, ''], ['fo-2', 'Roti', 3.1, 101, false, '']]
    const s = new ListStore(backend, memory())
    await s.sync()
    const first = s.get().places
    f.values = f.values.map((r) => [...r])
    await s.sync()
    expect(s.get().places).toBe(first)
    f.values = f.values.map((r) => (r[0] === 'fo-2' ? ['fo-2', 'Roti Canai', 3.1, 101, false, ''] : r))
    await s.sync()
    expect(names(s)).toEqual(['Senja', 'Roti Canai'])
    expect(s.get().places[0]).toBe(first[0])
    expect(s.get().places[1]).not.toBe(first[1])
  })
  it('survives a damaged saved copy', () => {
    const disk = memory()
    disk.setItem('dekat.list', '{"values":')
    expect(names(new ListStore(null, disk))).toEqual([])
  })
})

describe('trying the app before a sheet is connected', () => {
  const sample = String(SAMPLE[1][0])
  it('keeps what was saved, and hands only that to the sheet', async () => {
    const phone = memory()
    const s = new ListStore(null, tryout(phone), SAMPLE)
    s.change(add('fo-mine', 'My Find'))
    s.change(add('fo-gone', 'Second Thoughts'))
    s.change({ type: 'update', ids: ['fo-gone'], patch: { visited: true } })
    s.change({ type: 'update', ids: ['fo-mine'], patch: { visited: true, rating: 5 } })
    s.change({ type: 'update', ids: [sample], patch: { visited: true } })
    s.change({ type: 'remove', id: 'fo-gone' })

    // After a restart it is all still there, with the sample places as they come with the app.
    const later = new ListStore(null, tryout(phone), SAMPLE)
    expect(names(later)).toHaveLength(SAMPLE.length)
    expect(later.get().places.find((p) => p.name === 'My Find')).toMatchObject({ visited: true, stars: 5 })
    expect(names(later)).not.toContain('Second Thoughts')

    expect(carryTryout(phone)).toBe(1)
    const { f, backend } = fakeSheet()
    const real = new ListStore(backend, phone)
    await real.sync()
    expect(f.sent.map((op) => op.type)).toEqual(['add', 'update'])
    expect(names(real)).toEqual(['Senja', 'My Find'])
    // Once only.
    expect(carryTryout(phone)).toBe(0)
  })
  it('puts them behind changes that were already waiting', () => {
    const phone = memory()
    new ListStore(null, phone, [HEAD]).change(add('fo-old', 'Waiting'))
    new ListStore(null, tryout(phone), SAMPLE).change(add('fo-new', 'Tried'))
    carryTryout(phone)
    expect(names(new ListStore(null, phone, [HEAD]))).toEqual(['Waiting', 'Tried'])
  })
  it('has nothing to hand over on a phone that will not store, or with a damaged copy', () => {
    const phone = memory()
    expect(carryTryout(phone)).toBe(0)
    phone.setItem('dekat.tryout', '{oops')
    expect(carryTryout(phone)).toBe(0)
  })
})

describe('connect code', () => {
  const make = (u: string, k: string) => `dekat:${btoa(JSON.stringify({ u, k })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
  const good = 'https://script.google.com/macros/s/AKfy-cb_x/exec'
  const key = 'a'.repeat(64)
  it('reads a real one, with stray text around it', () => {
    expect(readConnectCode(` here: ${make(good, key)}\n`)).toEqual({ url: good, key })
  })
  it('refuses to send the key anywhere but Apps Script', () => {
    for (const u of ['https://evil.com/macros/s/x/exec', 'http://script.google.com/macros/s/x/exec', 'https://script.google.com.evil.com/macros/s/x/exec']) {
      expect(readConnectCode(make(u, key))).toBeNull()
    }
    expect(readConnectCode('dekat:%%%')).toBeNull()
    expect(readConnectCode(make(good, 'short'))).toBeNull()
  })
})
