import { existsSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readDirectory, shopOf } from '../src/data/directory'
import { PHOTOS } from '../src/lib/examplePhotos'
import { exampleKey, exampleOf } from '../src/lib/examples'
import { imagesUrl, tiktokUrl } from '../src/lib/maps'
import type { Place } from '../src/lib/places'

const place = (o: Partial<Place>) => ({ ids: ['fo-1'], name: 'Kedai Angin', category: 'food', cuisine: '', type: '', matchedName: '', confidence: 'high', lat: 3.1, lng: 101.6, ...o }) as Place

describe('an example photo', () => {
  it('shows the dish that is named, then the kind of food, then the kind of place', () => {
    for (const [o, key] of [
      [{ cuisine: 'Nasi lemak' }, 'nasilemak'], [{ name: 'Nasi Kandar Angin' }, 'nasikandar'], [{ name: 'Angin Ramen' }, 'ramen'], [{ cuisine: 'Pizza', name: 'Burger Angin' }, 'pizza'],
      [{ category: 'cafe', cuisine: 'Coffee' }, 'coffee'], [{ category: 'cafe', name: 'Angin Cat Cafe' }, 'cat'],
      [{ category: 'activity', name: 'Air Terjun Angin' }, 'waterfall'], [{ category: 'activity', name: 'Angin', type: 'Museum' }, 'museum'], [{ category: 'activity', name: 'Bukit Angin' }, 'hike'],
    ] as [Partial<Place>, string][]) expect(exampleKey(place(o)), JSON.stringify(o)).toEqual({ key, loose: false })
  })
  it('is there for every place, always the same one, and says that it is an example', () => {
    for (const category of ['food', 'cafe', 'activity', 'date', 'travel'] as const) for (let i = 0; i < 60; i++) {
      const p = place({ category, ids: [`x-${i}`], name: `Zq ${i}` })
      const pic = exampleOf(p)
      expect(pic.example).toBeTruthy()
      expect(pic.credit).toBeTruthy()
      expect(exampleOf(place({ ...p }))).toBe(pic)
    }
  })
  it('does not take a neighbourhood for a park or a hill, or any noodles for wonton', () => {
    const says = (o: Partial<Place>) => exampleOf(place(o)).example
    for (const name of ['Dewan Taman Angin', 'Taman Angin', 'Studio Bukit Angin', 'Angin Board Games']) expect(says({ category: 'activity', name }), name).toBe('a day out')
    expect(exampleKey(place({ category: 'activity', name: 'Karaoke Bukit Angin' })).key).toBe('karaoke')
    expect(exampleKey(place({ category: 'activity', name: 'Taman Tasik Angin' })).key).toBe('park')
    expect(exampleKey(place({ category: 'activity', name: 'Angin Video Games' })).key).toBe('arcade')
    expect(exampleKey(place({ cuisine: 'Thai', name: 'Angin Boat Noodle' })).key).toBe('tomyum')
  })
  it('names no kind of outing when nothing says which it is', () => {
    for (let i = 0; i < 20; i++) expect(exampleOf(place({ category: 'activity', ids: [`a-${i}`], name: `Zq ${i}` })).example).toBe('a day out')
    expect(exampleOf(place({ name: 'Zq' })).example).toBe('a meal out')
  })
  it('has its photo with the app, and no photo is there for nothing', () => {
    for (const k of Object.keys(PHOTOS)) expect(existsSync(`public/examples/${k}.webp`), k).toBe(true)
    expect(readdirSync('public/examples').filter((f) => f.endsWith('.webp')).length).toBe(Object.keys(PHOTOS).length)
  })
})

describe('what the shop bot found', () => {
  const n = (x: number) => Math.round(x).toString(36)
  const line = (name: string, lat: number, lng: number, ...rest: string[]) => [name, n((lat - 2.6) * 1e5), n((lng - 101.2) * 1e5), 'f', ...rest].join('\t')
  const d = readDirectory(['name lat lng kind picture menu', line('Kedai Angin', 3.1, 101.6, 'https://angin.example/a.jpg', 'https://angin.example/menu'), line('Warung Hujan', 3.2, 101.7, '-', 'https://hujan.example/menu.pdf'), line('Kedai Batu', 3.3, 101.7, 'javascript:alert(1)', 'http://batu.example/'), ''].join('\n'))
  it('is given to the same shop at the same spot only', () => {
    expect(shopOf(d, place({}))).toEqual({ picture: 'https://angin.example/a.jpg', menu: 'https://angin.example/menu' })
    expect(shopOf(d, place({ lat: 3.11 }))).toEqual({ picture: '', menu: '' })
    expect(shopOf(d, place({ name: 'Kedai Lain' }))).toEqual({ picture: '', menu: '' })
  })
  it('can be a menu alone, and is never anything but a whole web address', () => {
    expect(shopOf(d, place({ name: 'Warung Hujan', lat: 3.2, lng: 101.7 }))).toEqual({ picture: '', menu: 'https://hujan.example/menu.pdf' })
    expect(shopOf(d, place({ name: 'Kedai Batu', lat: 3.3, lng: 101.7 }))).toEqual({ picture: '', menu: '' })
  })
  it('may be empty, before the bot has run', () => {
    expect(shopOf(readDirectory('name lat lng kind picture menu\n'), place({}))).toEqual({ picture: '', menu: '' })
    expect(shopOf(readDirectory(''), place({}))).toEqual({ picture: '', menu: '' })
  })
})

it('searches with the whole name', () => {
  expect(imagesUrl('Mee & Co Subang menu')).toBe('https://www.google.com/search?q=Mee+%26+Co+Subang+menu&udm=2')
  expect(tiktokUrl('Mee & Co')).toBe('https://www.tiktok.com/search?q=Mee+%26+Co')
})
