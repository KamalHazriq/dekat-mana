import { afterAll, describe, expect, it, vi } from 'vitest'
import { BackendError, type Backend, type Op, type Patch } from '../src/data/backend'
import { ListStore } from '../src/data/store'
import { parseSheet, type Place } from '../src/lib/places'
import { visitAgain } from '../src/lib/visits'
import { loadBridge } from './fakeGoogle'

/*
 * Random visits, stars and words on phones that lose their signal, get no answer, are told the sheet is busy and start again,
 * against the real script. Other runs: SEED=5000 RUNS=4000 npx vitest run test/twophones.test.ts
 */
const SEED = Number(process.env.SEED ?? 1)
const RUNS = Number(process.env.RUNS ?? 250)

const HEAD = ['id', 'name', 'category', 'visited', 'visited_at', 'rating', 'review', 'plan_at', 'source_tabs', 'hidden', 'earlier_visits']
const IDS = ['fo-00000001', 'fo-00000002']
const FIRST = { visited: true, day: '2026-12-01', earlier: [] as string[], stars: 5, words: 'Mine' }

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
/** The same numbers for the same seed, between 0 and 1. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

let clock = Date.parse('2026-12-28T10:00:00Z')
vi.useFakeTimers({ now: clock, toFake: ['Date'] })
afterAll(() => void vi.useRealTimers())
const pass = (ms: number) => void vi.setSystemTime((clock += ms))

function world(roll: () => number) {
  const b = loadBridge([
    [...HEAD],
    [IDS[0], 'Kedai Satu', 'food', FIRST.visited, FIRST.day, FIRST.stars, FIRST.words, '', 'App', '', ''],
    [IDS[1], 'Kedai Dua', 'food', false, '', '', '', '', 'App', '', ''],
  ])
  const friend = b.call('invite', { name: 'Aina', me: 'Owner' }).data.key as string
  /** How often something goes wrong on the way. 1 is no signal at all. */
  const net = { bad: 0 }
  const wire = (op: Op) => (op.type === 'update' ? { action: 'update', ids: op.ids, patch: op.patch } : op.type === 'add' ? { action: 'add', row: op.row } : { action: 'remove', id: op.type === 'remove' ? op.id : '' })
  const backend = (key: string): Backend => {
    const call = async (action: string, args: object = {}) => {
      const luck = roll()
      if (luck < net.bad) throw new BackendError('offline', 'no signal', true)
      if (luck < net.bad * 1.3 && action !== 'sync') throw new BackendError('busy', 'busy', true)
      const said = JSON.parse(JSON.stringify(b.call(action, args, key)))
      if (roll() < net.bad / 2) throw new BackendError('offline', 'the answer was lost', true, true)
      if (!said.ok) throw new BackendError(said.error, said.message, said.error === 'failed')
      return said.data
    }
    return {
      canRemove: true,
      list: () => call('list'),
      sync: () => call('sync'),
      async send(op) {
        const { action, ...args } = wire(op)
        await call(action, args)
      },
      sendMany: async (ops) => (await call('many', { ops: ops.map(wire) })).said,
    }
  }
  /** What one person has in the sheet itself. */
  const own = (id: string, who: string) => say(parseSheet(b.call('sync').data.rows, { who, owner: 'Owner' }).find((p) => p.ids[0] === id)!)
  return { net, backend, own, keyOf: (who: string) => (who ? friend : b.key) }
}

const say = (p: Place) => ({ visited: p.visited, day: p.visitedAt, earlier: p.earlier, stars: p.stars, words: p.review })
const placeOf = (s: ListStore, id: string) => s.get().places.find((p) => p.ids[0] === id)!

/** What the forms of the app send for a place as it stands on the screen. */
function edit(p: Place, roll: () => number, day: string, words: string): Patch {
  const stars = Math.floor(roll() * 6)
  const what = roll()
  if (what < 0.2) return { rating: stars || 1 }
  if (what < 0.32) return { visited: false, visited_at: '', rating: '', ...(p.earlier.length ? { earlier_visits: '' } : {}) }
  const again = p.visited && roll() < 0.4
  const review = roll() < 0.5 ? p.review : roll() < 0.15 ? '' : words
  return {
    visited: true, ...(again ? visitAgain(p, day) : { visited_at: p.visitedAt && roll() < 0.5 ? p.visitedAt : day }),
    plan_at: '', rating: roll() < 0.5 ? p.stars || '' : stars || '', ...(review !== p.review ? { review } : {}),
  }
}
const dayOf = (n: number) => `2026-12-${String(n).padStart(2, '0')}`

/** Nobody shares a column here, so the sheet has to end as each person last saw it, and never waits for ever. */
async function apart(seed: number, people: string[]) {
  const roll = dice(seed)
  const w = world(roll)
  const phones = await Promise.all(people.map(async (who) => {
    const [disk, backend] = [memory(), w.backend(w.keyOf(who))]
    const store = new ListStore(backend, disk)
    await store.sync()
    return { who, disk, backend, store }
  }))
  w.net.bad = roll() < 0.3 ? 0 : roll() * 0.8
  const did: unknown[] = []
  for (let i = 0; i < 8; i++) {
    const p = phones[Math.floor(roll() * phones.length)]
    const id = IDS[Math.floor(roll() * 2)]
    const patch = edit(placeOf(p.store, id), roll, dayOf(2 + Math.floor(roll() * 26)), `words ${i}`)
    did.push([p.who || 'owner', id, patch])
    p.store.change({ type: 'update', ids: [id], patch })
    if (roll() < 0.7) await p.store.sync()
    if (roll() < 0.25) {
      await p.store.sync()
      p.store.close()
      p.store = new ListStore(p.backend, p.disk)
      did.push([p.who || 'owner', 'starts again'])
    }
    pass(roll() < 0.5 ? 3_000 : 120_000)
  }
  const seen = phones.map((p) => IDS.map((id) => say(placeOf(p.store, id))))
  w.net.bad = 0
  for (const p of phones) {
    await p.store.sync()
    await p.store.sync()
  }
  const why = `SEED=${seed} RUNS=1\n${JSON.stringify(did, null, 1)}`
  expect(phones.map((p) => IDS.map((id) => w.own(id, p.who))), why).toEqual(seen)
  expect(phones.map((p) => p.store.get().waiting), why).toEqual(phones.map(() => 0))
  // A friend never touches what the owner wrote.
  if (!people.includes('')) expect(w.own(IDS[0], ''), why).toEqual(FIRST)
}

/** One person, two phones: X writes without a signal while Y writes too. The days and the last words of both are there in the end. */
async function together(seed: number) {
  const roll = dice(seed)
  const w = world(roll)
  const [x, y] = [new ListStore(w.backend(w.keyOf('')), memory()), new ListStore(w.backend(w.keyOf('')), memory())]
  await x.sync()
  await y.sync()
  const did: unknown[] = []
  const write = async (s: ListStore, who: number) => {
    for (let i = Math.floor(roll() * 3); i >= 0; i--) {
      // Even days for one and odd days for the other: a day that both name can be told from neither.
      const patch = edit(placeOf(s, IDS[1]), roll, dayOf(2 + who + 2 * Math.floor(roll() * 13)), `words ${who} ${i}`)
      did.push(['XY'[who], patch])
      s.change({ type: 'update', ids: [IDS[1]], patch })
      await s.sync()
    }
    return say(placeOf(s, IDS[1]))
  }
  w.net.bad = 1
  const mine = await write(x, 0)
  w.net.bad = 0
  const theirs = await write(y, 1)
  pass(120_000)
  await x.sync()
  const end = w.own(IDS[1], '')
  const days = (...all: { day: string; earlier: string[] }[]) => all.flatMap((v) => [v.day, ...v.earlier]).filter(Boolean).sort()
  const why = `SEED=${seed} RUNS=1\n${JSON.stringify(did, null, 1)}`
  expect(days(end), why).toEqual(days(mine, theirs))
  expect(end.words.split('\n').filter(Boolean).sort(), why).toEqual([mine.words, theirs.words].filter(Boolean).sort())
}

describe(`random runs from seed ${SEED}`, () => {
  const all = async (run: (seed: number) => Promise<void>) => {
    for (let seed = SEED; seed < SEED + RUNS; seed++) await run(seed)
  }
  it('the owner alone', () => all((s) => apart(s, [''])), 120_000)
  it('a friend alone', () => all((s) => apart(s, ['Aina'])), 120_000)
  it('the owner and a friend', () => all((s) => apart(s, ['', 'Aina'])), 120_000)
  it('two phones of the owner', () => all(together), 120_000)
})
