import { describe, expect, it } from 'vitest'
import { BackendError, type Backend, type Op } from '../src/data/backend'
import { takeConnectLink } from '../src/data/bridge'
import { ListStore } from '../src/data/store'
import { parseSheet, type Cell } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

/** What the audit of December 2026 found, each with the way it went wrong. */

const HEAD = ['id', 'name', 'category', 'area', 'cuisine', 'price_raw', 'rating', 'lat', 'lng', 'visited', 'visited_at', 'source_link', 'notes', 'added_at', 'source_tabs', 'hours']
const table = (): (string | number | boolean)[][] => [[...HEAD], HEAD.map((h) => ({ id: 'fo-00000001', name: 'Senja Grill', category: 'food', visited: false, source_tabs: 'Foodies' })[h] ?? '')]
const foodies = (): (string | number | boolean)[][] => [
  ['No', 'Name', 'Area', 'Food', 'Done', 'Link', 'Rating', 'Date'],
  [1, 'Senja Grill', 'Klang', 'Steak', true, '', '', ''],
]
const dates = (): (string | number | boolean)[][] => [
  ['No', 'Date Experience', 'Area / Location', 'Est. Price (RM)', 'Vibe / Category', 'Done', 'Rating', 'Date Planned'],
  [1, 'Warung Hijau', 'Klang', '40', 'My own words', false, '', ''],
]
const roti = { id: 'fo-cccccccc', name: 'Warung Hijau', category: 'food', area: 'Kajang', cuisine: 'Roti' }
const listed = (b: ReturnType<typeof loadBridge>) => parseSheet(b.call('sync').data.rows)

describe('nothing typed in the sheet is lost', () => {
  it('leaves a row typed by hand alone when a place of that name is taken off in the app', () => {
    const [food, mine] = [foodies(), dates()]
    const b = loadBridge(table(), { tabs: { Foodies: food, 'Date Ideas': mine } })
    b.call('add', { row: { ...roti } })
    expect(b.call('remove', { id: roti.id }).ok).toBe(true)
    expect(mine[1]).toEqual(dates()[1])
    expect(listed(b).map((p) => p.name)).toEqual(['Senja Grill'])
    // It was taken off, so it is not offered again either.
    expect(b.call('sync').data.fresh).toEqual([])
    // Undo brings it back.
    b.call('add', { row: { ...roti } })
    expect(listed(b).map((p) => p.name)).toEqual(['Senja Grill', 'Warung Hijau'])
  })
  it('leaves words added to the row the app wrote', () => {
    const food = foodies()
    const b = loadBridge(table(), { tabs: { Foodies: food } })
    b.call('add', { row: { ...roti } })
    food[2][3] = 'Roti, and ask for the sambal'
    b.call('remove', { id: roti.id })
    expect(food[2].slice(1, 4)).toEqual(['Warung Hijau', 'Kajang', 'Roti, and ask for the sambal'])
    expect(listed(b).map((p) => p.name)).toEqual(['Senja Grill'])
  })
  it('leaves a tick, stars or words that were put in the row the app wrote', () => {
    for (const [col, typed] of [[4, true], [6, '★★★★'], [7, 'after payday'], [7, '2026-12-20']] as [number, string | boolean][]) {
      const food = foodies()
      const b = loadBridge(table(), { tabs: { Foodies: food } })
      b.call('add', { row: { ...roti } })
      food[2][col] = typed
      expect(b.call('remove', { id: roti.id }).ok).toBe(true)
      expect([food[2][1], food[2][col]]).toEqual(['Warung Hijau', typed])
      expect(listed(b).map((p) => p.name)).toEqual(['Senja Grill'])
    }
  })
  it('leaves a row whose tick was taken out', () => {
    const food = foodies()
    const b = loadBridge(table(), { tabs: { Foodies: food } })
    b.call('add', { row: { ...roti } })
    b.call('update', { ids: [roti.id], patch: { visited: true } })
    food[2][4] = false
    b.call('remove', { id: roti.id })
    expect(food[2].slice(1, 5)).toEqual(['Warung Hijau', 'Kajang', 'Roti', false])
    expect(listed(b).map((p) => p.name)).toEqual(['Senja Grill'])
  })
  it('empties a row that says only what the app wrote, with a visit on it too', () => {
    const food = foodies()
    const b = loadBridge(table(), { tabs: { Foodies: food } })
    b.call('add', { row: { ...roti } })
    b.call('update', { ids: [roti.id], patch: { visited: true, visited_at: '2026-12-20', rating: 4 } })
    expect(food[2].slice(4)).toEqual([true, '', '★★★★☆', '2026-12-20'])
    b.call('remove', { id: roti.id })
    expect(food[2].slice(1)).toEqual(['', '', '', false, '', '', ''])
  })
  it('does not write a new place over words under the list', () => {
    const food = [...foodies(), ['', '', 'Ask Mak about the one in Kuantan', '', '', '', '', '']]
    const b = loadBridge(table(), { tabs: { Foodies: food } })
    b.call('add', { row: { ...roti } })
    expect(food[2].slice(0, 4)).toEqual([2, 'Warung Hijau', 'Kajang', 'Roti'])
    expect(food[3][2]).toBe('Ask Mak about the one in Kuantan')
  })
  it('keeps reading a tab with an odd name in it', () => {
    const b = loadBridge(table(), { tabs: { Foodies: [...foodies(), [2, 'Constructor', '', '', false, '', '', '']] } })
    expect(b.call('sync').data.fresh.map((f: { name: string }) => f.name)).toEqual(['Constructor'])
  })
})

describe('what the app writes', () => {
  it('keeps a price of 10-15 and hours of 24/7 as they are, not as days', () => {
    const b = loadBridge(table())
    b.call('update', { ids: ['fo-00000001'], patch: { price_raw: '10-15', hours: '24/7' } })
    expect(listed(b)[0]).toMatchObject({ price: 'RM10-15', hours: '24/7' })
    b.call('add', { row: { ...roti, name: '7-11', price_raw: '5 - 10' } })
    expect(listed(b)[1]).toMatchObject({ name: '7-11', price: 'RM5 - 10' })
  })
  it('makes room when the table is full, for a row and for a column', () => {
    const b = loadBridge(table(), { size: [2, HEAD.length] })
    expect(b.call('add', { row: { ...roti } })).toMatchObject({ ok: true })
    expect(b.call('update', { ids: [roti.id], patch: { review: 'Good' } })).toMatchObject({ ok: true })
    expect(listed(b)[1]).toMatchObject({ name: 'Warung Hijau', review: 'Good' })
  })
  it('writes the stars of a new place in your tab too', () => {
    const food = foodies()
    const b = loadBridge(table(), { tabs: { Foodies: food } })
    b.call('add', { row: { ...roti, visited: true, visited_at: '2026-12-20', rating: 4 } })
    expect(food[2]).toEqual([2, 'Warung Hijau', 'Kajang', 'Roti', true, '', '★★★★☆', '2026-12-20'])
  })
  it('adds nothing when it refuses the tab a name is said to come from', () => {
    const b = loadBridge(table())
    expect(b.call('add', { row: { ...roti }, from: { tab: 'Secrets', key: 'x' } }).error).toBe('bad_request')
    expect(b.grid).toHaveLength(2)
  })
})

describe('a person the list is shared with', () => {
  const shared = () => {
    const b = loadBridge(table(), { tabs: { Foodies: [...foodies(), [2, 'Nasi Baru', '', '', false, '', '', '']] } })
    const { key } = b.call('invite', { name: 'Aina', me: 'Owner Name' }).data
    const ask = (action: string, args: object) => b.call(action, args, key)
    return { b, ask, fresh: () => b.call('sync').data.fresh.map((f: { name: string }) => f.name) }
  }
  it('cannot decide about new names in the owner’s tabs', () => {
    const { b, ask, fresh } = shared()
    const from = { tab: 'Foodies', key: 'nasi baru' }
    expect(ask('link', { tab: 'Foodies', keys: ['nasi baru'], id: '-' }).error).toBe('not_allowed')
    expect(ask('add', { row: { ...roti }, from }).error).toBe('not_allowed')
    expect(ask('many', { ops: [{ action: 'link', tab: 'Foodies', keys: ['nasi baru'], id: '-' }] }).error).toBe('not_allowed')
    expect(b.grid).toHaveLength(2)
    expect(fresh()).toEqual(['Nasi Baru'])
    // The owner still can.
    expect(b.call('link', { tab: 'Foodies', keys: ['nasi baru'], id: '-' }).ok).toBe(true)
    expect(fresh()).toEqual([])
  })
  it('can still add, change and take off places', () => {
    const { b, ask } = shared()
    expect(ask('add', { row: { ...roti } }).ok).toBe(true)
    expect(ask('update', { ids: [roti.id], patch: { cuisine: 'Thai', visited: true, rating: 4 } }).ok).toBe(true)
    expect(listed(b)[1]).toMatchObject({ cuisine: 'Thai', visited: false, others: [{ name: 'Aina', stars: 4 }] })
    expect(ask('remove', { id: roti.id }).ok).toBe(true)
    expect(listed(b).map((p) => p.name)).toEqual(['Senja Grill'])
  })
})

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}
const add = (id: string, name: string): Op => ({ type: 'add', row: { id, name, category: 'food' } })

describe('changes on their way to the sheet', () => {
  it('takes a place out of the sheet again when only the answer to adding it was lost', async () => {
    let values: Cell[][] = [['id', 'name', 'source_tabs']]
    let lose = true
    const backend: Backend = {
      canRemove: true, list: async () => values,
      async send(op) {
        if (op.type === 'add') values = [...values, [op.row.id, op.row.name, 'App']]
        if (op.type === 'remove') values = values.filter((r) => r[0] !== op.id)
        if (lose) throw new BackendError('offline', 'no answer', true, true)
      },
    }
    const disk = memory()
    const s = new ListStore(backend, disk)
    s.change(add('fo-2', 'Roti'))
    await s.sync()
    lose = false
    // Even when the app was closed in between.
    const later = new ListStore(backend, disk)
    later.change({ type: 'remove', id: 'fo-2' })
    await later.sync()
    expect(later.get()).toMatchObject({ places: [], waiting: 0 })
  })
  it('keeps what a second window is still waiting to send', () => {
    const disk = memory()
    const [one, two] = [new ListStore(null, disk), new ListStore(null, disk)]
    one.change(add('fo-2', 'Roti'))
    two.change(add('fo-3', 'Teh'))
    const names = () => (JSON.parse(disk.getItem('dekat.list')!) as { queue: { row: { name: string } }[] }).queue.map((q) => q.row.name).sort()
    expect(names()).toEqual(['Roti', 'Teh'])
    // One that was taken back stays away.
    one.change({ type: 'remove', id: 'fo-2' })
    expect(names()).toEqual(['Teh'])
    two.change(add('fo-4', 'Kopi'))
    expect(names()).toEqual(['Kopi', 'Teh'])
  })
  it('keeps them however often this window writes', async () => {
    const disk = memory()
    const two = new ListStore(null, disk)
    const one = new ListStore({ canRemove: true, list: async () => [['id', 'name']], send: async () => {} }, disk)
    const names = () => (JSON.parse(disk.getItem('dekat.list')!) as { queue: { row: { name: string } }[] }).queue.map((q) => q.row.name).sort()
    two.change(add('fo-3', 'Teh'))
    one.change(add('fo-2', 'Roti'))
    one.change(add('fo-4', 'Kopi'))
    await one.sync()
    await one.sync()
    expect(names()).toEqual(['Teh'])
    // And what the other one has taken back in the meantime does not return.
    two.change({ type: 'remove', id: 'fo-3' })
    await one.sync()
    expect(names()).toEqual([])
  })
  it('says so while a change could not be kept on the phone', async () => {
    const disk = memory()
    let full = true
    const tight = { ...disk, setItem: (k: string, v: string) => { if (full) throw new Error('QuotaExceededError'); disk.setItem(k, v) } }
    const s = new ListStore(null, tight)
    expect(s.get().unkept).toBe(false)
    s.change(add('fo-2', 'Roti'))
    expect(s.get()).toMatchObject({ unkept: true, waiting: 1 })
    full = false
    s.change(add('fo-3', 'Teh'))
    expect(s.get()).toMatchObject({ unkept: false, waiting: 2 })
    expect(disk.getItem('dekat.list')).toContain('Roti')
    // Sent is as good as kept.
    full = true
    const online = new ListStore({ canRemove: true, list: async () => [['id', 'name'], ['fo-4', 'Kopi']], send: async () => {} }, tight)
    online.change(add('fo-4', 'Kopi'))
    expect(online.get().unkept).toBe(true)
    await online.sync()
    expect(online.get()).toMatchObject({ unkept: false, waiting: 0 })
    // A phone that lets nothing be kept at all.
    const none = new ListStore(null, null)
    none.change(add('fo-5', 'Susu'))
    expect(none.get().unkept).toBe(true)
  })
  it('does not write one list over another that a second window has opened', () => {
    const disk = memory()
    disk.setItem('dekat.connection', '"mine"')
    const old = new ListStore(null, disk)
    disk.setItem('dekat.connection', '"a friend’s"')
    new ListStore(null, disk).change(add('fo-3', 'Teh'))
    old.change(add('fo-2', 'Roti'))
    expect(disk.getItem('dekat.list')).toContain('Teh')
    expect(disk.getItem('dekat.list')).not.toContain('Roti')
    // It says why, and does not blame a full phone.
    expect(old.get()).toMatchObject({ unkept: true, moved: true })
  })
})

it('opens with a connect link that was cut in the middle of a letter', () => {
  const was = [globalThis.location, globalThis.history]
  Object.assign(globalThis, { location: { hash: '#connect=dekat:abc%', pathname: '/', search: '' }, history: { replaceState() {} } })
  try {
    expect(takeConnectLink()).toBeNull()
  } finally {
    Object.assign(globalThis, { location: was[0], history: was[1] })
  }
})
