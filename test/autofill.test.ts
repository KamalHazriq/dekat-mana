import { beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fillFromTikTok } from '../src/data/autofill'
import type { Backend, FreshRow, TikTokInfo } from '../src/data/backend'
import { linkOps, locate, newRow, sortInbox } from '../src/data/inbox'
import { ListStore } from '../src/data/store'
import { priceIn, usefulLines } from '../src/lib/caption'
import { readSharedLink } from '../src/lib/share'
import { sameName } from '../src/lib/match'
import { parseSheet, type Place } from '../src/lib/places'

beforeAll(() => {
  const text = readFileSync(new URL('../public/places/klang-valley.txt', import.meta.url), 'utf8')
  vi.stubGlobal('fetch', async () => ({ ok: true, text: async () => text }))
})

const none = {} as Backend
const post = (caption: string, more: Partial<TikTokInfo> = {}): TikTokInfo => ({ kind: 'video', caption, ...more })
const fill = (info: TikTokInfo, backend = none) => fillFromTikTok(info, backend, ['Gombak', 'Putrajaya'], null)

describe('filling the form from a TikTok', () => {
  it('trusts the place the poster tagged, and finds its address', async () => {
    const asked: string[] = []
    const lookup = async (q: string) => {
      asked.push(q)
      return [{ name: 'Zzyx Kafe', address: 'Jalan 1', lat: 3, lng: 101, placeId: 'p', area: '', city: '', exact: true }]
    }
    const got = await fill(post('best! @someone.else #viral', { place: { name: 'Zzyx Kafe - Cosy Cafe', address: 'Jalan 1, Klang', type: 'Cafe' } }), { lookup } as unknown as Backend)
    expect(got).toMatchObject({ name: 'Zzyx Kafe', sure: true, category: 'cafe' })
    expect(asked).toEqual(['Zzyx Kafe - Cosy Cafe, Jalan 1, Klang'])
  })
  it('ignores a tag on a whole country', async () => {
    expect((await fill(post('so good', { place: { name: 'Japan', address: 'Asia', type: 'Country' } }))).name).toBe('')
  })
  it('reads the pin, the hours and the price', async () => {
    expect(await fill(post('best place 📍Kucing Biru Zz Cafe, Gombak ⏰ 6pm - 2am #fyp\nFrom RM12 to RM30'))).toMatchObject({
      name: 'Kucing Biru Zz Cafe', hint: 'Gombak', price: 'RM12 to RM30', notes: '6pm - 2am\nFrom RM12 to RM30', category: 'cafe', cuisine: 'Coffee',
    })
  })
  it('takes the whole name after an @ at the end, spaces and all', async () => {
    expect((await fill(post('chilling here everyday 🦦 @Zzorb RC '))).name).toBe('Zzorb RC')
  })
  it('splits a squashed shop hashtag', async () => {
    expect((await fill(post('Affordable place in KL #zzographdining #klfoodie'))).name).toBe('Zzograph Dining')
  })
  it('does not swap a name for a shop that only holds the same word', async () => {
    const got = await fill(post('repeat? yes @PECK’S'))
    expect(got.name).toBe('PECK’S')
    expect(got.spot).toBeNull()
  })
  it('knows a trip is not a place', async () => {
    expect(await fill(post('Osaka itinerary 10 days 9 nights, RM2500 #familytrip @agency'))).toMatchObject({ name: '', category: 'travel', others: [] })
  })
  it('leaves the name empty when the post does not say it', async () => {
    expect(await fill(post('new year, new cafes to visit #cafehopping #klfoodie'))).toMatchObject({ name: '', category: 'cafe', sure: false })
  })
  it('works with a sheet script that only sends the caption', async () => {
    expect((await fill({ kind: 'video', caption: 'Lokasi: Warung Zz, Klang' })).name).toBe('Warung Zz')
  })
  it('keeps prices and hours, not chatter', () => {
    expect(priceIn('RM15 or RM 15.00')).toBe('RM15')
    expect(usefulLines('I love it\nIsnin 12pm - 10pm #kl\nfollow me')).toBe('Isnin 12pm - 10pm')
  })
})

const HEAD = ['id', 'name', 'category', 'area', 'lat', 'lng', 'price_raw', 'source_tabs', 'visited']
const list = (...rows: [string, string, string, string?][]): Place[] =>
  parseSheet([HEAD, ...rows.map(([id, name, category, area = '']) => [id, name, category, area, 3, 101, '', 'Activities', false])])
const item = (name: string, more: Partial<FreshRow> = {}): FreshRow => ({
  tab: 'Activities', key: name.toLowerCase(), name, area: '', what: '', price: '', link: '', done: false, category: 'activity', ...more,
})

describe('new names from the sheet', () => {
  const places = list(
    ['ac-00000001', 'LILIN, POTTERY, MYMALL – RM180/PAX', 'activity'], ['ac-00000002', 'KERTAS MUSUEM KL – FREE', 'activity'],
    ['ac-00000003', 'Kayak', 'activity', 'Putrajaya'], ['fo-00000004', 'Pottery Burger', 'food'],
  )
  it('knows a renamed place, each for one row only', () => {
    const got = sortInbox([item('LILIN Baking Studio'), item('LILIN Pottery Studio', { price: 'RM180' }), item('Kertas Museum KL'), item('Space Bowling')], places, {})
    expect(got.map((r) => r.same?.ids[0] ?? 'new')).toEqual(['new', 'ac-00000001', 'ac-00000002', 'new'])
  })
  it('never pairs an activity with a restaurant', () => {
    expect(sortInbox([item('Pottery Burger')], places, {})[0].same?.ids[0]).not.toBe('fo-00000004')
  })
  it('sees a second row for the same place, and keeps the wording of the first', () => {
    const [row] = sortInbox([item('Kayak, Putrajaya Lake', { price: 'RM99' })], places, { Activities: ['ac-00000003'] })
    expect(row).toMatchObject({ repeat: true, same: { ids: ['ac-00000003'] } })
    expect(linkOps({ ...row, same: row.same! })).toEqual([{ type: 'link', tab: 'Activities', keys: ['kayak, putrajaya lake'], id: 'ac-00000003' }])
  })
  it('takes over the better wording when they are the same', () => {
    const [row] = sortInbox([item('Kertas Museum KL', { area: 'Kota Zz', price: 'Free' })], places, {})
    expect(linkOps({ ...row, same: row.same! })).toEqual([
      { type: 'link', tab: 'Activities', keys: ['kertas museum kl'], id: 'ac-00000002' },
      { type: 'update', ids: ['ac-00000002'], patch: { name: 'Kertas Museum KL', area: 'Kota Zz' } },
    ])
  })
  it('falls back to the area, and says it is only a guess', async () => {
    const lookup = async (q: string) => (q === 'KL Tower' ? [{ name: 'KL Tower', address: '', lat: 3.15, lng: 101.7, placeId: '', area: '', city: '', exact: true }] : [])
    const at = await locate(item('Zz Box Photos', { area: 'KL Tower / Bukit Nanas' }), { lookup } as unknown as Backend, null)
    expect(at).toMatchObject({ sure: 'low', spot: { lat: 3.15 } })
    expect(newRow(item('Zz Box Photos', { what: 'View', price: 'RM45', done: true }), at)).toMatchObject({
      type: 'add', from: { tab: 'Activities', key: 'zz box photos' }, row: { geo_confidence: 'low', price_raw: 'RM45', primary_type: 'View', visited: true },
    })
  })
  it('tells near misses from different names', () => {
    expect(sameName('Monsterbytes Cafe', 'monsterbyescafe')).toBe(true)
    expect(sameName('Kafe A', 'Kafe B')).toBe(false)
  })
})

describe('a link shared to the app', () => {
  const tt = 'https://vt.tiktok.com/ZSabc123/'
  it('is read from an iPhone Shortcut and from the Android share menu', () => {
    expect(readSharedLink(`#add=${encodeURIComponent(`look ${tt}`)}`, '')).toBe(tt)
    expect(readSharedLink(`#add=${tt}`, '')).toBe(tt)
    expect(readSharedLink('', `?text=${encodeURIComponent(`Check this out ${tt}`)}`)).toBe(tt)
    expect(readSharedLink('', '?url=https%3A%2F%2Fmaps.app.goo.gl%2FabcDEF123')).toBe('https://maps.app.goo.gl/abcDEF123')
  })
  it('takes nothing but TikTok and Google Maps links', () => {
    expect(readSharedLink('#add=javascript:alert(1)', '?url=https://example.com/a')).toBe('')
    expect(readSharedLink('#connect=dekat:abc', '')).toBe('')
    expect(readSharedLink('#add=%E0%A4%A', '')).toBe('')
  })
})

describe('the list on the phone', () => {
  const rows = [HEAD, ['ac-00000001', 'Kayak', 'activity', '', 3, 101, '', '', false]]
  const backend = (over: Partial<Backend> = {}): Backend => ({
    canRemove: true, list: async () => rows, sync: async () => ({ rows, fresh: [item('Zz')], tabs: { Activities: ['ac-00000001'] } }), send: async () => {}, ...over,
  })
  it('shows new names until they are dealt with, even before that is sent', async () => {
    let release = () => {}
    const store = new ListStore(backend({ send: () => new Promise((ok) => (release = ok)) }), null)
    await store.sync()
    expect(store.get().fresh.map((f) => f.name)).toEqual(['Zz'])
    store.change({ type: 'link', tab: 'Activities', keys: ['zz'], id: '' })
    expect(store.get().fresh).toEqual([])
    release()
  })
  it('hides a place and brings it back, though the sheet has no such column yet', () => {
    const store = new ListStore(null, null, rows)
    store.change({ type: 'update', ids: ['ac-00000001'], patch: { hidden: true } })
    expect(store.get().places).toEqual([])
    store.change({ type: 'update', ids: ['ac-00000001'], patch: { hidden: false } })
    expect(store.get().places.map((p) => p.name)).toEqual(['Kayak'])
  })
})
