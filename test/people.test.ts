import { describe, expect, it } from 'vitest'
import { readConnectCode, writeConnectCode } from '../src/data/bridge'
import { applyOps, ListStore } from '../src/data/store'
import { parseSheet } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

const HEAD = ['id', 'name', 'category', 'visited', 'visited_at', 'rating', 'review', 'plan_at', 'source_tabs', 'hidden', 'earlier_visits']
const table = (): (string | number | boolean)[][] => [
  [...HEAD],
  ['fo-00000001', 'Kedai Satu', 'food', true, '2026-12-01', 5, 'Mine', '', 'App', '', ''],
  ['fo-00000002', 'Kedai Dua', 'food', false, '', '', '', '', 'App', '', ''],
]
const shared = () => {
  const b = loadBridge(table())
  const aina = b.call('invite', { name: ' Aina ', me: 'Owner Name' }).data
  const ask = (action: string, args: object = {}, key = aina.key) => b.call(action, args, key)
  const seen = (key?: string, who = '') => parseSheet((key ? b.call('sync', {}, key) : b.call('sync')).data.rows, { who, owner: 'Owner Name' })
  return { b, aina, ask, seen }
}

describe('a list shared with somebody', () => {
  it('gives each person a key of their own, and the same one when asked again', () => {
    const { b, aina } = shared()
    expect(aina).toMatchObject({ name: 'Aina', me: 'Owner Name' })
    expect(aina.key).toHaveLength(64)
    expect(b.call('invite', { name: 'aina' }).data.key).toBe(aina.key)
    expect(b.call('invite', { name: 'Budi' }).data.key).not.toBe(aina.key)
    expect(b.call('people').data).toEqual({ me: 'Owner Name', people: ['Aina', 'Budi'] })
    for (const name of ['', '<b>x</b>', '"', 'x'.repeat(40), 'owner name']) expect(b.call('invite', { name }).error).toBe('bad_request')
  })
  it('keeps their stars apart from the owner’s', () => {
    const { ask, seen, aina } = shared()
    expect(ask('update', { ids: ['fo-00000001'], patch: { visited: true, visited_at: '2026-12-20', rating: 3, review: 'Too salty' } }).ok).toBe(true)
    const mine = seen()[0]
    expect(mine).toMatchObject({ visited: true, visitedAt: '2026-12-01', stars: 5, review: 'Mine' })
    expect(mine.others).toEqual([{ name: 'Aina', visited: true, visitedAt: '2026-12-20', stars: 3, review: 'Too salty' }])
    const theirs = seen(aina.key, 'Aina')[0]
    expect(theirs).toMatchObject({ visited: true, visitedAt: '2026-12-20', stars: 3, review: 'Too salty' })
    expect(theirs.others).toEqual([{ name: 'Owner Name', visited: true, visitedAt: '2026-12-01', stars: 5, review: 'Mine' }])
    // The one the owner has not been to is still on both wishlists.
    ask('update', { ids: ['fo-00000002'], patch: { visited: true, rating: 4 } })
    expect(seen()[1]).toMatchObject({ visited: false, stars: 0 })
    // Taking it back leaves nothing behind.
    ask('update', { ids: ['fo-00000002'], patch: { visited: false, visited_at: '', rating: '' } })
    expect(seen()[1].others).toEqual([])
  })
  it('does so for changes that arrive together too, as the app sends them', () => {
    const { ask, seen } = shared()
    const ops = [{ action: 'update', ids: ['fo-00000002'], patch: { visited: true, rating: 1 } }, { action: 'add', row: { id: 'fo-0000000c', name: 'Lagi', category: 'food', visited: true, rating: 2 } }]
    expect(ask('many', { ops }).data.said).toEqual(['', ''])
    expect(seen().map((p) => [p.visited, p.stars, p.others.map((o) => o.stars)])).toEqual([[true, 5, []], [false, 0, [1]], [false, 0, [2]]])
    // Saying it is somebody else in the request makes no difference.
    ask('many', { ops: [{ action: 'update', ids: ['fo-00000001'], patch: { visited: true, rating: 1 }, who: '' }], who: '' })
    expect(seen()[0]).toMatchObject({ stars: 5, others: [{ name: 'Aina', stars: 1 }] })
  })
  it('shares everything else, and a plan is for both', () => {
    const { ask, seen } = shared()
    expect(ask('update', { ids: ['fo-00000002'], patch: { plan_at: '2027-01-02', cuisine: 'Thai', rating: 4 } }).ok).toBe(true)
    expect(seen()[1]).toMatchObject({ planAt: '2027-01-02' })
    expect(ask('add', { row: { id: 'fo-0000000a', name: 'Baru', category: 'food', visited: true, rating: 2 } }).ok).toBe(true)
    expect(seen()[2]).toMatchObject({ name: 'Baru', visited: false, stars: 0, others: [{ name: 'Aina', stars: 2 }] })
  })
  it('never deletes a place for the others', () => {
    const { b, ask, seen } = shared()
    ask('update', { ids: ['fo-00000001'], patch: { visited: true, rating: 3 } })
    expect(b.call('remove', { id: 'fo-00000001' }).ok).toBe(true)
    expect(seen().map((p) => p.name)).toEqual(['Kedai Dua'])
    // Undo puts it back as it was.
    b.call('add', { row: { id: 'fo-00000001', name: 'Kedai Satu', category: 'food' } })
    expect(seen()[0]).toMatchObject({ name: 'Kedai Satu', stars: 5, others: [{ name: 'Aina', stars: 3 }] })
    ask('remove', { id: 'fo-00000002' })
    expect(b.call('sync').data.rows).toHaveLength(3)
  })
  it('lets only the owner decide who is in', () => {
    const { b, ask, aina } = shared()
    for (const action of ['people', 'invite', 'uninvite']) expect(ask(action, { name: 'Zul' }).error).toBe('not_allowed')
    // Nobody can write as somebody else, or change who is who.
    expect(ask('update', { ids: ['fo-00000001'], patch: { people: '{}' } }).error).toBe('bad_request')
    expect(b.call('uninvite', { name: 'Aina' }).data.people).toEqual([])
    expect(ask('sync', {}, aina.key).error).toBe('bad_key')
    expect(b.call('sync').ok).toBe(true)
  })
  it('does not spend the owner’s Claude credit', () => {
    const { ask, b } = shared()
    b.mine.set('CLAUDE_KEY', 'sk-ant-test')
    expect(ask('hours', { name: 'X' }).data).toEqual({ state: 'off' })
    expect(ask('trending', { topic: 'food', area: 'Klang' }).data).toEqual({ state: 'off' })
    expect(b.fetched).toEqual([])
  })
})

describe('on the friend’s phone', () => {
  it('shows a change before the sheet has it', () => {
    const rows = applyOps(table(), [
      { type: 'update', ids: ['fo-00000001'], patch: { visited: true, rating: 2, cuisine: 'Thai' } },
      { type: 'update', ids: ['fo-00000001'], patch: { review: 'Hm' } },
      { type: 'add', row: { id: 'fo-0000000b', name: 'Baru', category: 'food', visited: true, rating: 1 } },
    ], 'Aina')
    const [first, , third] = parseSheet(rows, { who: 'Aina', owner: 'Owner Name' })
    expect(first).toMatchObject({ stars: 2, review: 'Hm', cuisine: 'Thai', others: [{ name: 'Owner Name', stars: 5 }] })
    expect(third).toMatchObject({ visited: true, stars: 1, others: [] })
    expect(parseSheet(rows)[0]).toMatchObject({ stars: 5, review: 'Mine' })
  })
  it('learns from the sheet whose phone it is', async () => {
    const store = new ListStore({ canRemove: true, list: async () => [], send: async () => {}, sync: async () => ({ rows: table(), fresh: [], tabs: {}, who: 'Aina', owner: 'Owner Name' }) }, null)
    await store.sync()
    expect(store.get()).toMatchObject({ who: 'Aina', owner: 'Owner Name' })
    expect(store.get().places[0]).toMatchObject({ visited: false, stars: 0 })
  })
  it('carries whose list it is in the link', () => {
    const c = { url: 'https://script.google.com/macros/s/AKfycb_x-1/exec', key: 'k'.repeat(64), owner: 'Siti Ñ' }
    expect(readConnectCode(writeConnectCode(c))).toEqual(c)
    expect(readConnectCode(writeConnectCode({ url: c.url, key: c.key }))).toEqual({ url: c.url, key: c.key })
  })
})
