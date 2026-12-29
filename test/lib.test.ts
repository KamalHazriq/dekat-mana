import { describe, expect, it } from 'vitest'
import { bandOf, bearing, compassWord, distance, formatDistance, facing } from '../src/lib/geo'
import { areasOf, areaFromAddress, astray, describe as sayWhat, matches, nearestFirst, parseSheet, tidyName, type Cell } from '../src/lib/places'
import { findTikTokLink, guessPlace } from '../src/lib/caption'
import { findMapsLink, mapsUrl, nameFromMapsUrl, pointFromText } from '../src/lib/maps'

const KLCC = { lat: 3.1579, lng: 101.7116 }
const TIMES_SQUARE = { lat: 3.1424, lng: 101.7107 }

describe('facing', () => {
  it('says where a place is for someone holding the phone, also across north', () => {
    expect([0, 15, -20, 355, 90, 400, -90, 270, 180, -170].map(facing)).toEqual([
      'straight ahead', 'straight ahead', 'straight ahead', 'straight ahead', 'to your right', 'to your right', 'to your left', 'to your left', 'behind you', 'behind you',
    ])
  })
})

describe('distance and direction', () => {
  it('measures KLCC to Berjaya Times Square as about 1.7 km, southward', () => {
    expect(distance(KLCC, TIMES_SQUARE)).toBeGreaterThan(1650)
    expect(distance(KLCC, TIMES_SQUARE)).toBeLessThan(1800)
    expect(compassWord(bearing(KLCC, TIMES_SQUARE))).toBe('south')
  })
  it('points the four ways correctly', () => {
    const o = { lat: 3, lng: 101 }
    expect(compassWord(bearing(o, { lat: 3.1, lng: 101 }))).toBe('north')
    expect(compassWord(bearing(o, { lat: 3, lng: 101.1 }))).toBe('east')
    expect(compassWord(bearing(o, { lat: 3, lng: 100.9 }))).toBe('west')
    expect(compassWord(359)).toBe('north')
  })
  it('never prints 1000 m or 10.0 km at the edges', () => {
    expect([12, 354, 994, 996, 9_949, 9_951, 23_600].map((m) => formatDistance(m))).toEqual([
      'Here', '350 m', '990 m', '1.0 km', '9.9 km', '10 km', '24 km',
    ])
  })
  it('does not claim precision from an area picked by hand', () => {
    expect([0, 480, 520, 2400].map((m) => formatDistance(m, true))).toEqual(['Nearby', 'Nearby', '520 m', '2.4 km'])
  })
  it('puts exact boundaries in the further band', () => {
    expect([899, 900, 5000, 15000].map(bandOf)).toEqual([0, 1, 2, 3])
  })
})

const HEAD = ['id', 'name', 'category', 'area', 'city', 'cuisine', 'price_band', 'lat', 'lng', 'address', 'geo_confidence', 'google_name', 'place_id', 'visited', 'source_link', 'notes', 'source_tabs']
const row = (o: Record<string, Cell>) => HEAD.map((h) => o[h] ?? '')
const sheet = (...rows: Record<string, Cell>[]) => parseSheet([HEAD, ...rows.map(row)])

describe('reading the sheet', () => {
  it('accepts text or real numbers and booleans', () => {
    const [a, b] = sheet(
      { id: 'fo-1', name: 'A', category: 'food', lat: '3.1', lng: '101.7', visited: 'TRUE', geo_confidence: 'high' },
      { id: 'fo-2', name: 'B', category: 'food', lat: 3.2, lng: 101.8, visited: true },
    )
    expect([a.lat, a.visited, b.lng, b.visited]).toEqual([3.1, true, 101.8, true])
  })
  it('treats blank coordinates as no location, not as 0,0', () => {
    const [p] = sheet({ id: 'da-1', name: 'Bowling', category: 'date', geo_confidence: 'skipped' })
    expect([p.lat, p.lng, p.confidence]).toEqual([null, null, 'none'])
  })
  it('finds columns by heading in any order and skips blank rows', () => {
    const got = parseSheet([['lng', 'Name', 'ID', 'lat'], [101.7, 'A', 'x1', 3.1], ['', '', '', ''], []])
    expect(got).toHaveLength(1)
    expect(got[0].lat).toBe(3.1)
  })
  it('says what is wrong when the headings are missing', () => {
    expect(() => parseSheet([['foo', 'bar']])).toThrow(/"id" and "name"/)
  })
  it('only keeps https links', () => {
    const [a, b] = sheet(
      { id: '1', name: 'A', source_link: 'javascript:alert(1)' },
      { id: '2', name: 'B', source_link: 'https://vt.tiktok.com/abc/' },
    )
    expect([a.link, b.link]).toEqual(['', 'https://vt.tiktok.com/abc/'])
  })
  it('shows a shop saved twice once, and remembers both rows', () => {
    const got = sheet(
      { id: 'ca-1', name: 'Senja Cafe', lat: 3, lng: 101, place_id: 'P', geo_confidence: 'high' },
      { id: 'ca-2', name: 'Senja Kafe', lat: 3, lng: 101, place_id: 'P', geo_confidence: 'high', visited: 'TRUE', notes: 'brunch' },
    )
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ ids: ['ca-1', 'ca-2'], visited: true, notes: 'brunch' })
  })
  it('does not merge doubtful matches that landed on one pin', () => {
    const got = sheet(
      { id: '1', name: 'Kayak', lat: 3, lng: 101, place_id: 'P', geo_confidence: 'low' },
      { id: '2', name: 'Lake club', lat: 3, lng: 101, place_id: 'P', geo_confidence: 'high' },
    )
    expect(got).toHaveLength(2)
  })
})

describe('a place the map got wrong', () => {
  const HEAD: Cell[] = ['id', 'name', 'category', 'lat', 'lng', 'geo_confidence', 'google_name', 'primary_type', 'address', 'google_rating']
  const read = (category: string, confidence: string, type: string) =>
    parseSheet([HEAD, ['fo-1', 'Burger Hill', category, 3.1, 101.6, confidence, 'Old Hill Shrine', type, '1, Jalan Bukit, 43000 Kajang, Selangor', 4.2]])[0]
  it('is doubted when somewhere to eat was matched to something that is not', () => {
    expect(astray(read('food', 'medium', 'Hindu Temple'))).toBe(true)
    expect(sayWhat(read('food', 'medium', 'Hindu Temple'))).toBe('Burgers and chicken')
    expect(astray(read('activity', 'medium', 'Hindu Temple'))).toBe(false)
    expect(astray(read('food', 'medium', 'Restaurant'))).toBe(false)
    expect(astray(read('food', 'medium', ''))).toBe(false)
  })
  it('keeps a sure match, but does not call a cafe a shop for clothes', () => {
    const p = read('cafe', 'high', 'Clothing Store')
    expect(astray(p)).toBe(false)
    expect(sayWhat(p)).not.toContain('Clothing')
  })
})

describe('tidying names', () => {
  it.each([
    ['KAYAK AND PADDLE BOAT TASIK BIRU – RM15', 'Kayak And Paddle Boat Tasik Biru', 'RM15'],
    ['BEAST CLIMB SUNGAI BIRU- RM80 WEEKDAY RM90 WEEKEND', 'Beast Climb Sungai Biru', 'RM80 weekday RM90 weekend'],
    ['MUZIUM SENI – FREE', 'Muzium Seni', 'Free'],
    ['CITY MUSEUM KL – RM10', 'City Museum KL', 'RM10'],
    ['SUPER PARK AVENUE K – 59 PLAY ALL GAMES 2 HOURS', 'Super Park Avenue K', '59 play all games 2 hours'],
    ['BATIK PAINTING PASAR BIRU – FROM15', 'Batik Painting Pasar Biru', 'From 15'],
    ['UPSIDE DOWN HOUSE- ADULT RM19', 'Upside Down House', 'Adult RM19'],
    ['HAUNTED LINC KL – rm65 PER PAX', 'Haunted Linc KL', 'RM65 per pax'],
    ['BLASTER CARS , WANG PLAZA – RM90', 'Blaster Cars, Wang Plaza', 'RM90'],
    ['Kopi 3 - Seksyen 13', 'Kopi 3 - Seksyen 13', ''],
    ['Mee & Co Kiara', 'Mee & Co Kiara', ''],
    ['KLXG', 'KLXG', ''],
    ['Roti-Laju', 'Roti-Laju', ''],
    ['Kedai Zz /', 'Kedai Zz', ''],
    ['Kopi Zz, Kiara,', 'Kopi Zz, Kiara', ''],
  ])('%s', (raw, name, price) => {
    expect(tidyName(raw)).toEqual({ name, price })
  })
})

describe('sorting, searching and areas', () => {
  const list = sheet(
    { id: '1', name: 'Far', lat: 3.3, lng: 101.7, area: 'Rawang' },
    { id: '2', name: 'Café Near', lat: 3.158, lng: 101.712, area: 'KLCC' },
    { id: '3', name: 'Nowhere' },
    { id: '4', name: 'Doubtful', lat: 9, lng: 101.712, area: 'KLCC', geo_confidence: 'low' },
  )
  it('puts the nearest first and leaves out places with no location', () => {
    expect(nearestFirst(list, KLCC).map((n) => n.place.name)).toEqual(['Café Near', 'Far', 'Doubtful'])
  })
  it('ignores accents and word order', () => {
    expect(matches(list[1], 'klcc cafe')).toBe(true)
    expect(matches(list[1], 'rawang')).toBe(false)
  })
  it('does not let a doubtful pin drag an area away', () => {
    expect(areasOf(list).find((a) => a.name === 'KLCC')).toMatchObject({ count: 1, lat: 3.158 })
  })
  it('keeps two areas with the same name in different towns apart', () => {
    const two = sheet(
      { id: '1', name: 'A', lat: 3.07, lng: 101.5, area: 'Seksyen 3', city: 'Shah Alam' },
      { id: '2', name: 'B', lat: 2.93, lng: 101.7, area: 'Seksyen 3', city: 'Kajang' },
    )
    expect(areasOf(two).map((a) => a.name)).toEqual(['Seksyen 3, Kajang', 'Seksyen 3, Shah Alam'])
  })
  it('reads a town out of a Malaysian address', () => {
    expect(areaFromAddress('8, Jalan Contoh 1/2, Taman Contoh, 46000 Petaling Jaya, Selangor')).toBe('Petaling Jaya')
    expect(areaFromAddress('somewhere')).toBe('')
  })
})

describe('captions', () => {
  it.each([
    ['cool place to hang out 📍Kucing Cafe, Gombak  ⏰ 6pm - 2am #klfoodie', 'Kucing Cafe', 'Gombak'],
    ['Paling sedap! Lokasi: @Roti-Laju , Jalan Tasik 1 Cheras, KL Rabu cuti', 'Roti Laju', 'Jalan Tasik 1 Cheras, KL Rabu cuti'],
    ['@smokehousegrill is the spot for brisket 😉 #bbq', 'smokehousegrill', ''],
    ['Best chicken tenders <3 #cafeputrajaya #viral', '', 'Putrajaya'],
    ['pls dont close i love u 😭', '', ''],
    ['Location - Senja Coffee | SS15', 'Senja Coffee', 'SS15'],
  ])('%s', (caption, name, hint) => {
    expect(guessPlace(caption, ['Putrajaya', 'KL'])).toEqual({ name, hint })
  })
  it('finds a link inside shared text', () => {
    expect(findTikTokLink('look! https://vt.tiktok.com/ZSabc12/ so good')).toBe('https://vt.tiktok.com/ZSabc12/')
    expect(findTikTokLink('https://nottiktok.com/x')).toBe('')
    expect(findTikTokLink('https://evil.com/?u=tiktok.com/x')).toBe('')
  })
})

describe('map links', () => {
  it('finds a Maps link in shared text, and nothing that only looks like one', () => {
    expect(findMapsLink('Warung Senja\nhttps://maps.app.goo.gl/aB3?g_st=ic')).toBe('https://maps.app.goo.gl/aB3?g_st=ic')
    expect(findMapsLink('https://www.google.com/maps/place/X/')).toBe('https://www.google.com/maps/place/X/')
    expect(findMapsLink('https://evil.com/google.com/maps')).toBe('')
    expect(findMapsLink('https://www.google.com/search?q=maps')).toBe('')
    for (const good of ['https://maps.google.com?q=3.1,101.7', 'https://maps.google.com/?cid=11', 'https://maps.google.com.my/maps?q=x', 'https://google.co.uk/maps/place/X', 'https://www.google.de/maps?q=x', 'https://goo.gl/maps/aB3']) {
      expect(findMapsLink(`Look: ${good}`)).toBe(good)
    }
    for (const bad of ['https://maps.google.com.example/?q=3.1,101.7', 'https://maps.google.com@example.org/?q=X', 'https://www.google.com.example.org/maps/place/X', 'https://google.example/maps/place/X', 'https://maps.app.goo.gl.example/x', 'http://maps.google.com/?q=X']) {
      expect(findMapsLink(bad)).toBe('')
    }
  })
  it('reads the name from both kinds of full link', () => {
    expect(nameFromMapsUrl('https://www.google.com/maps/place/Warung+Senja,+Jalan+SS4/data=!4m2!3m1!1s0x1:0x2')).toBe('Warung Senja, Jalan SS4')
    expect(nameFromMapsUrl('https://maps.google.com?q=Caf%C3%A9%20Senja,%20Gombak&ftid=0x1:0x2')).toBe('Café Senja, Gombak')
    expect(nameFromMapsUrl('https://maps.google.com?q=3.1,101.7')).toBe('')
    expect(nameFromMapsUrl('https://maps.app.goo.gl/aB3')).toBe('')
  })
  it('prefers the pin over the screen centre', () => {
    expect(
      pointFromText('https://www.google.com/maps/place/X/@3.10,101.60,17z/data=!3m1!4b1!4m6!3d3.1579!4d101.7116'),
    ).toEqual(KLCC)
  })
  it('reads plain coordinates and rejects other text', () => {
    expect(pointFromText(' 3.1579, 101.7116 ')).toEqual(KLCC)
    expect(pointFromText('Jalan 3/4, 50450')).toBeNull()
    expect(pointFromText('100% halal')).toBeNull()
    expect(pointFromText('0.0, 0.0')).toBeNull()
  })
  it('does not send you to a doubtful match by its id', () => {
    const [p] = sheet({ id: '1', name: 'A', lat: 3, lng: 101, place_id: 'P', geo_confidence: 'low' })
    expect(mapsUrl(p as never)).not.toContain('query_place_id')
  })
})
