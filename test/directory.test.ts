import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findIn, pageOf, readDirectory } from '../src/data/directory'
import { formatDrive } from '../src/data/routes'
import { directionsUrl } from '../src/lib/maps'
import { hasLocation, parseSheet, type Place } from '../src/lib/places'
import { groupOf, tile } from '../src/lib/tile'

const real = readDirectory(readFileSync('public/places/klang-valley.txt', 'utf8'))
const place = (over: Record<string, unknown>): Place =>
  parseSheet([['id', 'name', 'category', 'lat', 'lng', 'geo_confidence', 'primary_type', 'place_id', 'google_name'],
    ['fo-1', over.name ?? 'X', over.category ?? 'food', over.lat ?? 3.1, over.lng ?? 101.6, over.confidence ?? 'high', over.type ?? '', over.placeId ?? '', over.matched ?? '']] as never)[0]

describe('the directory shipped with the app', () => {
  it('reads every row to a point inside the Klang Valley', () => {
    expect(real.rows.length).toBeGreaterThan(50_000)
    for (const c of ['zoo negara', 'sunway pyramid', 'village park'].flatMap((q) => findIn(real, q, null))) {
      expect(c.lat).toBeGreaterThan(2.6)
      expect(c.lat).toBeLessThan(3.5)
      expect(c.lng).toBeGreaterThan(101.2)
      expect(c.lng).toBeLessThan(102)
    }
  })
  it('finds a place from the start of its words, nearest and closest-named first', () => {
    const got = findIn(real, 'village pa', { lat: 3.0733, lng: 101.6067 })
    expect(got[0].name).toBe('Village Park Restaurant')
    expect(got[0].category).toBe('food')
    expect(got[0].address).toContain('Petaling Jaya')
  })
  it('says nothing for one or two letters, or for words that match nothing', () => {
    expect(findIn(real, 'vi', null)).toEqual([])
    expect(findIn(real, 'zzqx plonk', null)).toEqual([])
  })
  it('is quick enough to search on every letter', () => {
    findIn(real, 'kopi', null)
    const t = performance.now()
    findIn(real, 'kopi', { lat: 3.1, lng: 101.6 })
    expect(performance.now() - t).toBeLessThan(150)
  })
})

describe('matching a saved place to its Facebook page', () => {
  const d = readDirectory(['KL', 'Pandan Cafe\t100\t100\tc\tzik0zj\t0', 'Pandan Cafe\tzzz\tzzz\tc\tabc123\t0', 'Mangkuk Bowl\t100\t101\tf\tq1w2e3\t0'].join('\n'))
  const here = { lat: 2.6 + 1296 / 1e5, lng: 101.2 + 1296 / 1e5 }
  it('takes the one with the same name nearby, with the whole page number', () => {
    expect(pageOf(d, place({ name: 'Pandan Kafe', ...here }))).toBe(String(parseInt('zik0zj', 36)))
  })
  it('does not take a neighbour with another name, or the same name far away', () => {
    expect(pageOf(d, place({ name: 'Other Shop', ...here }))).toBe('')
    expect(pageOf(d, place({ name: 'Pandan Cafe', lat: 3.3, lng: 101.5 }))).toBe('')
  })
  it('does not match on a word every cafe has', () => {
    expect(pageOf(d, place({ name: 'Cafe', ...here }))).toBe('')
  })
  it('does not match on a dish that two shops sell', () => {
    const dish = readDirectory('KL\nNasi Ayam Utara\t100\t100\tf\tabc123\t0')
    expect(pageOf(dish, place({ name: 'Nasi Ayam Selatan', ...here }))).toBe('')
    expect(pageOf(dish, place({ name: 'Nasi Ayam Utara', ...here }))).not.toBe('')
  })
  it('keeps long page numbers exact', () => {
    const long = readDirectory(`KL\nPandan\t100\t100\tc\t${(100064837215999n).toString(36)}\t0`)
    expect(pageOf(long, place({ name: 'Pandan', ...here }))).toBe('100064837215999')
  })
})

describe('tiles', () => {
  it('sorts places into the right colours', () => {
    expect(groupOf(place({ category: 'cafe', name: 'Pandan' }))).toBe('cafe')
    expect(groupOf(place({ category: 'food', type: 'Cake Shop' }))).toBe('sweet')
    expect(groupOf(place({ category: 'food', type: 'Seafood Restaurant' }))).toBe('meal')
    expect(groupOf(place({ category: 'activity', type: 'Museum' }))).toBe('culture')
    expect(groupOf(place({ category: 'activity', type: 'Zoo' }))).toBe('outdoors')
    expect(groupOf(place({ category: 'activity', type: 'Amusement Park' }))).toBe('activity')
  })
  it('gives a place the same tile every time', () => {
    expect(tile('fo-1', 'cafe', 40)).toBe(tile('fo-1', 'cafe', 40))
    expect(new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x) => tile(x, 'cafe', 40))).size).toBeGreaterThan(2)
  })
})

describe('getting there', () => {
  it('writes driving times the way people say them', () => {
    expect(formatDrive({ seconds: 20, metres: 100 })).toBe('1 min')
    expect(formatDrive({ seconds: 754, metres: 9000 })).toBe('13 min')
    expect(formatDrive({ seconds: 3600, metres: 9e4 })).toBe('1 h')
    expect(formatDrive({ seconds: 5400, metres: 9e4 })).toBe('1 h 30 min')
  })
  it('sends directions to the exact business, but only to the pin when the match is doubtful', () => {
    const sure = place({ name: 'Pandan', placeId: 'ChIJx', matched: 'Pandan Cafe' })
    const unsure = place({ name: 'Pandan', placeId: 'ChIJx', matched: 'Other', confidence: 'low' })
    if (!hasLocation(sure) || !hasLocation(unsure)) throw new Error('no location')
    expect(directionsUrl(sure)).toContain('destination_place_id=ChIJx')
    expect(directionsUrl(unsure)).not.toContain('ChIJx')
    expect(directionsUrl(unsure)).toContain('destination=3.1%2C101.6')
  })
})
