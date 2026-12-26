import { beforeEach, describe, expect, it } from 'vitest'
import { parseSheet } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

const HEAD = ['id', 'name', 'category', 'area', 'cuisine', 'price_raw', 'rating', 'lat', 'lng', 'visited', 'visited_at', 'source_link', 'notes', 'added_at', 'source_tabs']
const place = (id: string, name: string, category: string, more: Record<string, string | number | boolean> = {}) =>
  HEAD.map((h) => ({ id, name, category, visited: false, lat: 3.1, lng: 101.7, source_tabs: 'Foodies', ...more })[h] ?? '')
const grid = () => [
  [...HEAD],
  place('fo-00000001', 'Senja Grill', 'food'),
  place('ca-00000002', 'Hilir Café', 'cafe', { source_link: 'https://a.example/' }),
  place('fo-00000003', 'Pizza Uno', 'food'),
  place('ac-00000004', 'Bukit Kecil', 'activity'),
]
const foodies = () => [
  ['No', 'Name', 'Area', 'Food', 'Done', 'Link', 'Rating', 'Date'],
  [1, 'Senja Grill', 'Klang', 'Steak', true, 'https://b.example/', '', ''],
  [2, 'hilir cafe', '', '', false, '', '', ''],
  [3, 'Pizza Uno, Subang', '', '', false, '', '', ''],
  [4, 'Nasi Baru', 'Gombak', 'Nasi', false, '', '', 'https://vt.tiktok.com/ZSx/'],
  ['', '', '', '', false, '', '', ''],
  ['', '', '', '', false, '', '', ''],
]
const activities = () => [
  ['ACTIVITIES', '', '', '', '', '', '', ''],
  ['', '', '', '', '', '', '', ''],
  ['Things to do', '', '', '', '', '', '', ''],
  ['No.', 'Activity Name', 'Area / Location', 'Est. Price (RM)', 'Category / Notes', 'Done', 'Booking / Link', 'Date'],
  [1, 'Bukit Kecil', 'Ampang', 'RM 10', 'Hike', false, '', ''],
]

let b: ReturnType<typeof loadBridge>
let food: ReturnType<typeof foodies>
let act: ReturnType<typeof activities>
beforeEach(() => {
  food = foodies()
  act = activities()
  b = loadBridge(grid(), { tabs: { Foodies: food, Activities: act } })
})
const listed = () => parseSheet(b.call('sync').data.rows)
const fresh = () => b.call('sync').data.fresh.map((f: { name: string }) => f.name)

describe('reading your own tabs', () => {
  it('uses your tick, and fills in only what the app does not have', () => {
    const [senja, hilir, , bukit] = listed()
    expect(senja).toMatchObject({ visited: true, area: 'Klang', link: 'https://b.example/' })
    expect(hilir).toMatchObject({ visited: false, link: 'https://a.example/' })
    expect(bukit.area).toBe('Ampang')
    // Nothing is written by reading.
    expect(b.grid[1][HEAD.indexOf('visited')]).toBe(false)
  })
  it('offers names the app does not have, with a link pasted one column over', () => {
    expect(b.call('sync').data.fresh).toEqual([
      { tab: 'Foodies', key: 'nasi baru', name: 'Nasi Baru', area: 'Gombak', what: 'Nasi', price: '', link: 'https://vt.tiktok.com/ZSx/', done: false, category: 'food' },
    ])
  })
  it('keeps the first row paired when a second name is linked to the same place', () => {
    food[5] = [5, 'Pizza Uno, SS2', '', '', false, '', '', '']
    food[6] = [6, 'P Uno', '', '', false, '', '', '']
    expect(fresh()).toEqual(['Nasi Baru', 'Pizza Uno, SS2', 'P Uno'])
    b.call('link', { tab: 'Foodies', keys: ['p uno'], id: 'fo-00000003' })
    b.call('link', { tab: 'Foodies', keys: ['pizza uno ss2'], id: 'fo-00000003' })
    expect(fresh()).toEqual(['Nasi Baru'])
    b.call('update', { ids: ['fo-00000003'], patch: { visited: true } })
    expect([food[3][4], food[5][4], food[6][4]]).toEqual([true, true, true])
  })
  it('takes many changes in one trip, and says which it would not take', () => {
    const { said } = b.call('many', { ops: [
      { action: 'add', row: { id: 'fo-aaaaaaaa', name: 'Nasi Baru', category: 'food' }, from: { tab: 'Foodies', key: 'nasi baru' } },
      { action: 'update', ids: ['fo-00000001'], patch: { id: 'x' } },
      { action: 'sync' },
      { action: 'update', ids: ['fo-00000003'], patch: { price_raw: 'RM30' } },
    ] }).data
    expect(said.map(Boolean)).toEqual([false, true, true, false])
    expect(fresh()).toEqual([])
    expect(listed().find((p) => p.ids[0] === 'fo-00000003')?.price).toBe('RM30')
  })
  it('sees a second branch as new, and does not take it for the first', () => {
    food[5] = [5, 'Senja Grill', 'Shah Alam', '', false, '', '', '']
    expect(fresh()).toEqual(['Nasi Baru', 'Senja Grill'])
    expect(listed()[0].visited).toBe(true)
    // Once added, each branch keeps its own tick.
    const key = b.call('sync').data.fresh[1].key
    b.call('add', { row: { id: 'fo-aaaaaaaa', name: 'Senja Grill', category: 'food' }, from: { tab: 'Foodies', key } })
    expect(fresh()).toEqual(['Nasi Baru'])
    b.call('update', { ids: ['fo-aaaaaaaa'], patch: { visited: false } })
    expect([food[1][4], food[5][4]]).toEqual([true, false])
  })
  it('takes a plain repeat for the same place, and ticks both rows', () => {
    food[5] = [5, 'SENJA grill', '', '', false, '', '', '']
    food[6] = [6, 'Nasi Baru', 'gombak', '', false, '', '', '']
    expect(fresh()).toEqual(['Nasi Baru'])
    expect(b.call('sync').data.tabs).toEqual({ Foodies: ['fo-00000001', 'ca-00000002', 'fo-00000003', 'fo-00000001'], Activities: ['ac-00000004'] })
    b.call('update', { ids: ['fo-00000001'], patch: { visited: false } })
    expect([food[1][4], food[5][4]]).toEqual([false, false])
  })
  it('works with the tabs missing, or with their headings changed', () => {
    b = loadBridge(grid())
    expect(b.call('sync').data).toMatchObject({ fresh: [], tabs: {} })
    food[0] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    b = loadBridge(grid(), { tabs: { Foodies: food } })
    expect(b.call('sync').data).toMatchObject({ fresh: [], tabs: {} })
  })
  it('keeps the plain list working for a phone with the older app', () => {
    expect(parseSheet(b.call('list').data)[0].visited).toBe(true)
  })
})

describe('names the app has learned', () => {
  it('leaves a name out for good', () => {
    b.call('link', { tab: 'Foodies', keys: ['nasi baru'], id: '-' })
    expect(fresh()).toEqual([])
  })
  it('adds a new name once, even from two phones, and writes nothing back to your tab', () => {
    const before = JSON.stringify(food)
    const from = { tab: 'Foodies', key: 'nasi baru' }
    b.call('add', { row: { id: 'fo-aaaaaaaa', name: 'Nasi Baru', category: 'food' }, from })
    const again = b.call('add', { row: { id: 'fo-bbbbbbbb', name: 'Nasi Baru', category: 'food' }, from })
    expect(again.data).toEqual({ id: 'fo-aaaaaaaa', already: true })
    expect(b.grid.filter((r) => r[1] === 'Nasi Baru')).toHaveLength(1)
    expect(JSON.stringify(food)).toBe(before)
    expect(fresh()).toEqual([])
  })
  it('remembers hundreds of long names in any script', () => {
    const keys = Array.from({ length: 400 }, (_, i) => `鲜芋仙仙草甜品专门店 ${i} ${'店'.repeat(20)}`)
    expect(b.call('link', { tab: 'Foodies', keys, id: '-' }).ok).toBe(true)
    b.call('link', { tab: 'Foodies', keys: ['nasi baru'], id: 'fo-00000001' })
    expect(fresh()).toEqual([])
  })
  it('refuses other tabs and made-up ids', () => {
    expect(b.call('link', { tab: 'Secrets', keys: ['x'], id: '-' }).error).toBe('bad_request')
    expect(b.call('link', { tab: 'Foodies', keys: ['x'], id: '../' }).error).toBe('bad_request')
  })
})

describe('writing to your own tabs', () => {
  it('takes the day from your tab: the day you went when ticked, the day you plan to go when not', () => {
    food[1][7] = '2026-12-20'
    food[2][7] = '2027-01-02'
    const [senja, hilir] = listed()
    expect(senja).toMatchObject({ visited: true, visitedAt: '2026-12-20', planAt: '' })
    expect(hilir).toMatchObject({ visited: false, visitedAt: '', planAt: '2027-01-02' })
  })
  it('writes a corrected day over the old one, and leaves a link in that column alone', () => {
    b.call('update', { ids: ['fo-00000001'], patch: { visited: true, visited_at: '2026-12-24' } })
    b.call('update', { ids: ['fo-00000001'], patch: { visited_at: '2026-12-25' } })
    expect(food[1][7]).toBe('2026-12-25')
    food[1][7] = 'https://vt.tiktok.com/ZSx/'
    b.call('update', { ids: ['fo-00000001'], patch: { visited: true, visited_at: '2026-12-26' } })
    expect(food[1][7]).toBe('https://vt.tiktok.com/ZSx/')
    expect(listed()[0].visitedAt).toBe('2026-12-26')
  })
  it('keeps a plan, then turns it into the day you went', () => {
    b.call('update', { ids: ['ca-00000002'], patch: { plan_at: '2027-01-02' } })
    expect(food[2][7]).toBe('2027-01-02')
    expect(listed()[1]).toMatchObject({ visited: false, planAt: '2027-01-02' })
    b.call('update', { ids: ['ca-00000002'], patch: { visited: true, visited_at: '2027-01-03', plan_at: '', rating: 5, review: 'Order the kaya toast' } })
    expect(food[2].slice(4)).toEqual([true, '', '★★★★★', '2027-01-03'])
    expect(listed()[1]).toMatchObject({ visited: true, visitedAt: '2027-01-03', planAt: '', stars: 5, review: 'Order the kaya toast' })
  })
  it('ticks Done and dates it, then unticks', () => {
    b.call('update', { ids: ['ca-00000002'], patch: { visited: true, visited_at: '2026-12-26' } })
    expect(food[2]).toEqual([2, 'hilir cafe', '', '', true, '', '', '2026-12-26'])
    b.call('update', { ids: ['ca-00000002'], patch: { visited: false, visited_at: '' } })
    expect(food[2][4]).toBe(false)
    expect(listed()[1].visited).toBe(false)
  })
  it('writes a rating as stars', () => {
    b.call('update', { ids: ['fo-00000001'], patch: { rating: 4 } })
    expect(food[1][6]).toBe('★★★★☆')
    food[2][6] = '3'
    expect(listed().slice(0, 2).map((p) => p.stars)).toEqual([4, 3])
  })
  it('puts a new place on the first free row, looking like the row above', () => {
    b.call('add', { row: { id: 'fo-cccccccc', name: '=Roti', category: 'food', area: 'Kajang', cuisine: 'Roti', source_link: 'https://c.example/' } })
    expect(food[5]).toEqual([5, '=Roti', 'Kajang', 'Roti', false, 'https://c.example/', '', ''])
    expect(b.formulas).toEqual([])
    expect(b.copied).toEqual(['format', 'validation'])
    expect(food).toHaveLength(7)
    expect(fresh()).toEqual(['Nasi Baru'])
  })
  it('puts an activity in the tab with its headings lower down', () => {
    b.call('add', { row: { id: 'ac-dddddddd', name: 'Kayak', category: 'activity', price_raw: 'RM 50' } })
    expect(act[5].slice(0, 6)).toEqual([2, 'Kayak', '', 'RM 50', '', false])
  })
  it('empties its own row again on undo, and moves nothing', () => {
    b.call('add', { row: { id: 'fo-cccccccc', name: 'Roti', category: 'food' } })
    b.call('remove', { id: 'fo-cccccccc' })
    expect(food[5]).toEqual(['', '', '', '', false, '', '', ''])
    expect(food).toHaveLength(7)
    expect(food[4][1]).toBe('Nasi Baru')
  })
  it('keeps your spelling when a place is renamed in the app, and still knows it', () => {
    b.call('update', { ids: ['fo-00000003'], patch: { name: 'Uno Pizzeria' } })
    expect(food[3][1]).toBe('Pizza Uno, Subang')
    expect(listed()[2].name).toBe('Uno Pizzeria')
    expect(fresh()).toEqual(['Nasi Baru'])
  })
  it('hides a place without touching your row', () => {
    const before = JSON.stringify(food)
    expect(b.call('update', { ids: ['fo-00000001'], patch: { hidden: true } }).ok).toBe(true)
    expect(b.grid[0].at(-1)).toBe('hidden')
    expect(JSON.stringify(food)).toBe(before)
    expect(fresh()).toEqual(['Nasi Baru'])
  })
  it('never touches other tabs', () => {
    const secret = [['Name', 'Done'], ['mine', false]]
    b = loadBridge(grid(), { tabs: { Foodies: food, Finance: secret } })
    b.call('sync')
    b.call('add', { row: { id: 'da-eeeeeeee', name: 'Picnic', category: 'date' } })
    expect(secret).toEqual([['Name', 'Done'], ['mine', false]])
    expect(b.grid.at(-1)?.[1]).toBe('Picnic')
  })
})
