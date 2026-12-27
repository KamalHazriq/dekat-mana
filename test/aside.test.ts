import { describe, expect, it } from 'vitest'
import { goHome, isGuest, visit } from '../src/data/aside'
import { beginList, ListStore } from '../src/data/store'

const shelf = (start: Record<string, unknown> = {}) => {
  const all = new Map(Object.entries(start).map(([k, v]) => [k, JSON.stringify(v)]))
  return { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => void all.set(k, v), removeItem: (k: string) => void all.delete(k), all }
}
const mine = { url: 'https://script.google.com/macros/s/mine/exec', key: 'm'.repeat(64) }
const aina = { url: 'https://script.google.com/macros/s/aina/exec', key: 'a'.repeat(64), owner: 'Aina' }
const budi = { url: 'https://script.google.com/macros/s/budi/exec', key: 'b'.repeat(64), owner: '' }
const list = { values: [['id'], ['fo-1']], readAt: 1, queue: [{ type: 'remove', id: 'fo-1' }] }

describe('a friend’s list beside one’s own', () => {
  it('puts one’s own list aside, with what is still to be sent, and brings it back', () => {
    const s = shelf({ 'dekat.connection': mine, 'dekat.list': list, 'dekat.tryout': 'kept' })
    visit(s, aina)
    expect(JSON.parse(s.getItem('dekat.connection')!)).toEqual(aina)
    expect(s.getItem('dekat.list')).toBeNull()
    // Going on to a second friend does not lose the way back.
    s.setItem('dekat.list', JSON.stringify({ values: [['id'], ['theirs']], readAt: 2, queue: [] }))
    visit(s, budi)
    expect(s.getItem('dekat.list')).toBeNull()
    expect(goHome(s)).toEqual({ connection: mine, fromFile: 0 })
    expect(JSON.parse(s.getItem('dekat.list')!)).toEqual(list)
    expect(s.getItem('dekat.aside')).toBeNull()
    expect(s.getItem('dekat.tryout')).toBe('"kept"')
  })
  it('changes nothing when the same link is opened again', () => {
    const s = shelf({ 'dekat.fromFile': 7, 'dekat.list': list })
    visit(s, aina)
    s.setItem('dekat.list', '"theirs, with changes"')
    visit(s, aina)
    expect(s.getItem('dekat.list')).toBe('"theirs, with changes"')
    expect(goHome(s)).toEqual({ connection: null, fromFile: 7 })
  })
  it('knows whose list it is even when no name was given', () => {
    expect([isGuest(null), isGuest(mine), isGuest(aina), isGuest(budi)]).toEqual([false, false, true, true])
  })
})

it('a list can begin on the phone, with what a friend sent', () => {
  const s = shelf()
  beginList(s, [{ id: 'fo-0000000a', name: 'Kedai Contoh', category: 'food', area: '', notes: 'From Aina', source_link: '', visited: false }])
  const store = new ListStore(null, s)
  expect(store.get()).toMatchObject({ waiting: 1, places: [{ name: 'Kedai Contoh', addedInApp: true }] })
})
