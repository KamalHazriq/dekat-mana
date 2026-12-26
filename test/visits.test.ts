import { describe, expect, it } from 'vitest'
import { earlierFinds, fromCandidate, isFind, locateFinds, lookFor, rowOf, toFind, type RawFind } from '../src/data/finds'
import { STARTER } from '../src/data/starter'
import { BackendError, type Backend, type Candidate } from '../src/data/backend'
import { appeal, because, hourly, liking, shuffled } from '../src/lib/pick'
import { parseSheet, type Place } from '../src/lib/places'
import { ripe, withTrip } from '../src/lib/trips'
import { readDays, sayEarlier, visitAgain, byMonth, byStars, cleanDay, dayKey, isOver, parseDay, sayDay, sayUntil, soon, taste, trendedIn } from '../src/lib/visits'

describe('trendedIn', () => {
  it('stops saying "now" after about six weeks', () => {
    const at = new Date(2026, 11, 26).getTime()
    expect(trendedIn(at, new Date(2027, 0, 20).getTime())).toBe('')
    expect(trendedIn(at, new Date(2027, 3, 25).getTime())).toBe('Trending in December')
    expect(trendedIn(at, new Date(2027, 11, 1).getTime())).toBe('Trending in December 2026')
  })
})

describe('trips', () => {
  const hour = 3_600_000
  it('asks an hour after directions were opened, and stops after five days', () => {
    const trips = [{ id: 'a', at: 0 }]
    expect(ripe(trips, 0.9 * hour)).toEqual([])
    expect(ripe(trips, hour)).toHaveLength(1)
    expect(ripe(trips, 119 * hour)).toHaveLength(1)
    expect(ripe(trips, 120 * hour)).toEqual([])
  })
  it('keeps one trip for each place, the newest first', () => {
    const t = withTrip(withTrip(withTrip([], 'a', 1), 'b', 2), 'a', 3)
    expect(t).toEqual([{ id: 'a', at: 3 }, { id: 'b', at: 2 }])
    let many = t
    for (let i = 0; i < 20; i++) many = withTrip(many, `p${i}`, 10 + i)
    expect(many).toHaveLength(8)
    expect(many[0].id).toBe('p19')
  })
})

// A Saturday.
const NOW = new Date(2026, 11, 26, 23, 30)

describe('days', () => {
  it('reads both ways a day is written, and nothing else', () => {
    expect(cleanDay('2026-12-05')).toBe('2026-12-05')
    expect(cleanDay('5/12/2026')).toBe('2026-12-05')
    expect(cleanDay('05.12.26')).toBe('2026-12-05')
    for (const bad of ['', 'soon', '31/02/2026', '2026-13-01', 'https://vt.tiktok.com/2026-12-05', '12']) expect(cleanDay(bad)).toBe('')
    expect(parseDay('2024-02-29')).not.toBeNull()
  })
  it('means the day where the phone is, up to midnight', () => {
    expect(dayKey(NOW)).toBe('2026-12-26')
  })
  it('says a day the way a person would', () => {
    const say = (d: string) => sayDay(d, NOW)
    expect(say('2026-12-26')).toBe('today')
    expect(say('2026-12-25')).toBe('yesterday')
    expect(say('2026-12-27')).toBe('tomorrow')
    expect(say('2026-12-30')).toBe('on Wednesday')
    expect(say('2027-01-02')).toBe('on 2 January')
    expect(say('2026-03-01')).toBe('on 1 March')
    expect(say('2025-12-01')).toBe('on 1 December 2025')
    expect(say('not a day')).toBe('')
  })
  it('offers today, tomorrow and the weekend, each once', () => {
    expect(soon(NOW).map((d) => d.label)).toEqual(['Today', 'Tomorrow', 'Saturday', 'Sunday'])
    expect(soon(new Date(2026, 11, 23)).map((d) => d.day)).toEqual(['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'])
    for (let i = 0; i < 7; i++) expect(new Set(soon(new Date(2026, 11, 20 + i)).map((d) => d.day)).size).toBe(4)
  })
  it('puts the diary in months, newest first, and undated visits last', () => {
    const p = (name: string, visitedAt: string) => ({ name, visitedAt }) as Place
    expect(byMonth([p('A', ''), p('B', '2026-11-02'), p('C', '2026-12-01'), p('D', '2026-11-20')]).map((m) => [m.label, m.places.map((x) => x.name)])).toEqual([
      ['December 2026', ['C']], ['November 2026', ['D', 'B']], ['No date', ['A']],
    ])
  })
})

describe('the last day of something', () => {
  const now = new Date(2026, 11, 26, 20)
  it('is said shortly, and only a real date can be over', () => {
    expect(['2026-12-26', '2026-12-27', '2027-01-04', '2028-01-04', 'end of January', ''].map((t) => sayUntil(t, now))).toEqual(['today', 'tomorrow', '4 January', '4 January 2028', 'end of January', ''])
    expect(['2026-12-25', '2026-12-26', '2027-01-04', 'end of January', ''].map((t) => isOver(t, now))).toEqual([true, false, false, false, false])
  })
})

describe('going again', () => {
  it('keeps the latest day first and the ones before it, each once', () => {
    expect(visitAgain({ visitedAt: '2026-11-16', earlier: ['2026-08-03'] }, '2026-12-26')).toEqual({ visited_at: '2026-12-26', earlier_visits: '2026-11-16, 2026-08-03' })
    expect(visitAgain({ visitedAt: '2026-11-16', earlier: [] }, '2026-10-01')).toEqual({ visited_at: '2026-11-16', earlier_visits: '2026-10-01' })
    expect(visitAgain({ visitedAt: '2026-11-16', earlier: [] }, '2026-11-16')).toEqual({ visited_at: '2026-11-16', earlier_visits: '' })
    expect(visitAgain({ visitedAt: '', earlier: [] }, '2026-11-16')).toEqual({ visited_at: '2026-11-16', earlier_visits: '' })
  })
  it('reads the days however the sheet hands them back', () => {
    expect(readDays('2026-08-03, 16/11/2026; , nonsense, 2026-08-03')).toEqual(['2026-11-16', '2026-08-03'])
    const [p] = parseSheet([['id', 'name', 'visited', 'visited_at', 'earlier_visits'], ['a1', 'Kedai', true, '2026-12-26', '2026-12-26, 2026-11-16']])
    expect(p.earlier).toEqual(['2026-11-16'])
  })
  it('says the days before', () => {
    const now = new Date(2026, 11, 26)
    expect(sayEarlier([], now)).toBe('')
    expect(sayEarlier(['2026-12-25'], now)).toBe('Before that, yesterday')
    expect(sayEarlier(['2026-11-16', '2026-08-03'], now)).toBe('Before that, on 16 November and on 3 August')
    expect(sayEarlier(['2026-11-16', '2026-08-03', '2025-01-02', '2024-01-02'], now)).toBe('Before that, on 16 November, on 3 August and 2 more times')
  })
})

describe('favourites', () => {
  it('come best first, newest first within the same stars, unrated last', () => {
    const p = (name: string, stars: number, visitedAt = '') => ({ name, stars, visitedAt }) as Place
    const got = byStars([p('Old four', 4, '2026-01-02'), p('None', 0), p('Five', 5), p('New four', 4, '2026-12-02')])
    expect(got.map((g) => [g.label, ...g.places.map((x) => x.name)])).toEqual([['One of the best', 'Five'], ['Really good', 'New four', 'Old four'], ['Not rated yet', 'None']])
  })
})

describe('taste', () => {
  const p = (category: string, stars: number) => ({ category, stars }) as Place
  it('waits for five ratings, and only names a favourite that is clear', () => {
    expect(taste([p('food', 5), p('food', 5), p('food', 5), p('food', 0), p('cafe', 4)])).toBe('')
    expect(taste([p('food', 3), p('food', 3), p('food', 4), p('cafe', 5), p('cafe', 5), p('cafe', 4), p('cafe', 0)])).toBe('You like cafes best')
    expect(taste([p('food', 4), p('food', 4), p('food', 4), p('cafe', 4), p('cafe', 4), p('cafe', 4)])).toBe('6 rated, 4.0 on average')
    expect(taste([p('food', 5), p('food', 4), p('food', 3), p('cafe', 5), p('activity', 5)])).toBe('5 rated, 4.4 on average')
    // Trips and dates are one kind in the app.
    expect(taste([p('date', 5), p('travel', 5), p('travel', 5), p('food', 2), p('food', 2), p('food', 2)])).toMatch(/dates best/)
  })
})

describe('picking for someone', () => {
  it('prefers what is close and well liked, and survives a place with no rating', () => {
    expect(appeal(5, 4.6, 2000)).toBeGreaterThan(appeal(40, 4.6, 2000))
    expect(appeal(10, 4.6, 2000)).toBeGreaterThan(appeal(10, 3.2, 2000))
    expect(appeal(10, null, null)).toBeGreaterThan(0)
    expect(appeal(0, 1, 1)).toBeGreaterThan(0)
  })
  it('leans towards a meal at mealtimes and a cafe in between, and never rules anything out', () => {
    expect(hourly('food', 12)).toBeGreaterThan(hourly('food', 15))
    expect(hourly('cafe', 15)).toBeGreaterThan(hourly('cafe', 12))
    for (let h = 0; h < 24; h++) for (const c of ['food', 'cafe', 'activity', 'date', 'travel', '']) expect(hourly(c, h)).toBeGreaterThanOrEqual(1)
  })
  it('learns from their own stars, by kind of place, and never rules a kind out', () => {
    const p = (name: string, type: string, stars = 0, more: Partial<Place> = {}) => ({ ids: [name], name, cuisine: '', type, stars, visitedAt: '', googleRating: null, googleReviews: null, ...more }) as Place
    const rated = [p('Slice', 'Pizza Restaurant', 5), p('Slab', 'pizza', 4), p('Bun', 'Burger', 1), p('Anywhere', 'Restaurant', 5)]
    expect(liking(p('New', 'Pizza Restaurant'), rated)).toBeGreaterThan(1)
    expect(liking(p('New', 'Burger'), rated)).toBeLessThan(1)
    expect(liking(p('New', 'Burger'), rated)).toBeGreaterThan(0)
    expect(liking(p('New', 'Restaurant'), rated)).toBe(1)
    expect(liking(p('New', 'Museum'), rated)).toBe(1)
  })
  it('says why a place came up, only when it is true', () => {
    const p = (name: string, minutes: number, more: Partial<Place> = {}) => ({ place: { ids: [name], name, cuisine: '', type: '', stars: 0, visitedAt: '', googleRating: null, googleReviews: null, ...more } as Place, minutes })
    const near = p('Near', 4), top = p('Top', 9, { googleRating: 4.8, googleReviews: 900 }), hyped = p('Hyped', 12, { googleRating: 5, googleReviews: 6 }), slice = p('Slice', 15, { type: 'Pizza Restaurant' })
    const all = [near, top, hyped, slice]
    const been = [p('Napoli', 0, { cuisine: 'Pizza', stars: 5 }).place]
    expect(because(slice, all, been)).toBe('Same kind as Napoli, which you gave 5 stars')
    expect(because(near, all, been)).toBe('The closest of these')
    expect(because(top, all, been)).toBe('The best rated of these on Google')
    expect(because(hyped, all, been)).toBe('')
    expect(because(slice, all, [])).toBe('')
    expect(because(near, [near, p('Tied', 4), top, slice], [])).toBe('')
    expect(because(near, [near, top], [])).toBe('')
    const many = Array.from({ length: 20 }, (_, i) => p(`N${i}`, i + 1, { googleRating: 4 + i / 25, googleReviews: 500 }))
    expect(many.map((o) => because(o, many, []))).toEqual(['The closest of these', ...Array(4).fill('One of the 5 closest'), ...Array(10).fill(''), ...Array(4).fill('One of the 5 best rated on Google'), 'The best rated of these on Google'])
  })
  it('keeps every place, once', () => {
    const all = Array.from({ length: 50 }, (_, i) => i)
    expect(shuffled(all, () => 0).sort((a, b) => a - b)).toEqual(all)
    let first = 0
    for (let i = 0; i < 300; i++) if (shuffled(['far', 'near'], (x) => (x === 'near' ? 5 : 1))[0] === 'near') first++
    expect(first).toBeGreaterThan(200)
  })
})

const raw = (name: string, more: Partial<RawFind> = {}): RawFind => ({ name, area: 'SS15', city: 'Subang Jaya', what: 'Ramen', why: 'New.', get: 'Shio', price: 'RM20', until: '', source: 'https://guide.example/a', title: 'Guide', ...more })
const at = (name: string, lat: number, lng: number): Candidate => ({ name, address: `${name} street`, lat, lng, placeId: `id-${name}`, area: '', city: '', exact: true })

describe('finds', () => {
  it('become a row on the list with the reason and where it was read', () => {
    const f = toFind(raw('Ramen Baru', { lat: 3, lng: 101, exact: true, until: '4 April' }), 'food')
    expect(isFind(f)).toBe(true)
    expect(rowOf(f)).toMatchObject({ name: 'Ramen Baru', category: 'food', cuisine: 'Ramen', notes: 'New.\nTry: Shio\nUntil 4 April', source_link: 'https://guide.example/a', lat: 3, lng: 101, geo_confidence: 'high', visited: false })
    expect(rowOf(toFind(raw('Pameran'), 'activity'))).toMatchObject({ primary_type: 'Ramen', lat: '', geo_confidence: 'skipped' })
    expect(rowOf(f).id).not.toBe(rowOf(f).id)
  })
  it('keep the same id between two looks, and different ones for two branches', () => {
    expect(toFind(raw('Ramen Baru'), 'food').ids).toEqual(toFind(raw('Ramen  baru', { why: 'Other' }), 'food').ids)
    expect(fromCandidate(at('Zus', 3, 101), '').ids).not.toEqual(fromCandidate(at('Zus', 3.1, 101), '').ids)
  })
  it('are placed at the branch in the named area, or in the middle of the area', async () => {
    const backend = {
      lookup: async (q: string) => (q === 'SS15, Subang Jaya' ? [at('SS15', 3.076, 101.588)] : q.startsWith('Ramen Baru') ? [at('Ramen Baru', 3.2, 101.7), at('Ramen Baru', 3.077, 101.589)] : []),
    } as unknown as Backend
    const [shop, lost] = await locateFinds([raw('Ramen Baru'), raw('Tiada Peta')], backend, null)
    expect(shop).toMatchObject({ lat: 3.077, exact: true, placeId: 'id-Ramen Baru' })
    expect(lost).toMatchObject({ lat: 3.076, exact: false, placeId: '' })
  })
  it('are asked for again only after a lost connection, by looking whether they are ready', async () => {
    const asked: unknown[] = []
    const answers = [new BackendError('offline', '', true), { state: 'busy' }, { state: 'done', topic: 'food', area: 'X', at: 1, places: [] }]
    const backend = { trending: async (_t: string, _a: string, ask: unknown) => { asked.push(ask); const a = answers.shift(); if (a instanceof Error) throw a; return a } } as unknown as Backend
    expect(await lookFor(backend, 'food', 'X', true, 0)).toMatchObject({ at: 1 })
    expect(asked).toEqual([{ again: true }, { peek: true }, { peek: true }])
  })
  it('of a new look stand above the earlier ones, which go after three months', () => {
    const day = 86_400_000
    const look = (at: number, names: string[], before?: RawFind[]) => ({ topic: 'food' as const, area: 'X', at: at * day, places: names.map((n) => raw(n)), before })
    const old = look(100, ['A', 'B'], [{ ...raw('C'), at: 60 * day }, { ...raw('Gone'), at: 5 * day }, { ...raw('B'), at: 50 * day }])
    expect(earlierFinds(look(110, ['a', 'D']), [old, undefined]).map((p) => p.name)).toEqual(['B', 'C'])
    expect(earlierFinds(look(300, ['D']), [old])).toEqual([])
    expect(toFind(raw('B'), 'food', true).before).toBe(true)
  })
  it('are only asked after, never paid for again, when the app was closed in the middle', async () => {
    const asked: unknown[] = []
    const answers = [{ state: 'busy' }, { state: 'done', topic: 'food', area: 'X', at: 1, places: [] }, { state: 'none' }]
    const backend = { trending: async (_t: string, _a: string, ask: unknown) => { asked.push(ask); return answers.shift() } } as unknown as Backend
    expect(await lookFor(backend, 'food', 'X', 'resume', 0)).toMatchObject({ at: 1 })
    expect(await lookFor(backend, 'food', 'X', 'resume', 0)).toBe('none')
    expect(asked).toEqual([{ peek: true }, { peek: true }, { peek: true }])
  })
  it('treat a script from before this existed as switched off', async () => {
    const backend = { trending: async () => { throw new BackendError('bad_request', '', false) } } as unknown as Backend
    expect(await lookFor(backend, 'food', 'X', false, 0)).toBe('off')
  })
})

describe('the collection that comes with the app', () => {
  it('names where every place was read, and puts none outside the Klang Valley', () => {
    expect(STARTER.map((l) => l.topic)).toEqual(['food', 'cafe', 'activity', 'date'])
    for (const l of STARTER) {
      const ids = l.places.map((p) => toFind(p, l.topic).ids[0])
      expect(new Set(ids).size).toBe(ids.length)
      for (const p of l.places) {
        expect(p.source).toMatch(/^https:\/\//)
        expect(p.why).not.toBe('')
        if (p.lat !== undefined) {
          expect(p.lat).toBeGreaterThan(2.7); expect(p.lat).toBeLessThan(3.4)
          expect(p.lng).toBeGreaterThan(101.3); expect(p.lng).toBeLessThan(101.9)
        }
      }
    }
  })
})
