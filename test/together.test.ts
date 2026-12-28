import { describe, expect, it } from 'vitest'
import { bestOrder, nextQuarter, walkThrough, type Ride } from '../src/lib/dayout'
import { openAt } from '../src/lib/hours'
import { tripUrl } from '../src/lib/maps'
import { pack, packRound, readArrival, readLines, rowFrom, sentFrom, squeeze, unpack } from '../src/lib/pack'
import { hasLocation, parseSheet } from '../src/lib/places'

const HEAD = ['id', 'name', 'category', 'area', 'lat', 'lng', 'geo_confidence', 'notes', 'rating', 'review', 'visited', 'visited_at', 'plan_at', 'source_link', 'cuisine', 'hours']
const list = parseSheet([HEAD,
  ['fo-00000001', 'Kedai “Ramen” Ñ 拉麺', 'food', 'Klang', 3.0441, 101.4457, 'high', 'secret note', 5, 'private words', true, '2026-12-01', '', 'https://vt.tiktok.com/ZSabc/?tracking=me', 'Ramen', '10:00-22:00'],
  ['da-00000002', 'Bowling', 'date', '', '', '', 'skipped', 'with N', '', '', false, '', '2027-01-02', 'https://private.example/x', '', ''],
])

describe('places in a link', () => {
  it('comes out as it went in, without anything private', async () => {
    const text = await pack({ from: 'Aina', places: list.map(sentFrom) })
    const got = await unpack(text)
    expect(got).toEqual({
      from: 'Aina',
      places: [
        { name: 'Kedai “Ramen” Ñ 拉麺', category: 'food', lat: 3.0441, lng: 101.4457, area: 'Klang', cuisine: 'Ramen', type: '', price: '', hours: '10:00-22:00', link: 'https://vt.tiktok.com/ZSabc/' },
        { name: 'Bowling', category: 'date', lat: null, lng: null, area: '', cuisine: '', type: '', price: '', hours: '', link: '' },
      ],
    })
    expect(text).toMatch(/^z[\w-]+$/)
    expect(JSON.stringify(list.map(sentFrom))).not.toMatch(/secret|private|2026-12|2027|with N|tracking/)
  })
  it('stays short enough to send', async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ ...sentFrom(list[0]), name: `Restoran Contoh Panjang ${i * 7919}`, lat: 3 + i * 0.01317, lng: 101.5 + i * 0.00731, area: `Kawasan ${i % 9}`, link: '' }))
    expect((await pack({ from: 'Aina', places: many })).length).toBeLessThan(2400)
  })
  it('is read with care, because anybody can write one', async () => {
    expect(await unpack('zzzzzz')).toBeNull()
    expect(await unpack('')).toBeNull()
    expect(readLines('[2,"x",["A",0,1,1]]')).toBeNull()
    expect(readLines('[1,"x"]')).toBeNull()
    const got = readLines(JSON.stringify([1, { a: 1 }, ['A', 99, 9e9, 5, 7, null, ['x'], '', '', 'javascript:alert(1)'], [''], 'no', ['B'.repeat(900), 1]]))!
    expect(got.from).toBe('')
    expect(got.places).toHaveLength(2)
    expect(got.places[0]).toMatchObject({ name: 'A', category: 'food', lat: null, lng: null, area: '', link: '' })
    expect(got.places[1].name).toHaveLength(200)
    // A tiny link that would unfold into a very large text.
    expect(await unpack(await squeeze(JSON.stringify([1, '', ['x'.repeat(3_000_000), 0]])))).toBeNull()
  })
  it('carries TikTok links and no others', async () => {
    const link = async (l: string) => (await unpack(await pack({ from: '', places: [{ ...sentFrom(list[0]), link: l }] })))?.places[0].link
    expect(await link('https://www.tiktok.com/@a/video/7123456789012345678')).toBe('https://www.tiktok.com/@a/video/7123456789012345678')
    for (const l of ['https://notatiktok.com/a', 'https://x.y.eviltiktok.com/a', 'https://tiktok.com.evil.example/a', 'javascript:alert(1)//tiktok.com/']) expect(await link(l)).toBe('')
  })
  it('becomes a row of its own on the other list', () => {
    const row = rowFrom(sentFrom(list[0]), 'Aina')
    expect(row).toMatchObject({ name: 'Kedai “Ramen” Ñ 拉麺', category: 'food', lat: 3.0441, geo_confidence: 'high', notes: 'From Aina', visited: false, cuisine: 'Ramen', hours: '10:00-22:00' })
    expect(row.id).not.toBe('fo-00000001')
    expect(row).not.toHaveProperty('rating')
  })
})

describe('choosing together', () => {
  it('carries the cards and which were liked', async () => {
    const parcel = { from: 'Aina', places: Array.from({ length: 12 }, (_, i) => ({ ...sentFrom(list[0]), name: `Place ${i}` })) }
    const got = await readArrival(`#pick=${await packRound({ kind: 'ask', parcel, yes: [0, 3, 11] })}`)
    expect(got).toMatchObject({ type: 'round', round: { kind: 'ask', yes: [0, 3, 11] } })
    expect(await readArrival(`#pick=${await packRound({ kind: 'ask', parcel, yes: [] })}`)).toMatchObject({ round: { yes: [] } })
    expect(await readArrival('#pick=rubbish')).toBeNull()
    expect(await readArrival('#connect=x')).toBeNull()
    expect(await readArrival(`#list=${await pack(parcel)}`)).toMatchObject({ type: 'list', parcel: { from: 'Aina' } })
  })
})

describe('a day out', () => {
  // From home: A is 10 away, B 30, C 12. A and C are close to each other, B is on its own.
  const minutes = [[0, 10, 30, 12], [10, 0, 25, 4], [30, 25, 0, 24], [12, 4, 24, 0]]
  const table: Ride = (from, to) => minutes[from][to]
  const ten = new Date(2026, 11, 26, 10, 0)
  const any = () => null
  it('drives as little as it can', () => {
    expect(bestOrder(table, [60, 60, 60], ten, any)).toEqual([0, 2, 1])
  })
  it('goes elsewhere first when a door is still closed', () => {
    const hours = ['15:30-23:00', '', '']
    const order = bestOrder(table, [60, 240, 60], ten, (i, at) => openAt(hours[i], at))
    expect(order.at(-1)).toBe(0)
    const day = walkThrough(order, table, [60, 240, 60], ten, (i, at) => openAt(hours[i], at))
    expect(day.map((s) => s.ride)).toEqual(order[0] === 1 ? [30, 24, 4] : [12, 24, 25])
    expect(walkThrough([0, 1, 2], table, [60, 60, 60], ten, (i, at) => openAt(hours[i], at))[0].open).toBe(false)
  })
  it('takes each road at the hour it is driven', () => {
    const later: Ride = (from, to, at) => minutes[from][to] * (at.getHours() >= 17 ? 2 : 1)
    expect(walkThrough([0, 1], later, [480, 60, 60], ten, any).map((s) => s.ride)).toEqual([10, 50])
  })
  it('starts at the next quarter of an hour', () => {
    expect(nextQuarter(new Date(2026, 11, 26, 10, 0)).getMinutes()).toBe(15)
    expect(nextQuarter(new Date(2026, 11, 26, 10, 50)).getHours()).toBe(11)
  })
  it('opens in Google Maps with every stop', () => {
    const p = list.filter(hasLocation)[0]
    expect(new URL(tripUrl([{ ...p, lat: 1, lng: 2 }, { ...p, lat: 3, lng: 4 }, p])).searchParams.get('waypoints')).toBe('1,2|3,4')
    expect(new URL(tripUrl([p])).searchParams.has('waypoints')).toBe(false)
  })
})
