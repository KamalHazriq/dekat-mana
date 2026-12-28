import { describe, expect, it, vi } from 'vitest'
import { BackendError, type Backend, type Op } from '../src/data/backend'
import { applyOps, ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const HEAD = ['id', 'name', 'visited', 'visited_at', 'earlier_visits', 'review', 'rating', 'people']
/** One sheet and two phones, X without a signal when it should be. */
async function two(row: Cell[] = ['fo-1', 'Senja', true, '2026-12-01', '', 'Good', '', '']) {
  const f = { values: [HEAD, row] as Cell[][], sent: [] as Op[], x: true }
  const phone = (on: () => boolean): Backend => ({
    canRemove: true,
    async list() {
      if (!on()) throw new BackendError('offline', 'no signal', true)
      return f.values
    },
    async send(op) {
      if (!on()) throw new BackendError('offline', 'no signal', true)
      if (op.type === 'update' && !f.values.some((r) => r[0] === op.ids[0])) throw new BackendError('not_found', 'gone', false)
      f.sent.push(op)
      f.values = applyOps(f.values, [op])
    },
  })
  const [x, y] = [new ListStore(phone(() => f.x), memory()), new ListStore(phone(() => true), memory())]
  await x.sync()
  await y.sync()
  f.x = false
  const cell = (name: string) => f.values.find((r) => r[0] === 'fo-1')?.[f.values[0].indexOf(name)]
  const later = async () => {
    vi.useFakeTimers({ now: Date.now() + 120_000, toFake: ['Date'] })
    f.x = true
    await x.sync()
    vi.useRealTimers()
  }
  return { f, x, y, cell, later }
}
const up = (patch: object): Op => ({ type: 'update', ids: ['fo-1'], patch })

describe('two phones on one list', () => {
  it('bring a place back when something was written about it, once, and say so', async () => {
    const { f, x, y, cell, later } = await two()
    x.change(up({ review: 'Best soup', rating: 5 }))
    await x.sync()
    y.change({ type: 'remove', id: 'fo-1' })
    await y.sync()
    await later()
    expect([cell('name'), cell('review'), cell('rating')]).toEqual(['Senja', 'Best soup', 5])
    expect(x.get()).toMatchObject({ waiting: 0 })
    expect(x.get().problem?.message).toContain('Senja')
    expect(f.sent.filter((o) => o.type === 'add')).toHaveLength(1)
  })
  it('let a place go when nothing was written about it', async () => {
    const { f, x, y, later } = await two()
    x.change(up({ name: 'Fajar' }))
    await x.sync()
    y.change({ type: 'remove', id: 'fo-1' })
    await y.sync()
    await later()
    expect(f.values).toHaveLength(1)
    expect(x.get().waiting).toBe(0)
  })
  it('do not go round when the sheet will not have it back', async () => {
    const { f, x, y, later } = await two()
    x.change(up({ review: 'Best soup' }))
    await x.sync()
    y.change({ type: 'remove', id: 'fo-1' })
    await y.sync()
    f.values = [HEAD]
    const push = f.sent.push.bind(f.sent)
    f.sent.push = (o: Op) => { if (o.type === 'add') throw new BackendError('bad_request', 'no', false); return push(o) }
    await later()
    expect(x.get().waiting).toBe(0)
  })
  it('keep the days of both, and leave out one that was taken out on purpose', async () => {
    const { x, y, cell, later } = await two(['fo-1', 'Senja', true, '2026-12-10', '2026-12-01', '', '', ''])
    // X goes again, and takes the first of December out.
    x.change(up({ visited: true, visited_at: '2026-12-20', earlier_visits: '2026-12-10' }))
    await x.sync()
    y.change(up({ visited: true, visited_at: '2026-12-15', earlier_visits: '2026-12-10, 2026-12-01' }))
    await y.sync()
    await later()
    expect([cell('visited_at'), cell('earlier_visits')]).toEqual(['2026-12-20', '2026-12-15, 2026-12-10'])
  })
  it('keep the words of both', async () => {
    const { x, y, cell, later } = await two()
    x.change(up({ review: 'Go early' }))
    await x.sync()
    y.change(up({ review: 'Ask for the terrace' }))
    await y.sync()
    await later()
    expect(cell('review')).toBe('Ask for the terrace\nGo early')
  })
})
