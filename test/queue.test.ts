import { describe, expect, it } from 'vitest'
import { BackendError, type Backend, type Op } from '../src/data/backend'
import { applyOps, ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'

/** A phone's storage. `room` is how many letters fit in it. */
const memory = (room = Infinity) => {
  const m = new Map<string, string>()
  const disk = {
    room,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > disk.room) throw new Error('QuotaExceededError')
      m.set(k, v)
    },
    removeItem: (k: string) => void m.delete(k),
  }
  return disk
}
const START: Cell[][] = [['id', 'name', 'visited'], ['fo-1', 'Senja', false]]
const seen = (visited: boolean): Op => ({ type: 'update', ids: ['fo-1'], patch: { visited } })
function sheet() {
  const f = { values: START, online: true, sent: 0 }
  const backend: Backend = {
    canRemove: true,
    async list() {
      if (!f.online) throw new BackendError('offline', 'no signal', true)
      return f.values
    },
    async send(op) {
      if (!f.online) throw new BackendError('offline', 'no signal', true)
      f.sent++
      f.values = applyOps(f.values, [op])
    },
  }
  return { f, backend }
}
const waiting = (disk: { getItem: (k: string) => string | null }) => (JSON.parse(disk.getItem('dekat.list')!) as { queue: Op[] }).queue.length

describe('two windows on the same list', () => {
  it('do not send an old change again after a newer one', async () => {
    const { f, backend } = sheet()
    const disk = memory()
    const one = new ListStore(backend, disk)
    await one.sync()
    f.online = false
    one.change(seen(true))
    await one.sync()
    // Opened with no signal, it has the same change waiting. Then it sleeps in the background.
    const two = new ListStore(backend, disk)
    f.online = true
    await one.sync()
    one.change(seen(false))
    await one.sync()
    await two.sync()
    expect(f.values[1][2]).toBe(false)
    expect(f.sent).toBe(2)
    expect(two.get()).toMatchObject({ waiting: 0 })
  })
  it('do not put a change back that the other one has sent', async () => {
    const { f, backend } = sheet()
    const disk = memory()
    f.online = false
    const one = new ListStore(backend, disk)
    one.change(seen(true))
    await one.sync()
    const two = new ListStore(null, disk)
    f.online = true
    await one.sync()
    two.change({ type: 'update', ids: ['fo-1'], patch: { name: 'Fajar' } })
    expect(waiting(disk)).toBe(1)
  })
  it('keep a change of the other one that says the same as an earlier one of their own', async () => {
    const { f, backend } = sheet()
    const disk = memory()
    const one = new ListStore(backend, disk)
    one.change(seen(true))
    await one.sync()
    one.change(seen(false))
    await one.sync()
    f.online = false
    const two = new ListStore(backend, disk)
    two.change(seen(true))
    await two.sync()
    // This one writes, and the other is closed before there is a signal.
    await one.sync()
    one.change({ type: 'update', ids: ['fo-1'], patch: { name: 'Fajar' } })
    await one.sync()
    f.online = true
    await new ListStore(backend, disk).sync()
    expect(f.values[1]).toEqual(['fo-1', 'Fajar', true])
  })
})

describe('a second window', () => {
  it('does not bring back what was taken back in the other, on a list with no sheet', () => {
    const disk = memory()
    disk.setItem('dekat.list', JSON.stringify({ values: START, readAt: null, queue: [] }))
    const one = new ListStore(null, disk)
    one.change({ type: 'add', row: { id: 'fo-2', name: 'Roti', category: 'food' } })
    const two = new ListStore(null, disk)
    one.change({ type: 'remove', id: 'fo-2' })
    two.change(seen(true))
    expect(two.get().places.map((p) => p.name)).toEqual(['Senja'])
    expect(waiting(disk)).toBe(1)
  })
  it('keeps what waits when the copy on the phone was damaged', async () => {
    const disk = memory()
    const { f, backend } = sheet()
    f.online = false
    const one = new ListStore(backend, disk)
    one.change(seen(true))
    await one.sync()
    disk.setItem('dekat.list', '{"values":[')
    f.online = true
    await one.sync()
    expect(f.values[1][2]).toBe(true)
  })
})

describe('a phone that is full', () => {
  it('keeps the change and gives up its copy of the list, which the sheet has', async () => {
    const { f, backend } = sheet()
    f.values = [START[0], ...Array.from({ length: 50 }, (_, i): Cell[] => [`fo-${i}`, `Kedai ${i}`, false])]
    const disk = memory()
    const s = new ListStore(backend, disk)
    await s.sync()
    disk.room = disk.getItem('dekat.list')!.length
    f.online = false
    s.change(seen(true))
    await s.sync()
    expect(s.get()).toMatchObject({ unkept: false, waiting: 1 })
    expect(s.get().places).toHaveLength(50)
    f.online = true
    const later = new ListStore(backend, disk)
    await later.sync()
    expect(f.values.find((r) => r[0] === 'fo-1')?.[2]).toBe(true)
    expect(later.get().places).toHaveLength(50)
  })
  it('never gives up a list that no sheet has', () => {
    const disk = memory()
    disk.setItem('dekat.list', JSON.stringify({ values: START, readAt: null, queue: [] }))
    disk.room = disk.getItem('dekat.list')!.length
    const s = new ListStore(null, disk)
    s.change(seen(true))
    expect(s.get().unkept).toBe(true)
    expect(disk.getItem('dekat.list')).toContain('Senja')
  })
})
