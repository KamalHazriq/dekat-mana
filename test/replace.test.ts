import { describe, expect, it } from 'vitest'
import { replaces } from '../src/lib/replace'

const code = (n: string, owner?: string) => ({ url: `https://script.google.com/macros/s/${n}/exec`, key: n.repeat(32), ...(owner !== undefined && { owner }) })
const shelf = (kept: Record<string, unknown>) => ({ getItem: (k: string) => (k in kept ? JSON.stringify(kept[k]) : null) })
const list = (n: number) => ({ values: [], readAt: null, queue: Array(n).fill({ type: 'remove', id: 'x' }) })

describe('a connect link', () => {
  it('asks before it takes the place of another sheet, and counts what is not sent yet', () => {
    expect(replaces(shelf({ 'dekat.connection': code('a'), 'dekat.list': list(3) }), code('b'))).toEqual({ waiting: 3, sheet: true })
    expect(replaces(shelf({ 'dekat.connection': code('a') }), { ...code('a'), key: 'b'.repeat(32) })).toEqual({ waiting: 0, sheet: true })
  })
  it('does not ask for the same sheet, the first sheet or a list of a friend', () => {
    expect(replaces(shelf({ 'dekat.connection': code('a'), 'dekat.list': list(3) }), code('a'))).toBeNull()
    expect(replaces(shelf({}), code('a'))).toBeNull()
    expect(replaces(shelf({ 'dekat.connection': code('a') }), code('b', 'Aina'))).toBeNull()
    expect(replaces(null, code('a'))).toBeNull()
  })
  it('looks at the own list that is put aside while a list of a friend is open', () => {
    const visiting = { 'dekat.connection': code('f', 'Aina'), 'dekat.list': list(9), 'dekat.aside': { connection: JSON.stringify(code('a')), fromFile: null, list: JSON.stringify(list(2)) } }
    expect(replaces(shelf(visiting), code('b'))).toEqual({ waiting: 2, sheet: true })
    expect(replaces(shelf(visiting), code('a'))).toBeNull()
  })
  it('asks when a list on this phone has changes that would go along', () => {
    expect(replaces(shelf({ 'dekat.fromFile': 1, 'dekat.list': list(2) }), code('b'))).toEqual({ waiting: 2, sheet: false })
    expect(replaces(shelf({ 'dekat.fromFile': 1, 'dekat.list': list(0) }), code('b'))).toBeNull()
  })
  it('is not put off by a copy that cannot be read', () => {
    expect(replaces({ getItem: (k) => (k === 'dekat.connection' ? JSON.stringify(code('a')) : '{') }, code('b'))).toEqual({ waiting: 0, sheet: true })
  })
})
