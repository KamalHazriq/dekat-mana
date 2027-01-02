import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Look } from '../src/data/finds'
import { SQUARES } from '../src/data/squares'

/** The directory outside the Klang Valley comes in squares of one degree, fetched where somebody is. Each test starts with an empty book. */
let asked: string[] = []
let down = new Set<string>()
beforeEach(() => {
  asked = []
  down = new Set()
  vi.resetModules()
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    if (down.has(url)) throw new TypeError('no signal')
    return new Response(readFileSync(`public/${url.slice(2)}`, 'utf8'))
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
const directory = () => import('../src/data/directory')
const KL = { lat: 3.14, lng: 101.69 }
const PENANG = { lat: 5.42, lng: 100.33 }
const KUCHING = { lat: 1.55, lng: 110.35 }

describe('the directory outside the Klang Valley', () => {
  it('has a file for every square it says it has, and no other', () => {
    expect(readdirSync('public/places/my').map((f) => f.replace('.txt', '')).sort()).toEqual([...SQUARES].sort())
  })
  it('asks only for the squares around a point, each once', async () => {
    const { loadDirectory, squaresBy } = await directory()
expect([...squaresBy(KL)].sort()).toEqual(['2-101', '3-101'])
    expect([...squaresBy({ lat: 3.14, lng: 101.9 })].sort()).toEqual(['2-101', '2-102', '3-101', '3-102'])
    await loadDirectory()
    expect(asked).toEqual(['./places/klang-valley.txt'])
    await Promise.all([loadDirectory(PENANG), loadDirectory(PENANG, null)])
    expect(asked.filter((a) => a.includes('5-100'))).toHaveLength(1)
    expect(asked.some((a) => a.includes('110'))).toBe(false)
  })
  it('asks for nothing out at sea or in another country', async () => {
    const { squaresBy } = await directory()
    expect(squaresBy({ lat: 13.75, lng: 100.5 })).toEqual([])
    expect(squaresBy({ lat: -33.9, lng: 151.2 })).toEqual([])
  })
  it('puts every line where it is, with its own town, after the book has grown', async () => {
    const { loadDirectory, findIn, linesAround, lineAt } = await directory()
    const d = await loadDirectory(null, PENANG, KUCHING)
    for (const [p, town] of [[PENANG, /george ?town|penang|pinang/i], [KUCHING, /kuching/i], [KL, /kuala lumpur/i]] as const) {
      const all = (await linesAround(d, p, 3_000)).map(({ i }) => lineAt(d, i))
      expect(all.length).toBeGreaterThan(200)
      expect(all.filter((c) => town.test(c.city)).length / all.length).toBeGreaterThan(0.6)
    }
    expect(findIn(d, 'nasi kandar', PENANG)[0].lat).toBeCloseTo(5.4, 0)
    expect(findIn(d, 'village park', KL)[0].name).toBe('Village Park Restaurant')
  })
  it('still answers with what it has when a square does not come, and asks again later', async () => {
    const { searchDirectory } = await directory()
    down.add('./places/my/5-100.txt')
    expect((await searchDirectory('village park', PENANG)).length).toBeGreaterThan(0)
    down.clear()
    // It is left alone for a moment first.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000)
    const got = await searchDirectory('nasi kandar', PENANG)
    expect(got.every((c) => c.lat > 5)).toBe(true)
  })
  it('knows a squashed name from a square that came after the first was asked for', async () => {
    const { loadDirectory, fromTag, indexGently } = await directory()
    const d = await loadDirectory()
    await indexGently(d)
    const before = d.names.length
    await loadDirectory(KUCHING)
    await Promise.all([indexGently(d), indexGently(d)])
    const i = d.names.findIndex((n, k) => k > before && /^\p{L}{4,} \p{L}{4,} \p{L}{4,}$/u.test(n))
    const rows = fromTag(d, d.names[i].replace(/ /g, '').toLowerCase())
    expect(rows).toContain(i)
    expect(new Set(rows).size).toBe(rows.length)
  })
  it('says what the town is called', async () => {
    const { townNear } = await directory()
    expect(await townNear(KUCHING)).toBe('Kuching')
    expect(await townNear({ lat: 4, lng: 105.5 })).toBe('')
  })
})

describe('Discover where somebody is', () => {
  const look = (area: string, lat: number, lng: number): Look => ({ topic: 'food', area, at: 0, places: [], middle: { lat, lng } })
  it('takes the list that is for around here, or none', async () => {
    const { starterFor } = await import('../src/data/nearby')
    const looks = [look('A', 3.1, 101.6), look('B', 5.4, 100.3)]
    expect(starterFor(looks, 'food', KL)?.area).toBe('A')
    expect(starterFor(looks, 'food', PENANG)?.area).toBe('B')
    expect(starterFor(looks, 'food', KUCHING)).toBeUndefined()
    expect(starterFor(looks, 'food', null)?.area).toBe('A')
    expect(starterFor(looks, 'cafe', KL)).toBeUndefined()
  })
  it('has real places nearby, the nearest first, of the kind that was asked for', async () => {
    const { placesNearby } = await import('../src/data/nearby')
    for (const t of ['food', 'cafe', 'activity', 'date'] as const) {
      const got = await placesNearby(t, KUCHING)
      expect(got.length, t).toBeGreaterThan(8)
      expect(got.every((f) => f.category === t && f.lat! < 2 && f.why === '')).toBe(true)
    }
  })
})
