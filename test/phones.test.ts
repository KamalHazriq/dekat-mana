import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Patch } from '../src/data/backend'
import { bridge } from '../src/data/bridge'
import { ListStore } from '../src/data/store'
import type { Cell } from '../src/lib/places'
import { visitAgain } from '../src/lib/visits'
import { loadBridge } from './fakeGoogle'

/**
 * Several phones on one sheet, with everything of the app between the button and Google: the list on the phone, what is sent, and the
 * script that the sheet runs. Only the network and Google itself are made up.
 */

const HEAD = ['id', 'name', 'category', 'area', 'price_raw', 'visited', 'visited_at', 'earlier_visits', 'rating', 'review', 'plan_at', 'notes', 'added_at', 'source_tabs', 'hidden', 'people']
const row = (o: Record<string, Cell>) => HEAD.map((h) => ({ category: 'food', area: 'Klang', visited: false, source_tabs: 'App', ...o })[h] ?? '')
const ONE = 'fo-00000001', TWO = 'fo-00000002', THREE = 'fo-00000003'
const FOODIES = ['No.', 'Name', 'Area', 'Food', 'Done', 'Link', 'Rating', 'Date']
const MINUTE = 60_000

interface Line {
  up: boolean
  /** How many of the next requests reach the sheet while their answers are lost. */
  lost: number
  /** Answers wait for this. */
  hold: Promise<void> | null
  asked: string[]
  /** How long a request takes to reach the sheet. */
  slow: () => number
}
type Phone = ReturnType<typeof phoneOn>
let sheet: ReturnType<typeof loadBridge>
let net: Map<string, Line>
let aina: string

function phoneOn(key: string, name: string, room = Infinity) {
  const url = `https://sheet.test/${name}`
  const line: Line = { up: true, lost: 0, hold: null, asked: [], slow: () => 0 }
  net.set(url, line)
  const disk = new Map([['dekat.connection', url]])
  const open = () => new ListStore(bridge({ url, key }), { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => { if (v.length > phone.room) throw new Error('QuotaExceededError'); disk.set(k, v) }, removeItem: (k) => void disk.delete(k) })
  const said: string[] = []
  const phone = {
    line, said, room, kept: () => disk.get('dekat.list') ?? '', store: null as unknown as ListStore,
    /** Closes the app and opens it again. Only what the phone kept is left. */
    open() {
      phone.store?.close()
      phone.store = open()
      phone.store.subscribe(() => { const m = phone.store.get().problem?.message; if (m && said.at(-1) !== m) said.push(m) })
    },
    place: (id: string) => phone.store.get().places.find((p) => p.ids[0] === id),
    set: (id: string, patch: Patch) => phone.store.change({ type: 'update', ids: [id], patch }),
    /** As the visit form does it. */
    went(id: string, day: string, more: Patch = {}) {
      const p = phone.place(id)!
      phone.set(id, { visited: true, ...(p.visited ? visitAgain(p, day) : { visited_at: day }), ...more })
    },
    off: (id: string) => phone.store.change({ type: 'remove', id }),
    waiting: () => phone.store.get().waiting,
    /** Until nothing more is on its way. */
    async calm(times = 6) { for (let i = 0; i < times; i++) await phone.store.sync() },
    async back() { line.up = true; await phone.calm() },
  }
  phone.open()
  return phone
}
const later = (ms: number) => vi.setSystemTime(Date.now() + ms)
const lines = (id: string) => sheet.grid.filter((r) => r[0] === id)
const cell = (id: string, name: string) => lines(id)[0]?.[sheet.grid[0].indexOf(name)] ?? '(no row)'
const people = (id: string) => JSON.parse(String(cell(id, 'people') || '{}'))
const days = (id: string) => [cell(id, 'visited_at'), ...String(cell(id, 'earlier_visits')).split(', ')].filter(Boolean)
async function start(...phones: Phone[]) { for (const p of phones) await p.calm() }

function newSheet() {
  net = new Map()
  sheet = loadBridge([[...HEAD], row({ id: ONE, name: 'Kedai Satu', price_raw: 'RM5', notes: 'Belakang pasar' }), row({ id: TWO, name: 'Kedai Dua', visited: true, visited_at: '2026-11-02', rating: 3, review: 'Lama' }),
    row({ id: THREE, name: 'Kedai Tiga', people: JSON.stringify({ Budi: { visited: true, visited_at: '2026-10-10', rating: 5, review: 'Kata Budi' } }) })],
  { tabs: { Foodies: [FOODIES, ['1', 'Kedai Satu', 'Klang', '', false, '', '', '']] } })
  aina = sheet.call('invite', { name: 'Aina', me: 'Siti' }).data.key
  sheet.call('invite', { name: 'Budi' })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T04:00:00Z') })
  newSheet()
  vi.stubGlobal('fetch', async (url: string, how: { body: string }) => {
    const line = net.get(url)!
    for (let i = line.slow(); i >= 0; i--) await Promise.resolve()
    if (!line.up) throw new TypeError('Failed to fetch')
    const { action } = JSON.parse(how.body)
    line.asked.push(action)
    const answer = sheet.raw(how.body)
    if (line.hold) await line.hold
    if (line.lost > 0) { line.lost--; throw new TypeError('Failed to fetch') }
    return { json: async () => answer }
  })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const WROTE: Patch = { rating: 4, review: 'Pesan ikan' }

describe('a place taken off on one phone and written about on another', () => {
  for (const wait of [1000, 5 * MINUTE, 26 * 60 * MINUTE]) {
    it(`comes back with the owner’s visit, ${wait / 1000} seconds later`, async () => {
      const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
      await start(x, y)
      x.line.up = false
      x.went(ONE, '2026-12-28', WROTE)
      await x.calm()
      y.off(ONE)
      await y.calm()
      later(wait)
      await x.back()
      expect(lines(ONE)).toHaveLength(1)
      expect([cell(ONE, 'name'), cell(ONE, 'price_raw'), cell(ONE, 'notes'), cell(ONE, 'visited_at'), cell(ONE, 'rating'), cell(ONE, 'review'), cell(ONE, 'people')]).toEqual(['Kedai Satu', 'RM5', 'Belakang pasar', '2026-12-28', 4, 'Pesan ikan', ''])
      expect(x.waiting()).toBe(0)
      expect(x.said.join()).toMatch(/Kedai Satu/)
      await y.calm()
      expect(y.place(ONE)).toMatchObject({ visited: true, stars: 4 })
    })
    it(`comes back with a friend’s visit under their name, ${wait / 1000} seconds later`, async () => {
      const x = phoneOn(aina, 'x'), y = phoneOn(sheet.key, 'y')
      await start(x, y)
      x.line.up = false
      x.went(ONE, '2026-12-28', WROTE)
      await x.calm()
      y.off(ONE)
      await y.calm()
      later(wait)
      await x.back()
      expect(lines(ONE)).toHaveLength(1)
      expect(people(ONE)).toEqual({ Aina: { visited: true, visited_at: '2026-12-28', rating: 4, review: 'Pesan ikan' } })
      expect([cell(ONE, 'visited'), cell(ONE, 'visited_at'), cell(ONE, 'rating'), cell(ONE, 'review')]).toEqual([false, '', '', ''])
      expect(x.said.join()).toMatch(/Kedai Satu/)
      await y.calm()
      expect(y.place(ONE)).toMatchObject({ visited: false, stars: 0, others: [{ name: 'Aina', stars: 4 }] })
    })
  }
  it('does so when a friend hid it, and when the friend’s own visit had kept the row', async () => {
    for (const [who, id] of [[aina, ONE], [sheet.key, THREE]]) {
      const x = phoneOn(who === aina ? sheet.key : aina, `x${id}`), y = phoneOn(who, `y${id}`)
      await start(x, y)
      x.line.up = false
      x.went(id, '2026-12-28', WROTE)
      y.off(id)
      await y.calm()
      expect(String(cell(id, 'hidden'))).toBe('true')
      later(5 * MINUTE)
      await x.back()
      expect(lines(id)).toHaveLength(1)
      expect(String(cell(id, 'hidden'))).not.toBe('true')
      expect(x.place(id)).toMatchObject({ visited: true, stars: 4, review: 'Pesan ikan' })
    }
    expect(people(THREE).Budi).toEqual({ visited: true, visited_at: '2026-10-10', rating: 5, review: 'Kata Budi' })
  })
  it('is not taken off by a phone that never saw the visit', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    y.line.up = false
    y.off(ONE)
    await y.calm()
    x.went(ONE, '2026-12-28', WROTE)
    await x.calm()
    later(5 * MINUTE)
    await y.back()
    expect([cell(ONE, 'review'), cell(ONE, 'rating')]).toEqual(['Pesan ikan', 4])
  })
  it('stays off when only its price was put right', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.line.up = false
    x.set(ONE, { price_raw: 'RM9' })
    y.off(ONE)
    await y.calm()
    later(5 * MINUTE)
    await x.back()
    expect(lines(ONE)).toHaveLength(0)
    expect(x.waiting()).toBe(0)
  })
  it('comes back once when both the owner and a friend wrote about it', async () => {
    const x = phoneOn(sheet.key, 'x'), a = phoneOn(aina, 'a'), y = phoneOn(sheet.key, 'y')
    await start(x, a, y)
    x.line.up = a.line.up = false
    x.went(ONE, '2026-12-27', { rating: 2, review: 'Kata Siti' })
    a.went(ONE, '2026-12-28', { rating: 5, review: 'Kata Aina' })
    y.off(ONE)
    await y.calm()
    later(5 * MINUTE)
    x.line.up = a.line.up = true
    await Promise.all([x.calm(), a.calm()])
    expect(lines(ONE)).toHaveLength(1)
    expect([cell(ONE, 'visited_at'), cell(ONE, 'rating'), cell(ONE, 'review')]).toEqual(['2026-12-27', 2, 'Kata Siti'])
    expect(people(ONE)).toEqual({ Aina: { visited: true, visited_at: '2026-12-28', rating: 5, review: 'Kata Aina' } })
  })
  it('does not lose the changes that wait behind it', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.line.up = false
    x.set(TWO, { price_raw: 'RM7' })
    x.went(ONE, '2026-12-28')
    x.set(ONE, { rating: 4 })
    x.set(ONE, { review: 'Pesan ikan' })
    x.set(THREE, { price_raw: 'RM8' })
    y.off(ONE)
    await y.calm()
    later(5 * MINUTE)
    await x.back()
    expect([cell(ONE, 'visited_at'), cell(ONE, 'rating'), cell(ONE, 'review'), cell(TWO, 'price_raw'), cell(THREE, 'price_raw')]).toEqual(['2026-12-28', 4, 'Pesan ikan', 'RM7', 'RM8'])
  })
  it('keeps the owner’s own earlier visits when the owner’s other phone brings it back', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.line.up = false
    x.went(TWO, '2026-12-28')
    y.off(TWO)
    await y.calm()
    later(5 * MINUTE)
    await x.back()
    expect([days(TWO), cell(TWO, 'rating'), cell(TWO, 'review')]).toEqual([['2026-12-28', '2026-11-02'], 3, 'Lama'])
  })
  it('comes back when every answer on the way is lost once', async () => {
    for (let lost = 1; lost < 8; lost++) {
      for (const key of [sheet.key, aina]) {
        const id = `fo-0000${lost}${key === aina ? 'a' : 'b'}00`.padEnd(11, '0')
        sheet.call('add', { row: { id, name: `Kedai ${id}`, category: 'food' } })
        const x = phoneOn(key, `x${id}`), y = phoneOn(sheet.key, `y${id}`)
        await start(x, y)
        x.line.up = false
        x.went(id, '2026-12-28', WROTE)
        y.off(id)
        await y.calm()
        later(5 * MINUTE)
        x.line.lost = lost
        x.line.up = true
        for (let i = 0; i < lost + 2; i++) { x.open(); await x.calm() }
        expect(lines(id)).toHaveLength(1)
        expect(x.place(id)).toMatchObject({ visited: true, stars: 4, review: 'Pesan ikan' })
        expect(x.waiting()).toBe(0)
      }
    }
  })
})

describe('the same visit from two phones of one person', () => {
  for (const who of ['the owner', 'a friend']) {
    for (const wait of [1000, 5 * MINUTE, 26 * 60 * MINUTE]) {
      it(`keeps the days and the words of both, for ${who}, ${wait / 1000} seconds later`, async () => {
        const key = who === 'the owner' ? sheet.key : aina
        const x = phoneOn(key, 'x'), y = phoneOn(key, 'y')
        await start(x, y)
        x.went(TWO, '2026-11-02', { review: 'Lama' })
        await x.calm()
        await y.calm()
        x.line.up = false
        x.went(TWO, '2026-12-27', { review: 'Dari telefon' })
        y.went(TWO, '2026-12-28', { review: 'Dari komputer' })
        await y.calm()
        later(wait)
        await x.back()
        const own = who === 'the owner' ? { d: days(TWO), r: String(cell(TWO, 'review')) } : { d: [people(TWO).Aina.visited_at, ...people(TWO).Aina.earlier_visits.split(', ')], r: people(TWO).Aina.review }
        expect(own.d).toEqual(['2026-12-28', '2026-12-27', '2026-11-02'])
        expect(own.r).toMatch(/Dari komputer/)
        expect(own.r).toMatch(/Dari telefon/)
        if (who === 'a friend') expect([days(TWO), cell(TWO, 'rating'), cell(TWO, 'review')]).toEqual([['2026-11-02'], 3, 'Lama'])
      })
    }
  }
  it('keeps the owner and a friend apart in the same second', async () => {
    const x = phoneOn(sheet.key, 'x'), a = phoneOn(aina, 'a')
    await start(x, a)
    x.went(THREE, '2026-12-28', { rating: 1, review: 'Kata Siti' })
    a.went(THREE, '2026-12-27', { rating: 5, review: 'Kata Aina' })
    await Promise.all([x.calm(), a.calm()])
    expect([cell(THREE, 'visited_at'), cell(THREE, 'rating'), cell(THREE, 'review')]).toEqual(['2026-12-28', 1, 'Kata Siti'])
    expect(people(THREE)).toEqual({ Budi: { visited: true, visited_at: '2026-10-10', rating: 5, review: 'Kata Budi' }, Aina: { visited: true, visited_at: '2026-12-27', rating: 5, review: 'Kata Aina' } })
  })
  it('keeps both days when both phones send in the same second', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.went(TWO, '2026-12-27', { review: 'Dari telefon' })
    y.went(TWO, '2026-12-28', { review: 'Dari komputer' })
    await Promise.all([x.calm(), y.calm()])
    expect(days(TWO)).toEqual(['2026-12-28', '2026-12-27', '2026-11-02'])
    expect(String(cell(TWO, 'review'))).toMatch(/telefon[^]*komputer|komputer[^]*telefon/)
  })
})

describe('an answer that was lost on the way', () => {
  it('leaves one of everything, however many are lost, also when the app was closed', async () => {
    for (const key of [sheet.key, aina]) {
      for (let lost = 1; lost < 6; lost++) {
        const x = phoneOn(key, `x${key}${lost}`)
        await x.calm()
        const id = `fo-0000000${key === aina ? 'a' : 'b'}`.slice(0, 9) + `${lost}${key === aina ? 'a' : 'b'}`
        x.line.lost = lost
        x.store.change({ type: 'add', row: { id, name: 'Baru', category: 'food', visited: true, visited_at: '2026-12-27', rating: 4, review: 'Sekali' } })
        x.went(id, '2026-12-28', { review: 'Sekali\nLagi' })
        for (let i = 0; i < lost + 2; i++) { later(MINUTE * 2); x.open(); await x.calm() }
        expect(lines(id)).toHaveLength(1)
        expect(x.place(id)).toMatchObject({ visitedAt: '2026-12-28', earlier: ['2026-12-27'], stars: 4, review: 'Sekali\nLagi' })
        expect(x.waiting()).toBe(0)
      }
    }
  })
  it('does not undo what the other phone wrote in between', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.line.lost = 1
    x.went(TWO, '2026-12-27', { review: 'Dari telefon' })
    await x.store.sync()
    x.line.up = false
    await y.calm()
    y.went(TWO, '2026-12-28', { review: 'Dari telefon\nDari komputer' })
    await y.calm()
    later(5 * MINUTE)
    await x.back()
    expect(days(TWO)).toEqual(['2026-12-28', '2026-12-27', '2026-11-02'])
    expect(cell(TWO, 'review')).toBe('Dari telefon\nDari komputer')
  })
})

describe('a change made while another is being sent', () => {
  it('goes too, after it', async () => {
    const x = phoneOn(sheet.key, 'x')
    await x.calm()
    let go = () => {}
    x.line.hold = new Promise<void>((r) => { go = r })
    x.went(ONE, '2026-12-27', { review: 'Satu' })
    for (let i = 0; i < 10; i++) await Promise.resolve()
    x.went(ONE, '2026-12-28', { review: 'Satu\nDua' })
    x.set(TWO, { rating: 5 })
    x.line.hold = null
    go()
    await x.calm()
    expect(days(ONE)).toEqual(['2026-12-28', '2026-12-27'])
    expect([cell(ONE, 'review'), cell(TWO, 'rating'), x.waiting()]).toEqual(['Satu\nDua', 5, 0])
  })
  it('is not lost when the place goes while it is on its way', async () => {
    for (const key of [sheet.key, aina]) {
      const id = key === aina ? THREE : ONE
      const x = phoneOn(key, `x${id}`), y = phoneOn(sheet.key, `y${id}`)
      await start(x, y)
      let go = () => {}
      x.line.hold = new Promise<void>((r) => { go = r })
      x.set(TWO, { price_raw: 'RM1' })
      for (let i = 0; i < 10; i++) await Promise.resolve()
      x.went(id, '2026-12-28', WROTE)
      y.off(id)
      await y.calm()
      x.line.hold = null
      go()
      await x.calm()
      expect(x.place(id)).toMatchObject({ visited: true, stars: 4, review: 'Pesan ikan' })
      expect(lines(id)).toHaveLength(1)
    }
  })
})

describe('more that can go wrong', () => {
  it('a place is not taken off, nor hidden, by a friend who had not seen the newest visit', async () => {
    const x = phoneOn(sheet.key, 'x'), a = phoneOn(aina, 'a')
    await start(x, a)
    a.line.up = false
    a.off(ONE)
    a.set(TWO, { hidden: true })
    x.went(ONE, '2026-12-28', WROTE)
    x.went(TWO, '2026-12-28')
    await x.calm()
    await a.back()
    for (const id of [ONE, TWO]) expect([x.place(id)?.visitedAt, a.place(id)?.others.map((o) => o.visitedAt), String(cell(id, 'hidden'))]).toEqual(['2026-12-28', ['2026-12-28'], ''])
    expect(a.said.join()).toMatch(/stays on the list/)
    // Now it has been seen, so it can go.
    a.off(ONE)
    await a.calm()
    expect(String(cell(ONE, 'hidden'))).toBe('true')
  })
  it('a place goes at once when nothing new was written, with its own visit on it', async () => {
    const x = phoneOn(sheet.key, 'x')
    await x.calm()
    x.went(TWO, '2026-12-28', { rating: 5, review: '  Lama \n lagi ' })
    x.off(TWO)
    await x.calm()
    expect(lines(TWO)).toHaveLength(0)
    expect(x.said).toEqual([])
    x.went(THREE, '2026-12-28')
    await x.calm()
    x.off(THREE)
    await x.calm()
    expect(String(cell(THREE, 'hidden'))).toBe('true')
    expect(x.said).toEqual([])
  })
  it('stars alone bring a hidden place back, and a new price alone does not', async () => {
    const x = phoneOn(aina, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.line.up = false
    x.set(THREE, { rating: 2 })
    y.off(THREE)
    await y.calm()
    await x.back()
    expect(x.place(THREE)).toMatchObject({ stars: 2 })
    x.line.up = false
    x.set(THREE, { price_raw: 'RM9' })
    await y.calm()
    y.off(THREE)
    await y.calm()
    await x.back()
    expect(x.place(THREE)).toBeUndefined()
  })
  it('words that replace one’s own from a moment ago stay replaced', async () => {
    const x = phoneOn(sheet.key, 'x')
    await x.calm()
    x.set(TWO, { review: 'Satu' })
    x.set(TWO, { review: 'Dua' })
    x.set(TWO, { visited: false, visited_at: '', earlier_visits: '', rating: '' })
    await x.calm()
    expect([cell(TWO, 'review'), cell(TWO, 'visited'), days(TWO)]).toEqual(['Dua', false, []])
  })
  it('days and words put right twice with no signal stay right', async () => {
    for (const key of [sheet.key, aina]) {
      const x = phoneOn(key, `x${key}`)
      await x.calm()
      x.set(ONE, { visited: true, visited_at: '2026-12-01', earlier_visits: '', review: 'Satu' })
      await x.calm()
      x.line.up = false
      x.set(ONE, { visited: true, visited_at: '2026-12-02', review: 'Dua' })
      x.set(ONE, { visited: true, visited_at: '2026-12-03', review: 'Tiga' })
      await x.calm()
      later(5 * MINUTE)
      await x.back()
      expect(x.place(ONE)).toMatchObject({ visitedAt: '2026-12-03', earlier: [], review: 'Tiga' })
    }
  })
  it('a place goes in the same second as it is written about, and is back with the visit', async () => {
    for (let slow = 0; slow < 12; slow++) {
      const id = `fo-000001${slow.toString(16)}0`
      sheet.call('add', { row: { id, name: 'Kedai Baru', category: 'food' } })
      const x = phoneOn(sheet.key, `x${slow}`), y = phoneOn(sheet.key, `y${slow}`)
      await start(x, y)
      x.line.slow = () => slow
      x.went(id, '2026-12-28', WROTE)
      y.off(id)
      await Promise.all([x.calm(), y.calm()])
      expect([slow, lines(id).length, cell(id, 'review')]).toEqual([slow, 1, 'Pesan ikan'])
    }
  })
  it('words too long to keep together do not go back and forth for ever', async () => {
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.line.asked.length = y.line.asked.length = 0
    x.went(TWO, '2026-12-27', { review: 'x'.repeat(700) })
    y.went(TWO, '2026-12-28', { review: 'y'.repeat(700) })
    await Promise.all([x.calm(), y.calm()])
    // Twelve of them are this test looking.
    expect(x.line.asked.length + y.line.asked.length).toBeLessThan(24)
    expect(String(cell(TWO, 'review'))).toMatch(/^(x{700}|y{700})$/)
    expect(days(TWO)).toEqual(['2026-12-28', '2026-12-27', '2026-11-02'])
  })
  it('a full phone that was closed can still put a place back', async () => {
    for (let i = 0; i < 40; i++) sheet.call('add', { row: { id: `fo-0000a0${String(i).padStart(2, '0')}`, name: `Kedai ${i}`, category: 'food', notes: 'n'.repeat(40) } })
    const x = phoneOn(sheet.key, 'x'), y = phoneOn(sheet.key, 'y')
    await start(x, y)
    x.room = x.kept().length
    x.line.up = false
    x.went(ONE, '2026-12-28', WROTE)
    await x.calm()
    expect(x.store.get().unkept).toBe(false)
    y.off(ONE)
    await y.calm()
    x.open()
    await x.back()
    expect([lines(ONE).length, cell(ONE, 'name'), cell(ONE, 'review')]).toEqual([1, 'Kedai Satu', 'Pesan ikan'])
  })
  it('a friend who puts a place back does not take the owner’s visit for their own', async () => {
    const a = phoneOn(aina, 'a'), y = phoneOn(sheet.key, 'y')
    await start(a, y)
    a.line.up = false
    a.went(TWO, '2026-12-28', WROTE)
    y.off(TWO)
    await y.calm()
    await a.back()
    expect(people(TWO)).toEqual({ Aina: { visited: true, visited_at: '2026-12-28', rating: 4, review: 'Pesan ikan' } })
    // The owner took this away with the place. A friend's phone may not write it for them.
    expect(cell(TWO, 'review')).toBe('')
  })
  it('a visit costs no more than one more question to the sheet', async () => {
    const x = phoneOn(sheet.key, 'x')
    await x.calm()
    x.line.asked.length = 0
    x.went(ONE, '2026-12-28', WROTE)
    while (x.store.get().loading) await Promise.resolve()
    expect(x.line.asked).toEqual(['sync', 'update', 'sync'])
  })
})

describe('four phones for a while, at random', () => {
  /** The same numbers every time. */
  const dice = (seed: number) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5 | 0), ((seed ^ (seed >>> 14)) >>> 0) / 2 ** 32)
  it('lose nothing that the one who took a place off had not seen', async () => {
    const gone: string[] = []
    for (let game = 1; game <= Number(process.env.GAMES ?? 25); game++) {
      newSheet()
      const roll = dice(game * 7919), pick = <T,>(of: T[]) => of[Math.floor(roll() * of.length)]
      const ids = [0, 1].map((n) => `fo-00${(game * 16 + n).toString(16).padStart(6, '0')}`)
      for (const id of ids) sheet.call('add', { row: { id, name: `Kedai ${id}`, category: 'food' } })
      const phones = [sheet.key, sheet.key, aina, aina].map((k, i) => phoneOn(k, `g${game}p${i}`))
      await start(...phones)
      const wrote: { id: string; word: string; day: string }[] = [], taken: { id: string; knew: string }[] = []
      for (let step = 0; step < 24; step++) {
        const p = pick(phones), id = pick(ids), at = p.place(id), what = roll()
        later(Math.floor(roll() * 90_000))
        if (what < 0.4 && at) {
          const word = `k${game}x${step}y`, day = new Date(Date.UTC(2020, 0, 1 + step)).toISOString().slice(0, 10)
          p.went(id, day, { review: [at.review, word].filter(Boolean).join('\n') })
          wrote.push({ id, word, day })
        } else if (what < 0.52 && at) {
          taken.push({ id, knew: p.kept() })
          p.off(id)
        } else if (what < 0.65) p.line.up = !p.line.up
        else if (what < 0.72) p.line.lost = 1
        else if (what < 0.78) p.open()
        await p.calm(3)
      }
      for (const p of phones) { p.line.lost = 0; await p.back() }
      for (const p of phones) await p.calm(2)
      for (const id of ids) if (lines(id).length > 1) gone.push(`game ${game}: ${id} is there twice`)
      for (const p of phones) if (p.waiting()) gone.push(`game ${game}: something still waits`)
      for (const w of wrote) {
        if (taken.some((t) => t.id === w.id && t.knew.includes(w.word))) continue
        const row = JSON.stringify(lines(w.id)[0] ?? '')
        if (!row.includes(w.word) || !row.includes(w.day)) gone.push(`game ${game}: ${w.word} ${w.day}`)
        else if (String(cell(w.id, 'hidden')) === 'true') gone.push(`game ${game}: ${w.word} is out of sight`)
      }
    }
    expect(gone).toEqual([])
  }, 600_000)
})
