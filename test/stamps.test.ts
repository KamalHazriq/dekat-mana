import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bridge } from '../src/data/bridge'
import { ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

/*
 * Phones that write about one place in the very same moment. The sheet gives out a stamp of what a place says, gets it back with a
 * change, and refuses the change when the place says something else by then. More games: GAMES=2000 npx vitest run test/stamps.test.ts
 */
const GAMES = Number(process.env.GAMES ?? 60)
const HEAD = ['id', 'name', 'category', 'visited', 'visited_at', 'rating', 'review', 'plan_at', 'source_tabs', 'hidden', 'earlier_visits', 'people']
const ONE = 'fo-00000001', TWO = 'fo-00000002'
const FOODIES = ['No.', 'Name', 'Area', 'Food', 'Done', 'Link', 'Rating', 'Date']
let sheet: ReturnType<typeof loadBridge>
let slow: () => number
/** What the script says, after this had its hands on it. */
let heard: (action: string, answer: any) => any
let asked: string[]

/** The same numbers for the same seed, between 0 and 1. */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const row = (id: string, name: string) => [id, name, 'food', false, '', '', '', '', 'App', '', '', '']
const cell = (id: string, name: string): Cell => (sheet.grid.find((r) => r[0] === id)?.[HEAD.indexOf(name)] ?? '(no row)') as Cell
const stampOf = (id: string) => sheet.call('sync').data.stamps[id] as string
function phoneOn(key = sheet.key) {
  const kept = new Map<string, string>()
  return new ListStore(bridge({ url: 'https://sheet.test/x', key }), { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) })
}
/** Until nothing more is on its way. */
const calm = async (s: ListStore) => { for (let i = 0; i < 4; i++) await s.sync() }
const wait = async () => { for (let i = slow(); i > 0; i--) await Promise.resolve() }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T04:00:00Z') })
  sheet = loadBridge([[...HEAD], row(ONE, 'Kedai Satu'), row(TWO, 'Kedai Dua')])
  slow = () => 0
  heard = (_, answer) => answer
  asked = []
  vi.stubGlobal('fetch', async (_: string, how: { body: string }) => {
    await wait()
    const { action } = JSON.parse(how.body)
    asked.push(action)
    const answer = heard(action, sheet.raw(how.body))
    await wait()
    return { json: async () => answer }
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('four phones that write in the same moment', () => {
  /** Whose phones they are, and whether the first of them takes the place off instead. Says what went missing or came twice. */
  async function game(seed: number, friends: boolean, takes: boolean) {
    const roll = dice(seed)
    slow = () => 0
    sheet = loadBridge([[...HEAD], row(ONE, 'Kedai Satu')])
    const aina = sheet.call('invite', { name: 'Aina', me: 'Siti' }).data.key as string
    const phones = Array.from({ length: 4 }, (_, i) => ({ store: phoneOn(friends && i % 2 ? aina : sheet.key), who: friends && i % 2 ? 'Aina' : '', day: `2026-12-0${i + 1}`, word: `kata ${i}` }))
    for (const p of phones) await p.store.sync()
    slow = () => Math.floor(roll() * 60)
    phones.forEach((p, i) => p.store.change(takes && !i ? { type: 'remove', id: ONE } : { type: 'update', ids: [ONE], patch: { visited: true, visited_at: p.day, review: p.word } }))
    for (let n = 0; n < 10; n++) await Promise.all(phones.map((p) => p.store.sync()))
    const wrong: string[] = []
    if (sheet.grid.filter((r) => r[0] === ONE).length !== 1) wrong.push('not one row')
    if (String(cell(ONE, 'hidden')) === 'true') wrong.push('out of sight')
    for (const who of friends ? ['', 'Aina'] : ['']) {
      const mine = phones.filter((p, i) => p.who === who && !(takes && !i))
      const has = who ? JSON.parse(String(cell(ONE, 'people') || '{}'))[who] ?? {} : { visited_at: cell(ONE, 'visited_at'), earlier_visits: cell(ONE, 'earlier_visits'), review: cell(ONE, 'review') }
      const days = [has.visited_at, ...String(has.earlier_visits || '').split(', ')].filter(Boolean).sort()
      const words = String(has.review ?? '').split('\n').sort()
      if (days.join() !== mine.map((p) => p.day).join()) wrong.push(`${who || 'owner'}: ${days}`)
      if (words.join() !== mine.map((p) => p.word).join()) wrong.push(`${who || 'owner'}: ${words}`)
    }
    if (phones.some((p) => p.store.get().waiting)) wrong.push('something still waits')
    return wrong.map((w) => `game ${seed}: ${w}`)
  }
  for (const friends of [false, true]) for (const takes of [false, true]) {
    it(`${friends ? 'the owner’s and a friend’s' : 'all the owner’s'}${takes ? ', and one of them takes the place off' : ''}`, async () => {
      const wrong: string[] = []
      for (let seed = 1; seed <= GAMES; seed++) wrong.push(...await game(seed, friends, takes))
      expect(wrong).toEqual([])
    }, 600_000)
  }
})

describe('the stamp of a place', () => {
  const went = (day: string) => ({ ids: [ONE], patch: { visited: true, visited_at: day } })
  it('lets a change through once, and refuses the next one made from the same reading', () => {
    const stamps = { [ONE]: stampOf(ONE) }
    expect(sheet.call('update', { ...went('2026-12-27'), stamps }).ok).toBe(true)
    expect(sheet.call('update', { ...went('2026-12-28'), stamps })).toMatchObject({ ok: false, error: 'changed' })
    expect(sheet.call('remove', { id: ONE, stamps })).toMatchObject({ ok: false, error: 'changed' })
    expect(cell(ONE, 'visited_at')).toBe('2026-12-27')
    expect(sheet.call('remove', { id: ONE, stamps: { [ONE]: stampOf(ONE) } }).ok).toBe(true)
    expect(cell(ONE, 'name')).toBe('(no row)')
  })
  it('changes with every visit, star and word, with a friend’s too, and not with a price or another place', () => {
    const friend = sheet.call('invite', { name: 'Aina', me: 'Siti' }).data.key
    const seen = [stampOf(ONE)]
    for (const [patch, key] of [[{ visited: true }], [{ visited_at: '2026-12-28' }], [{ earlier_visits: '2026-12-01' }], [{ rating: 4 }], [{ review: 'Sedap' }], [{ rating: 5 }, friend], [{ hidden: true }]] as const) {
      sheet.call('update', { ids: [ONE], patch }, key)
      seen.push(stampOf(ONE))
    }
    expect(new Set(seen).size).toBe(8)
    sheet.call('update', { ids: [ONE], patch: { price_raw: 'RM5', notes: 'Belakang' } })
    sheet.call('update', { ids: [TWO], patch: { rating: 1 } })
    expect(stampOf(ONE)).toBe(seen.at(-1))
  })
  it('is not asked for by several changes of one phone that go together', () => {
    const stamps = { [ONE]: stampOf(ONE) }
    const ops = [{ action: 'update', ...went('2026-12-27'), stamps }, { action: 'update', ids: [ONE], patch: { rating: 3 }, stamps }, { action: 'update', ids: [TWO], patch: { rating: 2 }, stamps: { [TWO]: 'old' } }]
    expect(sheet.call('many', { ops }).data.said).toEqual(['', ''])
    expect([cell(ONE, 'rating'), cell(TWO, 'rating')]).toEqual([3, ''])
  })
  it('counts for a place that another phone has just put back, and not for one put back in the same go', () => {
    const ops = (id: string) => [{ action: 'add', row: { id, name: 'Kedai Tiga', category: 'food' } }, { action: 'update', ids: [id], patch: { rating: 3 }, stamps: { [id]: '-' } }]
    expect(sheet.call('many', { ops: ops('fo-00000003') }).data.said).toEqual(['', ''])
    expect(sheet.call('many', { ops: ops('fo-00000003') }).data.said).toEqual([''])
  })
  it('is looked at for every row of a place that is there twice', () => {
    const both = { ids: [ONE, TWO], patch: { rating: 5 } }
    const stamps = { [ONE]: stampOf(ONE), [TWO]: stampOf(TWO) }
    sheet.call('update', { ids: [TWO], patch: { visited: true, visited_at: '2026-12-27' } })
    expect(sheet.call('update', { ...both, stamps })).toMatchObject({ ok: false, error: 'changed' })
    expect(sheet.call('update', { ...both, stamps: { [ONE]: '-', [TWO]: stampOf(TWO) } })).toMatchObject({ ok: false, error: 'changed' })
    expect(sheet.call('update', { ...both, ids: ['fo-0000000f', TWO], stamps: { 'fo-0000000f': '-', [TWO]: stampOf(TWO) } }).ok).toBe(true)
    expect([cell(ONE, 'rating'), cell(TWO, 'rating')]).toEqual(['', 5])
  })
  it('is not needed: an older app is taken at its word', () => {
    expect([sheet.call('update', went('2026-12-27')).ok, sheet.call('update', went('2026-12-28')).ok, sheet.call('remove', { id: ONE }).ok]).toEqual([true, true, true])
  })
})

describe('the app and the script of different ages', () => {
  it('an older script gives no stamps, and everything arrives as before', async () => {
    heard = (_, answer) => (answer.data?.stamps ? { ...answer, data: { ...answer.data, stamps: undefined } } : answer)
    const [x, y] = [phoneOn(), phoneOn()]
    await calm(x)
    await calm(y)
    x.change({ type: 'update', ids: [ONE], patch: { visited: true, visited_at: '2026-12-27', review: 'satu' } })
    await calm(x)
    y.change({ type: 'update', ids: [ONE], patch: { visited: true, visited_at: '2026-12-28', review: 'dua' } })
    await calm(y)
    expect([cell(ONE, 'visited_at'), cell(ONE, 'earlier_visits'), cell(ONE, 'review')]).toEqual(['2026-12-28', '2026-12-27', 'satu\ndua'])
    y.change({ type: 'remove', id: TWO })
    await calm(y)
    expect(cell(TWO, 'name')).toBe('(no row)')
  })
  it('a script that never agrees does not keep a change for ever', async () => {
    heard = (action, answer) => (action === 'sync' ? { ...answer, data: { ...answer.data, stamps: { [ONE]: 'x', [TWO]: 'x' } } } : answer)
    const x = phoneOn()
    await x.sync()
    x.change({ type: 'update', ids: [ONE], patch: { visited: true, visited_at: '2026-12-27' } })
    await x.sync()
    expect([cell(ONE, 'visited_at'), x.get().waiting, x.get().problem]).toEqual(['2026-12-27', 0, null])
    expect(asked.filter((a) => a === 'update')).toHaveLength(10)
  })
})

it('one place that is always written about does not take the care away from the others', async () => {
  const x = phoneOn()
  await x.sync()
  let busy = 0
  // Somebody writes about the first place each time, just after this phone has read. It is what the phone reads that is old by then.
  heard = (action, answer) => {
    if (action === 'sync' && busy++ < 12) sheet.call('update', { ids: [ONE], patch: { review: `kata ${busy}` } })
    if (action === 'sync' && busy === 10) sheet.call('update', { ids: [TWO], patch: { visited: true, visited_at: '2026-12-20' } })
    return answer
  }
  x.changeAll([ONE, TWO].map((id) => ({ type: 'update', ids: [id], patch: { visited: true, visited_at: '2026-12-28' } })))
  await calm(x)
  expect([cell(TWO, 'visited_at'), cell(TWO, 'earlier_visits')]).toEqual(['2026-12-28', '2026-12-20'])
})

describe('a place that is in the sheet twice, and is shown as one', () => {
  const TWICE = [...HEAD, 'place_id', 'geo_confidence', 'lat', 'lng']
  const twice = (id: string, name: string, review = '') => [...row(id, name).map((v, i) => (HEAD[i] === 'review' ? review : v)), 'google-1', 'high', 3.1, 101.6]
  const daysOf = (s: ListStore) => { const p = s.get().places.find((x) => x.ids.includes(ONE) || x.ids.includes(TWO))!; return [p.visitedAt, ...p.earlier] }
  /** One phone has both rows. The other wrote about the second row alone, before it knew that they are the same. */
  for (const gone of [false, true]) {
    it(`keeps a visit that stands on its second row only${gone ? ', when the first row is gone' : ''}`, async () => {
      sheet = loadBridge([[...TWICE], twice(ONE, 'Senja Cafe', 'lama'), twice(TWO, 'Senja Kafe')])
      const x = phoneOn()
      await calm(x)
      expect(x.get().places).toHaveLength(1)
      vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
      x.change({ type: 'update', ids: [ONE, TWO], patch: { visited: true, visited_at: '2026-12-28', review: 'dari x' } })
      await calm(x)
      sheet.call('update', { ids: [TWO], patch: { visited: true, visited_at: '2026-12-20', review: 'dari y' } })
      if (gone) sheet.grid.splice(1, 1)
      vi.stubGlobal('fetch', async (_: string, how: { body: string }) => { const answer = sheet.raw(how.body); return { json: async () => answer } })
      await calm(x)
      expect(daysOf(x)).toEqual(['2026-12-28', '2026-12-20'])
      expect([cell(TWO, 'visited_at'), cell(TWO, 'earlier_visits'), cell(TWO, 'review')]).toEqual(['2026-12-28', '2026-12-20', 'dari y\ndari x'])
    })
  }
})

it('keeps the words of both rows of a place that is there twice, when others wrote something else in each', async () => {
  const head = [...HEAD, 'place_id', 'geo_confidence', 'lat', 'lng']
  sheet = loadBridge([head, ...[[ONE, 'Senja Cafe'], [TWO, 'Senja Kafe']].map(([id, name]) => [...row(id, name), 'google-1', 'high', 3.1, 101.6])])
  const x = phoneOn()
  await calm(x)
  vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
  x.change({ type: 'update', ids: [ONE, TWO], patch: { visited: true, visited_at: '2026-12-28', review: 'dari x' } })
  await calm(x)
  sheet.call('update', { ids: [ONE], patch: { review: 'dari y' } })
  sheet.call('update', { ids: [TWO], patch: { review: 'dari z' } })
  vi.stubGlobal('fetch', async (_: string, how: { body: string }) => { const answer = sheet.raw(how.body); return { json: async () => answer } })
  await calm(x)
  expect([cell(ONE, 'review'), cell(TWO, 'review')]).toEqual(Array(2).fill('dari y\ndari z\ndari x'))
})

describe('words that stand inside somebody else’s words', () => {
  /** This phone wrote `mine` while it had no signal, and another one wrote `theirs`. */
  const meet = async (mine: string, theirs: string) => {
    const x = phoneOn()
    await calm(x)
    vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') })
    x.change({ type: 'update', ids: [ONE], patch: { visited: true, visited_at: '2026-12-28', review: mine } })
    await calm(x)
    sheet.call('update', { ids: [ONE], patch: { review: theirs } })
    vi.stubGlobal('fetch', async (_: string, how: { body: string }) => { const answer = sheet.raw(how.body); return { json: async () => answer } })
    await calm(x)
    return cell(ONE, 'review')
  }
  it('are kept, for they may say the opposite', async () => expect(await meet('sedap', 'tidak sedap')).toBe('tidak sedap\nsedap'))
  it('are kept the other way round too', async () => expect(await meet('tidak sedap', 'sedap')).toBe('sedap\ntidak sedap'))
  it('are kept when they are the start of a longer word', async () => expect(await meet('ok', 'okra terlalu masin')).toBe('okra terlalu masin\nok'))
  // The script keeps 1,000 letters. When there is no room for both, the text that has the other in it stays.
  const long = (n: number) => `tidak sedap ${'x'.repeat(n - 12)}`
  it('do not take the place of a long text that has them in it, when both do not fit', async () => expect(await meet('sedap', long(995))).toBe(long(995)))
  it('do not lose a long text to them either', async () => expect(await meet(long(995), 'sedap')).toBe(long(995)))
  it('go below a long text when both just fit', async () => expect(await meet('sedap', long(994))).toBe(`${long(994)}\nsedap`))
  it('are not said twice when somebody only wrote on', async () => expect(await meet('sedap', 'sedap, datang lagi')).toBe('sedap, datang lagi'))
  it('are not said twice when they have a line of their own', async () => expect(await meet('sedap', 'mahal\nsedap')).toBe('mahal\nsedap'))
})

it('what is typed in the owner’s own tab does not get in the way', async () => {
  // The tab says another day and other stars than the app's table, and the phone sees those.
  sheet = loadBridge([[...HEAD], row(ONE, 'Kedai Satu')], { tabs: { Foodies: [FOODIES, ['1', 'Kedai Satu', '', '', true, '', '★★☆☆☆', '20/12/2026']] } })
  const x = phoneOn()
  await x.sync()
  expect(x.get().places[0]).toMatchObject({ visited: true, visitedAt: '2026-12-20', stars: 2 })
  asked = []
  x.change({ type: 'update', ids: [ONE], patch: { rating: 5 } })
  while (x.get().loading) await Promise.resolve()
  expect(asked).toEqual(['sync', 'update', 'sync'])
  expect(x.get().places[0]).toMatchObject({ visitedAt: '2026-12-20', stars: 5 })
})
