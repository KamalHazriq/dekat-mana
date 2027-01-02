import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Place } from '../src/lib/places'

/** Which files the hunt for pictures fetches. The directory is a small made-up one. */
const asked: string[] = []
const kept = new Map<string, string>()
const place = (id: string, lat: number, lng: number, more = {}) => ({ ids: [id], name: `Warung Contoh ${id}`, matchedName: '', category: 'food', confidence: 'high', lat, lng, link: '', picture: '', picturePage: '', cuisine: '', what: '', ...more }) as unknown as Place
const PENANG = place('fo-00000001', 5.4141, 100.3288), KUCHING = place('fo-00000002', 1.5574, 110.3439), PARK = place('ac-00000003', 5.98, 116.07, { category: 'activity' })
const settle = () => new Promise((done) => setTimeout(done, 40))
const squares = () => asked.flatMap((u) => u.match(/places\/my\/(\d+-\d+)/)?.[1] ?? [])
const tried = () => JSON.parse(kept.get('dekat.tried') ?? '[]') as string[]
const hunt = () => import('../src/data/pictures')

beforeEach(() => {
  vi.resetModules()
  asked.length = 0
  kept.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) })
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', async (u: string) => {
    asked.push(u)
    return u.startsWith('./places/') ? new Response('Contoh\nSatu\t0\t0\tf\t\t0') : new Response('{}')
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('looking for pictures of a list that lies all over the country', () => {
  it('fetches the directory only around the person, and leaves the rest for later', async () => {
    const { lookForPicture, picturesAround } = await hunt()
    picturesAround({ lat: 5.42, lng: 100.33 })
    lookForPicture(PENANG)
    lookForPicture(KUCHING)
    await settle()
    expect(squares()).toContain('5-100')
    expect(squares().some((k) => k.endsWith('-110'))).toBe(false)
    expect(tried()).toEqual(['fo-00000001'])
    picturesAround({ lat: 1.56, lng: 110.34 })
    await settle()
    expect(squares()).toContain('1-110')
    expect(tried()).toContain('fo-00000002')
  })
  it('waits for a position, and then looks', async () => {
    const { lookForPicture, picturesAround } = await hunt()
    lookForPicture(PENANG)
    await settle()
    expect(squares()).toEqual([])
    picturesAround({ lat: 5.42, lng: 100.33 })
    await settle()
    expect(tried()).toEqual(['fo-00000001'])
  })
  it('looks for one far away when it is opened', async () => {
    const { lookForPicture, picturesAround } = await hunt()
    picturesAround({ lat: 5.42, lng: 100.33 })
    lookForPicture(KUCHING)
    lookForPicture(KUCHING, true)
    await settle()
    expect(squares()).toContain('1-110')
    expect(tried()).toEqual(['fo-00000002'])
  })
  it('asks Wikipedia once for a sight far away, and does not call it done', async () => {
    const { lookForPicture, picturesAround } = await hunt()
    picturesAround({ lat: 5.42, lng: 100.33 })
    for (let i = 0; i < 2; i++) {
      lookForPicture(PARK)
      await settle()
    }
    expect(asked.filter((u) => /wikipedia/.test(u)).length).toBe(1)
    expect(squares()).toEqual([])
    expect(tried()).toEqual([])
  })
  it('fetches nothing of the directory for a phone that saves data', async () => {
    vi.stubGlobal('navigator', { onLine: true, connection: { saveData: true } })
    const { lookForPicture, picturesAround } = await hunt()
    picturesAround({ lat: 5.42, lng: 100.33 })
    lookForPicture(PENANG, true)
    await settle()
    expect(asked.filter((u) => /klang-valley|places\/my/.test(u))).toEqual([])
    expect(tried()).toEqual([])
  })
})
