import { describe, expect, it } from 'vitest'
import { priceOf } from '../src/components/PlaceCard'
import { ALL_FROM, firstZooms, sameTags, tagOf } from '../src/map/tags'

describe('tags on the map', () => {
  it('say the minutes over the distance once the drive is known', () => {
    expect(tagOf(priceOf({ metres: 9_000, rough: false, drive: { seconds: 1200, clear: 900, metres: 11_000 } }))).toEqual({ says: '20 min', far: '11 km' })
    expect(tagOf(priceOf({ metres: 9_000, rough: false, drive: { seconds: 4320, clear: 3000, metres: 60_000 } })).says).toBe('1h12')
  })
  it('never give a guess as minutes', () => {
    expect(tagOf(priceOf({ metres: 9_000, rough: false }))).toEqual({ says: '9.0 km', far: '' })
  })
  it('count as the same only when every word and the order are the same', () => {
    const a = new Map([['x', { says: '1 min', far: '1 km' }], ['y', { says: '2 min', far: '2 km' }]])
    expect(sameTags(a, new Map([...a].map(([k, t]) => [k, { ...t }])))).toBe(true)
    expect(sameTags(a, new Map([...a].reverse()))).toBe(false)
    expect(sameTags(a, new Map([...a].slice(1)))).toBe(false)
    expect(sameTags(a, new Map([...a, ['y', { says: '3 min', far: '2 km' }]]))).toBe(false)
  })
  it('are tried from far away for the nearest of a cluster, and sooner or later for all', () => {
    const at = (lat: number, lng: number) => ({ lat, lng, under: false })
    const [near, beside, far, same] = firstZooms([at(3.07, 101.6), at(3.071, 101.601), at(3.3, 101.6), at(3.07, 101.6)])
    expect(near).toBeLessThan(6)
    expect(far).toBeLessThan(10)
    expect(beside).toBeGreaterThan(far)
    expect(beside).toBeLessThanOrEqual(ALL_FROM)
    expect(same).toBe(ALL_FROM)
  })
  it('are worked out fast enough for a very long list', () => {
    const many = Array.from({ length: 1000 }, (_, i) => ({ lat: 3 + Math.sin(i * 7) * 0.3, lng: 101.6 + Math.cos(i * 5) * 0.3, under: false }))
    const t = performance.now()
    firstZooms(many)
    expect(performance.now() - t).toBeLessThan(150)
  })
})
