import { describe, expect, it } from 'vitest'
import { foodOf, foodsIn } from '../src/lib/foods'
import { readdirSync, readFileSync } from 'node:fs'
import { hourFiles, hoursIn, readBook } from '../src/data/hours'
import { HOUR_SQUARES } from '../src/data/hourSquares'
import { hoursSaid } from '../src/lib/caption'
import { doorAt, keptHours, readHours, sayWeek, signOf, tidyHours, typedHours } from '../src/lib/hours'
import { parseSheet, type Category } from '../src/lib/places'

const at = (day: number, h: number, m = 0) => new Date(2026, 10, 1 + day, h, m) // 1 November 2026 is a Sunday
const food = (name: string, type = '', cuisine = '', category: Category = 'food') => foodOf({ name, type, cuisine, category, matchedName: '' })

describe('kinds of food', () => {
  it('goes by what was written, then the type, then the name', () => {
    expect(food('Kedai Ali', 'Pizza Restaurant', 'Korean')).toBe('korean')
    expect(food('Kedai Ali', 'Japanese Restaurant')).toBe('japanese')
    expect(food('Contoh Beriani', 'Restaurant')).toBe('indian')
    expect(food('Nasi Kandar Contoh')).toBe('indian')
    expect(food('Nasi Lemak Contoh')).toBe('malay')
    expect(food('Roti Canai Contoh')).toBe('indian')
    expect(food('Warung Contoh', 'Restaurant')).toBe('malay')
    expect(food('Contoh Bazaar', 'Food Court')).toBe('street')
  })
  it('sorts cafes by what makes them different, and calls the rest coffee', () => {
    expect(food('Contoh Cat Café', 'Cafe', 'Coffee', 'cafe')).toBe('cats')
    expect(food('Contoh Gaming Café', 'Coffee Shop', 'Coffee', 'cafe')).toBe('games')
    expect(food('Contoh Bakery Café', 'Cafe', 'Coffee', 'cafe')).toBe('bakery')
    expect(food('Contoh Place', 'Cafe')).toBe('coffee')
    expect(food('Contoh', '', '', 'cafe')).toBe('coffee')
    // Chosen by hand, so it stands even when the name says something else.
    expect(food('Contoh Bakery', 'Cafe', 'Coffee and tea', 'cafe')).toBe('coffee')
  })
  it('says nothing when nothing says it, and nothing about places that are not for eating', () => {
    expect(food('Nine Spoons', 'Restaurant')).toBe('')
    expect(food('Pizza making class', '', '', 'activity')).toBe('')
    expect(food('Catering House', 'Restaurant')).toBe('')
    expect(food('Copper Kettle Yard', 'Restaurant')).toBe('')
  })
  it('counts the most common first', () => {
    const list = parseSheet([['id', 'name', 'category'], ['a', 'Sushi One', 'food'], ['b', 'Ramen Two', 'food'], ['c', 'Pizza Three', 'food'], ['d', 'Plates', 'food']])
    expect(foodsIn(list).map((f) => [f.value, f.count])).toEqual([['japanese', 2], ['pizza', 1]])
  })
})

describe('opening hours', () => {
  it('knows whether a door is open', () => {
    const week = readHours('Mo-Fr 10:00-22:00; Sa,Su 09:00-01:00; We off')!
    expect(doorAt(week, at(1, 12))).toEqual({ open: true, left: 600 })
    expect(doorAt(week, at(3, 12))).toEqual({ open: false, left: 22 * 60 })
    // Past midnight still belongs to the evening before, Saturday into Sunday and Sunday into Monday.
    expect(doorAt(week, at(0, 0, 30)).open).toBe(true)
    expect(doorAt(week, at(1, 0, 30))).toEqual({ open: true, left: 30 })
    expect(doorAt(week, at(1, 1))).toEqual({ open: false, left: 540 })
  })
  it('reads the other ways it is written, and refuses what it cannot be sure of', () => {
    expect(readHours('24/7')).toHaveLength(7)
    expect(doorAt(readHours('24/7')!, at(2, 3))).toEqual({ open: true, left: null })
    expect(readHours('Mo-Th 10:00-22:00, Fr-Su 10:00-23:00')).toHaveLength(7)
    expect(readHours('Mo-Sa 11:30-14:30,18:00-22:30; PH off')).toHaveLength(12)
    expect(readHours('Fr-Mo 18:00-02:00')).toHaveLength(4)
    for (const bad of ['', 'sunrise-sunset', 'Mo-Fr', 'Su[1,-1] 09:30-12:30', '25:00-26:00', 'by appointment']) expect(readHours(bad)).toBeNull()
  })
  it('says what matters when you would get there', () => {
    const h = 'Mo-Su 17:00-22:00'
    expect(signOf(h, 10, at(1, 18))).toEqual({ state: 'open', text: 'Open until 10 pm' })
    expect(signOf(h, 10, at(1, 21, 15))).toEqual({ state: 'soon', text: 'Closes 10 pm' })
    expect(signOf(h, 50, at(1, 21, 15))).toEqual({ state: 'closed', text: 'Closes 10 pm, before you get there' })
    expect(signOf(h, 10, at(1, 12))).toEqual({ state: 'closed', text: 'Closed, opens 5 pm' })
    expect(signOf(h, 30, at(1, 16, 40))).toEqual({ state: 'soon', text: 'Opens 5 pm' })
    expect(signOf(h, 10, at(1, 23))).toEqual({ state: 'closed', text: 'Closed, opens 5 pm tomorrow' })
    expect(signOf('Fr 10:00-22:30', 10, at(1, 12))).toEqual({ state: 'closed', text: 'Closed, opens Friday 10 am' })
    expect(signOf('Mo-Su off', 10, at(1, 12))).toEqual({ state: 'closed', text: 'Closed' })
    expect(signOf('whenever', 10)).toBeNull()
  })
  it('says the week in words', () => {
    expect(sayWeek('10:00-22:00')).toBe('Every day, 10 am to 10 pm')
    expect(sayWeek('Mo-Fr 10:00-22:30; Sa,Su 09:00-00:00')).toBe('Monday to Friday 10 am to 10:30 pm, Saturday and Sunday 9 am to midnight')
    expect(sayWeek('12:00-22:00; Tu off')).toBe('Monday noon to 10 pm, Tuesday closed, Wednesday to Sunday noon to 10 pm')
  })
  it('understands how people write them', () => {
    const cases: [string, string][] = [
      ['10am-10pm', '10:00-22:00'],
      ['10am - 10pm, closed on Monday', '10:00-22:00; Mo off'],
      ['5-11pm', '17:00-23:00'],
      ['10-10pm daily', '10:00-22:00'],
      ['Isnin - Jumaat 8 pagi - 5 petang', 'Mo-Fr 08:00-17:00'],
      ['6 petang hingga 2 pagi (tutup Isnin)', '18:00-02:00; Mo off'],
      ['Mon-Fri 11am-9pm\nSat & Sun 9.30am-10pm', 'Mo-Fr 11:00-21:00; Sa,Su 09:30-22:00'],
      ['Tuesday to Sunday, 12pm to 10pm', 'Tu-Su 12:00-22:00'],
      ['Monday closed, 9am - 6pm', '09:00-18:00; Mo off'],
      ['8:00 - 22:00', '08:00-22:00'],
      ['12pm-12am', '12:00-00:00'],
      ['open 24 hours', '24/7'],
      ['Mo-Fr 10:00-22:00', 'Mo-Fr 10:00-22:00'],
    ]
    for (const [typed, kept] of cases) expect([typed, tidyHours(typed)]).toEqual([typed, kept])
    // The words shown in the form can be read back.
    for (const kept of ['Mo-Sa 07:00-15:00', '12:00-22:00; Tu off', 'Mo-Fr 10:00-22:30; Sa,Su 09:00-00:00', '24/7', 'Mo-Th 11:00-14:30,18:00-23:00; Fr-Su 11:00-01:00']) {
      expect(keptHours(typedHours(kept), kept)).toBe(kept)
    }
    expect(typedHours('Mo-Sa 07:00-15:00')).toBe('Monday to Saturday 7 am to 3 pm, Sunday closed')
    for (const none of ['', 'RM10-20', 'best on 10-12', 'so good', 'closed on Monday']) expect(tidyHours(none)).toBe('')
  })
})

describe('hours from a post, and from the free map', () => {
  it('takes the lines that give times', () => {
    expect(hoursSaid('Best ramen in town!\n📍 SS15\n⏰ 11am - 10pm (closed on Tuesday)\nRM20-30 per person')).toBe('11:00-22:00; Tu off')
    expect(hoursSaid('Sedap gila\nBuka 6 petang hingga 2 pagi\nTutup Isnin')).toBe('18:00-02:00; Mo off')
    expect(hoursSaid('Menu dari RM5-12\nJom!')).toBe('')
  })
  const line = (name: string, lat: number, lng: number, hours: string, mall = '') => [name, Math.round((lat - 2.6) * 1e5).toString(36), Math.round((lng - 101.2) * 1e5).toString(36), hours, mall].join('\t')
  const book = readBook([line('Blue Spoon', 3.1, 101.6, '11:00-22:00'), line('Sunway Pyramid', 3.0733, 101.6067, '10:00-22:00', 'm'), line('Broken', 3.1, 101.6, 'when the sun is up')].join('\n'))
  const spot = (name: string, lat: number, lng: number) => parseSheet([['id', 'name', 'category', 'lat', 'lng', 'geo_confidence'], ['a', name, 'food', lat, lng, 'high']])[0]
  it('is strict about which place it is', () => {
    expect(hoursIn(book, spot('Blue Spoon Restaurant', 3.1005, 101.6))).toBe('11:00-22:00')
    expect(hoursIn(book, spot('Blue Spoon', 3.12, 101.6))).toBe('')
    expect(hoursIn(book, spot('Spoon Noodle House', 3.1, 101.6))).toBe('')
    // A shop is not open when its mall is.
    expect(hoursIn(book, spot('Ramen, Sunway Pyramid', 3.0733, 101.6067))).toBe('')
    expect(hoursIn(book, spot('Sunway Pyramid', 3.0733, 101.6067))).toBe('10:00-22:00')
  })
  it('fetches only the files that a place is in, and both where it stands on an edge', () => {
    expect(hourFiles([])).toEqual([])
    expect(hourFiles([spot('A', 3.1, 101.6), spot('B', 5.41, 100.33), spot('C', 5.42, 100.34)])).toEqual(['5-100', 'hours'])
    expect(hourFiles([spot('A', 4.999, 100.5)])).toEqual(['4-100', '5-100'])
    expect(hourFiles([spot('A', 3.501, 101.6)])).toEqual(['3-101', 'hours'])
    // Out at sea there is no file to ask for.
    expect(hourFiles([spot('A', 4.5, 107.5)])).toEqual([])
  })
  it('has every file it names, and reads south and west of the corner', () => {
    expect(readdirSync('public/places/hours').map((f) => f.replace('.txt', '')).sort()).toEqual([...HOUR_SQUARES].sort())
    expect(hoursIn(readBook(line('Blue Spoon', 1.5, 100.3, '11:00-22:00')), spot('Blue Spoon', 1.5, 100.3))).toBe('11:00-22:00')
    for (const f of HOUR_SQUARES) {
      const [lat, lng] = f.split('-').map(Number)
      const all = [...readBook(readFileSync(`public/places/hours/${f}.txt`, 'utf8')).values()].flat()
      expect(all.every((k) => Math.floor(k.lat + 1e-5) === lat || Math.floor(k.lat - 1e-5) === lat)).toBe(true)
      expect(all.every((k) => Math.floor(k.lng + 1e-5) === lng || Math.floor(k.lng - 1e-5) === lng)).toBe(true)
    }
  })
})
