import { afterEach, describe, expect, it, vi } from 'vitest'
import { BackendError, type Backend, type Op } from '../src/data/backend'
import { applyOps, ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const HEAD = ['id', 'name', 'visited', 'visited_at', 'earlier_visits', 'review', 'rating', 'people']
const up = (patch: object): Op => ({ type: 'update', ids: ['fo-1'], patch })
const not = (code: string, retry: boolean) => new BackendError(code, code, retry)
/** A sheet, and phones that can lose their signal, be told the sheet is busy, or be made to wait for the list. */
async function sheet(row: Cell[] = ['fo-1', 'Senja', true, '2026-12-10', '', 'Good', 3, '']) {
  const f = { values: [HEAD, row] as Cell[][], reads: 0 }
  const phone = async (disk = memory()) => {
    const at = { on: true, busy: 0, hold: null as Promise<void> | null }
    const backend: Backend = {
      canRemove: true,
      async list() {
        if (!at.on) throw not('offline', true)
        f.reads++
        const now = f.values
        await at.hold
        return now
      },
      async send(op) {
        if (!at.on) throw not('offline', true)
        if (at.busy-- > 0) throw not('busy', true)
        if (op.type === 'update' && !f.values.some((r) => r[0] === op.ids[0])) throw not('not_found', false)
        f.values = applyOps(f.values, [op])
      },
    }
    const store = new ListStore(backend, disk)
    await store.sync()
    return { at, store, disk, backend }
  }
  const cell = (name: string) => f.values.find((r) => r[0] === 'fo-1')?.[f.values[0].indexOf(name)]
  const x = await phone()
  const y = await phone()
  /** X writes without a signal, Y writes meanwhile, and X has a signal again two minutes later. */
  const apart = async (mine: object[], theirs: object[] = []) => {
    x.at.on = false
    for (const p of mine) { x.store.change(up(p)); await x.store.sync() }
    for (const p of theirs) { y.store.change(up(p)); await y.store.sync() }
    later()
    x.at.on = true
    await x.store.sync()
  }
  return { f, x, y, phone, cell, apart }
}
const later = () => vi.useFakeTimers({ now: Date.now() + 120_000, toFake: ['Date'] })
afterEach(() => void vi.useRealTimers())

describe('one phone without a signal, and nobody else writing', () => {
  it('can put its words right before they are sent', async () => {
    const { cell, apart } = await sheet()
    await apart([{ review: 'Go erly' }, { review: 'Go early' }])
    expect(cell('review')).toBe('Go early')
  })
  it('can put a day right, and write words after', async () => {
    const { cell, apart } = await sheet()
    await apart([{ visited: true, visited_at: '2026-12-11' }, { visited: true, visited_at: '2026-12-11', review: 'Go early' }])
    expect([cell('visited_at'), cell('earlier_visits')]).toEqual(['2026-12-11', ''])
  })
  it('keeps stars given before words', async () => {
    const { cell, apart } = await sheet(['fo-1', 'Senja', true, '2026-12-10', '', '', '', ''])
    await apart([{ rating: 4 }, { visited: true, visited_at: '2026-12-10', rating: 4, review: 'Go early' }])
    expect([cell('rating'), cell('review')]).toEqual([4, 'Go early'])
  })
})

describe('two phones', () => {
  it('do not lose stars to a form in which nobody touched the stars', async () => {
    const { cell, apart } = await sheet()
    await apart([{ visited: true, visited_at: '2026-12-10', rating: 3, review: 'Go early' }], [{ rating: 5 }])
    expect(cell('rating')).toBe(5)
  })
  it('keep the words and the visit of one when the other takes back its own', async () => {
    const { cell, apart } = await sheet(['fo-1', 'Senja', false, '', '', '', '', ''])
    await apart(
      [{ visited: true, visited_at: '2026-12-20', rating: 2, review: 'Wrong place' }, { visited: false, visited_at: '', rating: '', review: '' }],
      [{ visited: true, visited_at: '2026-12-15', rating: 5, review: 'Lovely' }],
    )
    expect(['visited', 'visited_at', 'rating', 'review'].map(cell)).toEqual([true, '2026-12-15', 5, 'Lovely'])
  })
  it('do not write an old version of the other’s words beside the new one', async () => {
    const { x, y, cell } = await sheet()
    x.at.on = false
    x.store.change(up({ review: 'Go early' }))
    await x.store.sync()
    y.store.change(up({ review: 'Ask for the terace' }))
    await y.store.sync()
    later()
    Object.assign(x.at, { on: true, busy: 1 })
    await x.store.sync()
    y.store.change(up({ review: 'Ask for the terrace' }))
    await y.store.sync()
    await x.store.sync()
    expect(cell('review')).toBe('Ask for the terrace\nGo early')
  })
  it('bring a place back when the words were written while the list was being read', async () => {
    const { x, y, cell } = await sheet()
    y.store.change({ type: 'remove', id: 'fo-1' })
    await y.store.sync()
    let go = () => {}
    x.at.hold = new Promise((ok) => { go = ok })
    const reading = x.store.sync()
    x.store.change(up({ review: 'Best soup' }))
    x.at.hold = null
    go()
    await reading
    await x.store.sync()
    expect(cell('review')).toBe('Best soup')
  })
  it('bring a place back when the sheet was busy the first time', async () => {
    const { x, y, cell } = await sheet()
    y.store.change({ type: 'remove', id: 'fo-1' })
    await y.store.sync()
    x.at.busy = 1
    x.store.change(up({ review: 'Best soup' }))
    await x.store.sync()
    await x.store.sync()
    expect(cell('review')).toBe('Best soup')
  })
})

describe('two windows', () => {
  it('take off a new place that the other one has sent', async () => {
    const { f, x, phone } = await sheet()
    x.at.on = false
    x.store.change({ type: 'add', row: { id: 'fo-2', name: 'Roti', category: 'food' } })
    await x.store.sync()
    const other = await phone(x.disk)
    await other.store.sync()
    expect(f.values).toHaveLength(3)
    x.at.on = true
    x.store.change({ type: 'remove', id: 'fo-2' })
    await x.store.sync()
    expect(f.values).toHaveLength(2)
  })
})

describe('what waits', () => {
  it('comes back as it was when an answer was lost after two changes had arrived', async () => {
    const { x, cell } = await sheet(['fo-1', 'Senja', true, '2026-12-08', '', '', '', ''])
    x.at.on = false
    x.store.change(up({ visited: true, visited_at: '2026-12-12', earlier_visits: '2026-12-08' }))
    x.store.change(up({ visited: true, visited_at: '2026-12-24' }))
    await x.store.sync()
    const { send } = x.backend
    const real = { lost: true }
    x.backend.sendMany = async (ops) => {
      for (const op of ops) await send(op)
      if (real.lost) throw new BackendError('offline', 'x', true, true)
      return ops.map(() => '')
    }
    x.at.on = true
    await x.store.sync()
    real.lost = false
    later()
    await x.store.sync()
    expect([cell('visited_at'), cell('earlier_visits')]).toEqual(['2026-12-24', '2026-12-08'])
  })
  it('stays, and is not sent, while the sheet cannot be read, and reads it once each time', async () => {
    const { f, x, phone, cell } = await sheet()
    x.at.on = false
    x.store.change(up({ review: 'Go early' }))
    await x.store.sync()
    later()
    const list = x.backend.list
    let asked = 0
    x.backend.list = async () => { asked++; throw new BackendError('failed', 'x', true) }
    x.at.on = true
    await x.store.sync()
    await x.store.sync()
    expect([asked, cell('review'), x.store.get().waiting]).toEqual([2, 'Good', 1])
    x.backend.list = list
    // Closed while it is reading: the next start has it still.
    const reading = x.store.sync()
    x.store.close()
    await reading
    expect(cell('review')).toBe('Good')
    const reads = f.reads
    const next = await phone(x.disk)
    expect([cell('review'), next.store.get().waiting, f.reads - reads]).toEqual(['Go early', 0, 2])
  })
  it('goes out in order when an older version kept some of it', async () => {
    const { x, phone, cell } = await sheet()
    x.store.close()
    const kept = JSON.parse(x.disk.getItem('dekat.list')!) as { queue: Op[]; readAt: number }
    kept.queue = [up({ rating: 4 }), up({ review: 'Go erly' })]
    kept.readAt = 1
    x.disk.setItem('dekat.list', JSON.stringify(kept))
    const next = new ListStore({ ...x.backend, list: async () => { throw new BackendError('offline', 'x', true) }, send: async () => { throw new BackendError('offline', 'x', true) } }, x.disk)
    next.change(up({ visited: true, visited_at: '2026-12-10', rating: 4, review: 'Go early' }))
    await next.sync()
    next.close()
    later()
    await phone(x.disk)
    expect([cell('rating'), cell('review'), cell('visited_at')]).toEqual([4, 'Go early', '2026-12-10'])
  })
  it('is not mixed up by a second window while something is on its way', async () => {
    const { x, phone, cell } = await sheet()
    let go = () => {}
    const { send } = x.backend
    const gate = new Promise<void>((ok) => { go = ok })
    x.backend.send = async (op) => { await gate; await send(op) }
    x.store.change(up({ review: 'One' }))
    for (let i = 0; i < 20; i++) await Promise.resolve()
    // The other window has the same change waiting, and sends it first.
    const other = await phone(x.disk)
    expect(cell('review')).toBe('One')
    x.store.change(up({ review: 'Two' }))
    go()
    await x.store.sync()
    await x.store.sync()
    await other.store.sync()
    expect([cell('review'), x.store.get().waiting, other.store.get().waiting]).toEqual(['Two', 0, 0])
  })
})

describe('a change that another phone wrote over in the same moment', () => {
  /** Right after the first change of X has arrived, another phone that has not seen it writes there. */
  const over = async (theirs: string, whileReading = () => {}) => {
    const s = await sheet()
    const { send, list } = s.x.backend
    let first = true
    s.x.backend.send = async (op) => {
      await send(op)
      if (first) { first = false; await send(up({ review: theirs })) }
    }
    s.x.backend.list = async () => {
      const got = await list()
      if (!first) { whileReading(); whileReading = () => {} }
      return got
    }
    return s
  }
  it('goes again before what was written after it', async () => {
    const { x, cell } = await over('Theirs', () => x.store.change(up({ review: 'Two' })))
    x.store.change(up({ review: 'One' }))
    for (let i = 0; i < 4; i++) await x.store.sync()
    expect([cell('review'), x.store.get().waiting]).toEqual(['Theirs\nTwo', 0])
  })
  it('goes again as it was written, without the old version of the other’s words that was put beside it', async () => {
    const { x, y, cell } = await over('Ask for the terrace')
    y.store.change(up({ review: 'Ask for the terace' }))
    await y.store.sync()
    x.store.change(up({ review: 'Go early' }))
    for (let i = 0; i < 4; i++) await x.store.sync()
    expect([cell('review'), x.store.get().waiting]).toEqual(['Ask for the terrace\nGo early', 0])
  })
  it.each([['8/10', '2026-10-08'], ['8.10.26', '2026-10-08'], ['50%', 0.5], ['7 %', 0.07], ['007', 7], ['1,000', 1000], ['RM5.50', 5.5], ['12:30', '1899-12-30'], ['5pm', '1899-12-30'], ['TRUE', true]] as [string, Cell][])('is not mixed up with %s, which Google keeps as something else', async (words, kept) => {
    const { f, x, cell } = await sheet()
    const { send } = x.backend
    let sent = 0
    x.backend.send = async (op) => {
      await send(op)
      sent++
      f.values = f.values.map((r, i) => (i ? r.map((v) => (v === words ? kept : v)) : r))
    }
    x.store.change(up({ review: words }))
    for (let i = 0; i < 4; i++) await x.store.sync()
    expect([sent, cell('review'), x.store.get().waiting]).toEqual([1, kept, 0])
  })
  it.each([['Go early', '5'], ['Table 6 is best', '5'], ['6', 0.5], ['8/10', '2026-10-09'], ['8/10', '5'], ['12:30', '0.5'], ['12:30 is too late', '1899-12-30'], ['5', '1899-12-30'], ['TRUE', 'false'], ['-', '5']] as [string, Cell][])('keeps %s beside %s, which another phone wrote', async (words, theirs) => {
    const { cell, apart } = await sheet()
    await apart([{ review: words }], [{ review: theirs }])
    expect(cell('review')).toBe(`${theirs}\n${words}`)
  })
  it('is not sent for ever when the sheet always makes something else of it', async () => {
    const { f, x } = await sheet()
    const { send } = x.backend
    let sent = 0
    x.backend.send = async (op) => {
      if (sent++ > 50) throw not('offline', true)
      await send(op)
      f.values = f.values.map((r, i) => (i ? r.map((v, c) => (HEAD[c] === 'review' ? 'Something else' : v)) : r))
    }
    x.store.change(up({ review: 'Go early' }))
    for (let i = 0; i < 20; i++) await x.store.sync()
    expect([sent < 10, x.store.get().waiting]).toEqual([true, 0])
  })
})
