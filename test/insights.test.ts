import { describe, expect, it } from 'vitest'
import {
  adviceOn, clustersOf, dayCurve, ENDS, habitsOf, inReach, minutesTo, momentOf, OPENS, sayAdvice, sayGaps, sayHabit, sayMix, sideOf, spotsFrom, starGaps, visitMonths, type Moment, type Spot,
} from '../src/lib/insights'
import { distance, type Point } from '../src/lib/geo'
import { parseSheet, type Cell, type Place } from '../src/lib/places'

const HOME: Point = { lat: 3.07, lng: 101.6 }
/** 29 December 2026 is a Tuesday. */
const TUE = new Date(2026, 11, 29)
const at = (h: number, m = 0, day = TUE) => momentOf(day, h * 60 + m)

const HEAD = ['id', 'name', 'category', 'area', 'city', 'cuisine', 'lat', 'lng', 'geo_confidence', 'google_name', 'google_rating', 'primary_type', 'visited', 'visited_at', 'rating', 'earlier_visits', 'place_id']
let next = 0
/** A made-up place, `north` and `east` metres from home. */
const place = (row: Record<string, Cell> = {}, north?: number, east = 0): Place => {
  const id = `zz-${++next}`
  const pin = north === undefined ? {} : { lat: HOME.lat + north / 111_195, lng: HOME.lng + east / (111_195 * Math.cos((HOME.lat * Math.PI) / 180)) }
  const full: Record<string, Cell> = { id, name: `Kedai Rekaan ${id}`, category: 'food', geo_confidence: north === undefined ? 'skipped' : 'high', ...pin, ...row }
  return parseSheet([HEAD, HEAD.map((h) => full[h] ?? '')])[0]
}
/** Ten metres a second on an empty road, when nobody has worked it out. */
const guess = (m: number) => m / 10
const spots = (places: Place[], known: (p: Place & Point) => { clear: number; metres: number } | undefined = () => undefined, rough = false) => spotsFrom(places, HOME, rough, known, guess)
/** A drive of so many minutes on an empty road. */
const drive = (clear: number, row: Record<string, Cell> = {}, north = 3000, east = 0): Spot => ({ ...spots([place(row, north, east)])[0], clear: clear * 60 })

describe('spotsFrom', () => {
  it('leaves out what has no pin, and says how far and which way the rest is', () => {
    const got = spots([place(), place({}, 0, 5000), place({}, -2000, 0)])
    expect(got).toHaveLength(2)
    expect(got[0].metres).toBeGreaterThan(4950)
    expect(got[0].metres).toBeLessThan(5050)
    expect(got[0].bearing).toBeCloseTo(90, 0)
    expect(got[1].bearing).toBeCloseTo(180, 0)
  })
  it('uses a drive that was worked out, and says when it is a guess', () => {
    const [a, b] = [place({}, 4000), place({}, 6000)]
    const got = spots([a, b], (p) => (p.ids[0] === a.ids[0] ? { clear: 420, metres: 5300 } : undefined))
    expect(got[0]).toMatchObject({ clear: 420, road: 5300, guessed: false })
    expect(got[1].guessed).toBe(true)
    expect(got[1].road).toBeUndefined()
    expect(got[1].clear).toBeCloseTo(600, -1)
  })
  it('makes a short way a walk, whatever is known about the drive, but not from a rough spot', () => {
    const near = place({}, 300)
    expect(spots([near], () => ({ clear: 60, metres: 900 }))[0]).toMatchObject({ clear: null, guessed: false })
    expect(spots([near], undefined, true)[0].clear).not.toBeNull()
    // From an area chosen by hand the list still calls 600 metres a walk.
    expect(spots([place({}, 600)], undefined, true)[0].clear).toBeNull()
  })
  it('takes a place at your own feet, and an empty list', () => {
    const [here] = spots([place({}, 0)])
    expect(here.metres).toBe(0)
    expect(Number.isFinite(here.bearing)).toBe(true)
    expect(minutesTo(here, at(18))).toBeGreaterThanOrEqual(0)
    expect(spots([])).toEqual([])
  })
})

describe('minutesTo', () => {
  it('is the same walk at any hour', () => {
    const [walk] = spots([place({}, 520)])
    const all = [4, 8, 13, 18, 23].map((h) => minutesTo(walk, at(h, 30)))
    expect(new Set(all).size).toBe(1)
    expect(all[0]).toBe(9)
  })
  it('is a longer drive in the evening than at night, and never less than a minute', () => {
    expect(minutesTo(drive(10), at(18, 30))).toBeGreaterThan(minutesTo(drive(10), at(3)) + 8)
    expect(minutesTo(drive(0.1), at(3))).toBe(1)
  })
})

describe('the day', () => {
  it('runs on past midnight into the next day', () => {
    expect(momentOf(TUE, 25 * 60 + 20)).toEqual(new Date(2026, 11, 30, 1, 20))
    expect(momentOf(new Date(2026, 11, 31), 24 * 60)).toEqual(new Date(2027, 0, 1))
  })
  it('counts what is in reach at each step, from the morning to two at night', () => {
    const list = [drive(5), drive(12), drive(30), ...spots([place({}, 200)])]
    const curve = dayCurve(list, 20, TUE)
    expect(curve[0].at).toBe(OPENS)
    expect(curve.at(-1)!.at).toBe(ENDS)
    for (const m of curve) expect(m.n).toBe(inReach(list, 20, momentOf(TUE, m.at)))
    expect(curve.find((m) => m.at === 18 * 60 + 20)!.n).toBeLessThan(curve.at(-1)!.n)
    expect(inReach(list, 60, at(3))).toBe(4)
  })
  it('counts the same as one by one, on every day of the week and for any limit', () => {
    const list = [...Array.from({ length: 70 }, (_, i) => drive(1 + i)), ...spots([place({}, 200), place({}, 700)])]
    for (let d = 0; d < 7; d++) for (const limit of [10, 20, 30, 45, 60]) {
      const day = new Date(2026, 11, 27 + d)
      expect(dayCurve(list, limit, day).map((m) => m.n)).toEqual(dayCurve(list, limit, day).map((m) => list.filter((s) => minutesTo(s, momentOf(day, m.at)) <= limit).length))
    }
  })
  it('uses the roads of the next day after midnight', () => {
    // Saturday runs into Sunday: at one in the night it is Sunday's curve that counts.
    const sat = new Date(2027, 0, 2)
    const d = drive(20)
    const one = dayCurve([d], minutesTo(d, new Date(2027, 0, 3, 1, 0)), sat).find((m) => m.at === 25 * 60)!
    expect(one.n).toBe(1)
  })
  it('starts earlier when asked, and is flat for an empty list', () => {
    expect(dayCurve([], 20, TUE, 60)[0]).toEqual({ at: 60, n: 0 })
    expect(dayCurve([], 20, TUE).every((m) => m.n === 0)).toBe(true)
  })
})

describe('adviceOn', () => {
  const line = (...ns: [h: number, n: number][]): Moment[] => ns.map(([h, n]) => ({ at: h * 60, n }))
  it('says to wait when a good deal more comes into reach', () => {
    const got = adviceOn(line([17, 10], [18, 6], [19, 9], [20, 18], [21, 20]), { at: 18 * 60, n: 6 })
    expect(got).toEqual({ say: 'wait', at: 20 * 60, more: 12 })
  })
  it('says to go when the roads are about to fill', () => {
    expect(adviceOn(line([15, 20], [16, 20], [18, 8], [20, 19]), { at: 15 * 60, n: 20 })).toEqual({ say: 'go', at: 18 * 60, fewer: 12 })
  })
  it('names the best and the worst hour of another day, but no hour before nine', () => {
    expect(adviceOn(line([6, 20], [9, 12], [18, 5], [21, 18]), null)).toEqual({ say: 'best', at: 21 * 60, n: 18, worst: { at: 18 * 60, n: 5 } })
    expect(adviceOn(line([6, 20], [9, 18], [18, 5], [21, 18]), null)).toEqual({ say: 'best', at: 9 * 60, n: 18, worst: { at: 18 * 60, n: 5 } })
  })
  it('does not send anyone out in the night, before the day has begun', () => {
    const curve = line([6, 20], [9, 12], [18, 5], [21, 18])
    for (const hour of [0, 1, 4, 5]) expect(adviceOn(curve, { at: hour * 60 + 20, n: 20 }).say).not.toBe('go')
  })
  it('does not call an hour the best while more is in reach now', () => {
    const got = adviceOn(line([9, 12], [18, 5], [21, 18]), { at: 4 * 60 + 50, n: 40 })
    expect(sayAdvice(got, 20, true)).toBe('Later today it is best at 9 pm, with 18 in reach. At 6 pm it is 5.')
    expect(sayAdvice(got, 20, false)).toBe('Best at 9 pm, with 18 in reach. At 6 pm it is 5.')
  })
  it('says nothing about one place more or less', () => {
    expect(adviceOn(line([18, 5], [20, 6]), { at: 18 * 60, n: 5 }).say).toBe('same')
    expect(adviceOn(line([18, 5], [20, 4]), { at: 18 * 60, n: 5 }).say).toBe('same')
    expect(adviceOn(line([18, 5], [20, 6]), null).say).toBe('same')
    // Two out of forty is no more than one out of five.
    expect(adviceOn(line([18, 38], [20, 40]), { at: 18 * 60, n: 38 }).say).toBe('same')
    expect(adviceOn(line([18, 5], [20, 7]), { at: 18 * 60, n: 5 })).toEqual({ say: 'wait', at: 20 * 60, more: 2 })
  })
  it('says so when nothing is in reach all day', () => {
    expect(adviceOn(line([18, 0], [20, 0]), { at: 18 * 60, n: 0 }).say).toBe('none')
    expect(adviceOn(line([18, 0]), null).say).toBe('none')
    expect(adviceOn([], { at: 18 * 60, n: 0 }).say).toBe('none')
    expect(adviceOn([], null).say).toBe('none')
  })
  it('never sends anyone out in the middle of the night for clear roads', () => {
    const curve = line([20, 5], [22, 6], [24, 30], [25, 30])
    expect(adviceOn(curve, { at: 20 * 60, n: 5 }).say).toBe('same')
    expect(adviceOn(curve, null).say).toBe('same')
    expect(adviceOn(curve, { at: 23 * 60, n: 12 }).say).toBe('same')
    // Late in the evening nothing is left to wait for, but what is in reach still counts.
    expect(adviceOn(curve, { at: 23 * 60, n: 0 }).say).not.toBe('wait')
  })
  it('only ever points forward', () => {
    const list = [3, 5, 8, 9, 11, 12, 13, 15, 18, 22].map((m) => drive(m))
    const curve = dayCurve(list, 20, TUE)
    for (let now = OPENS; now < 24 * 60; now += 25) {
      const got = adviceOn(curve, { at: now, n: inReach(list, 20, momentOf(TUE, now)) })
      if (got.say === 'wait' || got.say === 'go') expect(got.at).toBeGreaterThan(now)
      if (got.say === 'wait') expect(inReach(list, 20, momentOf(TUE, got.at)) - inReach(list, 20, momentOf(TUE, now))).toBe(got.more)
    }
  })
})

describe('sideOf', () => {
  const ring = (...degrees: number[]) => spots(degrees.map((d) => place({}, 3000 * Math.cos((d * Math.PI) / 180), 3000 * Math.sin((d * Math.PI) / 180))))
  it('names the side that has half of them', () => {
    expect(sideOf(ring(80, 85, 90, 95, 100, 270))).toBe('east')
    expect(sideOf(ring(350, 355, 0, 5, 10, 180))).toBe('north')
  })
  it('says nothing when they are all around, or few', () => {
    expect(sideOf(ring(0, 60, 120, 180, 240, 300))).toBe('')
    expect(sideOf(ring(90, 90, 90))).toBe('')
    expect(sideOf([])).toBe('')
  })
})

describe('clustersOf', () => {
  const group = (north: number, east: number, n: number, row: Record<string, Cell> = {}) => Array.from({ length: n }, (_, i) => place({ area: 'Taman Rekaan', ...row }, north + i * 90, east))
  it('finds places that stand together, the most for the least driving first', () => {
    const got = clustersOf(spots([...group(8000, 0, 5), ...group(0, 6000, 3, { area: 'Kampung Contoh' }), place({}, -5000)]), at(20))
    expect(got.map((c) => [c.area, c.places.length])).toEqual([['Taman Rekaan', 5], ['Kampung Contoh', 3]])
    expect(got[0].minutes).toBe(Math.min(...spots(got[0].places).map((s) => minutesTo(s, at(20)))))
    expect(got[0].walk).toBeGreaterThanOrEqual(5)
    expect(got[0].walk).toBeLessThanOrEqual(8)
  })
  it('puts no place in two of them', () => {
    const got = clustersOf(spots(group(4000, 0, 24)), at(20))
    const ids = got.flatMap((c) => c.places.map((p) => p.ids[0]))
    expect(new Set(ids).size).toBe(ids.length)
    expect(got.length).toBeGreaterThan(1)
    expect(got.length).toBeLessThanOrEqual(3)
    for (const c of got) expect(c.places.length).toBeGreaterThanOrEqual(3)
  })
  it('leaves out doubtful pins, pairs, and what is too far for an evening', () => {
    expect(clustersOf(spots(group(4000, 0, 4, { geo_confidence: 'low' })), at(20))).toEqual([])
    expect(clustersOf(spots(group(4000, 0, 2)), at(20))).toEqual([])
    expect(clustersOf(spots(group(200_000, 0, 5)), at(20))).toEqual([])
    expect(clustersOf([], at(20))).toEqual([])
  })
  it('never calls two of them farther apart than it says', () => {
    for (const c of clustersOf(spots([...group(4000, 0, 9), ...group(4000, 300, 6), ...group(4300, 500, 5)]), at(20))) {
      const far = Math.max(...c.places.flatMap((a) => c.places.map((b) => distance(a, b))))
      expect(c.walk).toBe(Math.max(1, Math.round((far * 1.3) / 78)))
    }
  })
  it('takes the name most of them have, then the town, and none when nobody says', () => {
    const mixed = [...group(4000, 0, 2, { area: 'Satu' }), ...group(4200, 0, 3, { area: 'Dua' })]
    expect(clustersOf(spots(mixed), at(20))[0].area).toBe('Dua')
    expect(clustersOf(spots(group(4000, 0, 3, { area: '', city: 'Bandar Rekaan' })), at(20))[0].area).toBe('Bandar Rekaan')
    expect(clustersOf(spots(group(4000, 0, 3, { area: '' })), at(20))[0].area).toBe('')
  })
  it('finds them just as well far from the equator', () => {
    // Three in a row from west to east, 550 metres between the first and the others. A degree of longitude is short up there.
    const far = [0, 550, -550].map((east) => place({ lat: 55, lng: 12 + east / (111_195 * Math.cos((55 * Math.PI) / 180)), geo_confidence: 'high', area: 'Utara' }))
    const there = spotsFrom(far, { lat: 55.02, lng: 12 }, false, () => undefined, guess)
    expect(clustersOf(there, at(20)).map((c) => c.places.length)).toEqual([3])
  })
  it('takes several shops at one spot', () => {
    const [c] = clustersOf(spots([place({}, 4000), place({}, 4000), place({}, 4000)]), at(20))
    expect(c.places).toHaveLength(3)
    expect(c.walk).toBeGreaterThanOrEqual(1)
  })
  it('is quick for a long list in one town', () => {
    const many = spots(Array.from({ length: 600 }, (_, i) => place({}, 3000 + (i % 30) * 60, Math.floor(i / 30) * 60)))
    const began = performance.now()
    clustersOf(many, at(20))
    expect(performance.now() - began).toBeLessThan(400)
  })
})

describe('sayMix', () => {
  it('says how many of each, one or several', () => {
    expect(sayMix([place(), place({ category: 'cafe' }), place({ category: 'cafe' }), place({ category: 'activity' }), place({ category: 'travel' })])).toBe('1 to eat at, 2 cafes, 1 thing to do, 1 date idea')
    expect(sayMix([])).toBe('')
  })
})

describe('habitsOf', () => {
  it('puts the most saved first, with how many were visited', () => {
    const got = habitsOf([
      place({ cuisine: 'Japanese' }), place({ cuisine: 'Japanese', visited: true }), place({ name: 'Ramen Rekaan' }),
      place({ category: 'cafe' }), place({ category: 'cafe', visited: true }), place({ category: 'activity' }), place({ category: 'travel' }), place({ category: 'date' }), place({ category: 'date' }),
    ])
    expect(got[0]).toMatchObject({ saved: 3 })
    expect(got.find((h) => h.label === 'Japanese')).toEqual({ label: 'Japanese', sort: 'food', food: 'japanese', saved: 3, been: 1 })
    expect(got.find((h) => h.sort === 'cafe')).toMatchObject({ saved: 2, been: 1, food: '' })
    expect(got.find((h) => h.sort === 'date')).toMatchObject({ saved: 3, been: 0 })
    expect(got.map((h) => h.saved)).toEqual([...got.map((h) => h.saved)].sort((a, b) => b - a))
    expect(got.reduce((t, h) => t + h.saved, 0)).toBe(9)
  })
  it('keeps food that does not say what it is apart', () => {
    expect(habitsOf([place({ name: 'Xyz' })])[0]).toMatchObject({ sort: 'food', food: '', saved: 1 })
    expect(habitsOf([])).toEqual([])
  })
})

describe('sayHabit', () => {
  it('reads well in the middle of a sentence', () => {
    const say = (row: Record<string, Cell>) => sayHabit(habitsOf([place(row)])[0])
    expect(say({ cuisine: 'Japanese' })).toBe('Japanese food')
    expect(say({ category: 'cafe' })).toBe('cafes')
    expect(say({ category: 'activity' })).toBe('activities')
    expect(say({ name: 'Pizza Rekaan' })).toMatch(/^[a-z]/)
  })
})

describe('your stars and Google’s', () => {
  const rated = (mine: Cell, google: Cell, row: Record<string, Cell> = {}) => place({ visited: true, rating: mine, google_rating: google, ...row }, 3000)
  it('puts the largest difference first, and leaves out what cannot be compared', () => {
    const got = starGaps([
      rated(4, 4.2), rated(2, 4.5), rated('', 4.5), rated(5, ''), rated(5, 4.1, { visited: false }),
      rated(1, 4.9, { geo_confidence: 'low', google_name: 'Tokong Rekaan' }),
    ])
    expect(got.map((g) => [g.mine, g.google])).toEqual([[2, 4.5], [4, 4.2]])
    expect(starGaps([])).toEqual([])
  })
  it('says which way they differ, once there are three', () => {
    const say = (...pairs: [number, number][]) => sayGaps(starGaps(pairs.map(([m, g]) => rated(m, g))))
    expect(say([5, 4], [5, 4.2], [4, 4])).toBe('You are kinder than Google')
    expect(say([2, 4], [3, 4.2], [4, 4])).toBe('You are harder to please than Google')
    expect(say([4, 4], [4, 4.1], [5, 4.8])).toBe('You and Google mostly agree')
    expect(say([1, 5], [1, 5])).toBe('')
    expect(sayGaps([])).toBe('')
  })
})

describe('visitMonths', () => {
  const now = new Date(2027, 1, 10)
  const went = (visited_at: Cell, earlier_visits: Cell = '', visited: Cell = true) => place({ visited, visited_at, earlier_visits })
  it('counts every visit, over the turn of the year', () => {
    const got = visitMonths([went('2027-02-01', '2026-12-31, 2026-12-01'), went('2026-12-05'), went('2026-03-01')], now)
    expect(got).toHaveLength(12)
    expect([got[0].key, got[11].key]).toEqual(['2026-03', '2027-02'])
    expect(got.map((m) => m.label).join(' ')).toBe('Mar Apr May Jun Jul Aug Sep Oct Nov Dec Jan Feb')
    expect(got.find((m) => m.key === '2026-12')!.n).toBe(3)
    expect(got[11].n).toBe(1)
    expect(got[0].n).toBe(1)
  })
  it('leaves out older visits, plans, days that are no days, and visits without one', () => {
    const got = visitMonths([went('2026-02-28'), went('2027-02-01', '', false), went('someday'), went('2027-02-30'), went('')], now)
    expect(got.every((m) => m.n === 0)).toBe(true)
    expect(visitMonths([], new Date(2027, 2, 31)).map((m) => m.key).slice(-3)).toEqual(['2027-01', '2027-02', '2027-03'])
  })
})
