import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findIn, pageOf, readDirectory } from '../src/data/directory'
import { formatDrive } from '../src/data/routes'
import { distance, type Point } from '../src/lib/geo'
import { ideasAt, withSearch } from '../src/lib/searches'
import { directionsUrl } from '../src/lib/maps'
import { hasLocation, parseSheet, type Place } from '../src/lib/places'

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
  it('has an answer for everything the search box suggests, at any hour', () => {
    for (const words of new Set(Array.from({ length: 24 }, (_, h) => ideasAt(h)).flat())) expect(findIn(real, words, { lat: 3.0733, lng: 101.6067 }, 6, true).length, words).toBeGreaterThanOrEqual(4)
    expect(withSearch(['Ramen', 'kopi', 'satay'], 'KOPI')).toEqual(['KOPI', 'Ramen', 'satay'])
    expect(withSearch(['a1', 'b2', 'c3'], 'new')).toEqual(['new', 'a1', 'b2'])
  })
  it('finds a place from the start of its words, nearest and closest-named first', () => {
    const got = findIn(real, 'village pa', { lat: 3.0733, lng: 101.6067 })
    expect(got[0].name).toBe('Village Park Restaurant')
    expect(got[0].category).toBe('food')
    expect(got[0].address).toContain('Petaling Jaya')
  })
  it('takes a name with its area, a mall or a town, in either order', () => {
    const sunway = { lat: 3.0733, lng: 101.6067 }
    const first = (q: string, near: Point | null = null) => findIn(real, q, near, 6, true)[0]
    for (const q of ['zanmai sunway', 'sunway zanmai']) {
      expect(first(q, sunway).name).toMatch(/zanmai/i)
      expect(distance(first(q, sunway), sunway)).toBeLessThan(2500)
    }
    const near = (q: string, lat: number, lng: number) => expect(distance(first(q), { lat, lng }), q).toBeLessThan(3500)
    near('kopi ttdi', 3.139, 101.63)
    near('sushi bangsar', 3.13, 101.671)
    near('nasi lemak kampung baru', 3.164, 101.706)
    near('ramen mont kiara', 3.17, 101.652)
    // A guess the app makes alone needs the whole name.
    expect(findIn(real, 'zanmai sunway', sunway)).toEqual([])
    // A name that holds every word still comes first.
    expect(first('village park damansara').name).toMatch(/village park/i)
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
    const u = performance.now()
    findIn(real, 'kopi sunway', { lat: 3.1, lng: 101.6 }, 6, true)
    expect(performance.now() - u).toBeLessThan(300)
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
  it('takes one name however it is spaced', () => {
    const box = readDirectory('KL\nKotakRiang 88\t100\t100\ta\tabc123\t0')
    expect(pageOf(box, place({ name: 'Kotak Riang88', ...here }))).toBe(String(parseInt('abc123', 36)))
  })
  it('goes by the matched name only when the match is sure', () => {
    const saved = { name: 'Rooftop place', matched: 'Mangkuk Bowl', ...here }
    expect(pageOf(d, place({ ...saved, confidence: 'high' }))).toBe(String(parseInt('q1w2e3', 36)))
    expect(pageOf(d, place({ ...saved, confidence: 'medium' }))).toBe('')
    expect(pageOf(d, place({ ...saved, confidence: 'low' }))).toBe('')
  })
  it('keeps long page numbers exact', () => {
    const long = readDirectory(`KL\nPandan\t100\t100\tc\t${(100064837215999n).toString(36)}\t0`)
    expect(pageOf(long, place({ name: 'Pandan', ...here }))).toBe('100064837215999')
  })
})

describe('getting there', () => {
  it('writes driving times the way people say them', () => {
    expect(formatDrive({ seconds: 20 })).toBe('1 min')
    expect(formatDrive({ seconds: 754 })).toBe('13 min')
    expect(formatDrive({ seconds: 3600 })).toBe('1 h')
    expect(formatDrive({ seconds: 5400 })).toBe('1 h 30 min')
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
