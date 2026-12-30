import { beforeEach, describe, expect, it } from 'vitest'
import { parseSheet } from '../src/lib/places'
import { loadBridge } from './fakeGoogle'

const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'geo_confidence', 'visited', 'visited_at', 'source_link', 'notes', 'added_at', 'source_tabs']
const fresh = () => [
  [...HEAD],
  ['fo-00000001', 'Senja Grill', 'food', 3.1, 101.7, 'high', false, '', '', '', '', 'Foodies'],
  ['ca-00000002', 'Kucing Cafe', 'cafe', 3.2, 101.6, 'high', true, new Date('2026-05-01T00:00:00Z'), '', '', '', 'Foodies'],
]
const NEW = { id: 'fo-abcdef12', name: 'Roti Laju', category: 'food', lat: 3.15, lng: 101.71 }

let b: ReturnType<typeof loadBridge>
beforeEach(() => {
  b = loadBridge(fresh())
})

describe('the key', () => {
  it('is long and random', () => {
    expect(b.key).toMatch(/^[0-9a-f]{64}$/)
    expect(loadBridge(fresh()).key).not.toBe(b.key)
  })
  it.each([['wrong'], [''], [null], [undefined], [{}], [['x']]])('refuses %j', (k) => {
    const r = b.raw(JSON.stringify({ action: 'list', key: k }))
    expect(r).toMatchObject({ ok: false, error: 'bad_key' })
    expect(r.data).toBeUndefined()
  })
  it('refuses a key with extra characters on the end', () => {
    expect(b.call('list', {}, `${b.key}0`).ok).toBe(false)
  })
  it('does not run things that are not actions', () => {
    for (const a of ['constructor', '__proto__', 'toString', 'setup']) expect(b.call(a).ok).toBe(false)
  })
  it('answers broken requests instead of crashing', () => {
    expect(b.raw('not json').ok).toBe(false)
    expect(b.raw('null').ok).toBe(false)
  })
})

describe('reading', () => {
  it('returns rows the app can parse, with dates as plain text', () => {
    const places = parseSheet(b.call('list').data)
    expect(places.map((p) => p.name)).toEqual(['Senja Grill', 'Kucing Cafe'])
    expect(places[1].visitedAt).toBe('2026-05-01')
  })
  it('says so when the tab is missing', () => {
    expect(() => loadBridge(fresh(), { tab: 'something else' })).toThrow(/no tab called/)
  })
})

describe('adding', () => {
  it('writes one row under the right headings', () => {
    expect(b.call('add', { row: NEW }).ok).toBe(true)
    const p = parseSheet(b.call('list').data).at(-1)
    expect(p).toMatchObject({ ids: ['fo-abcdef12'], name: 'Roti Laju', lat: 3.15, visited: false, addedInApp: true })
    expect(b.grid).toHaveLength(4)
  })
  it('does not add twice when the phone resends', () => {
    b.call('add', { row: NEW })
    expect(b.call('add', { row: NEW }).data.already).toBe(true)
    expect(b.grid).toHaveLength(4)
  })
  it('keeps text that looks like a formula as text', () => {
    b.call('add', { row: { ...NEW, name: '=IMPORTXML("http://x")', notes: '+1 for the roti' } })
    expect(b.formulas).toEqual([])
    expect(b.grid[3][1]).toBe('=IMPORTXML("http://x")')
  })
  it('refuses a missing name or a made-up id', () => {
    expect(b.call('add', { row: { ...NEW, name: '  ' } }).ok).toBe(false)
    expect(b.call('add', { row: { ...NEW, id: 'anything' } }).ok).toBe(false)
    expect(b.grid).toHaveLength(3)
  })
})

describe('changing and removing', () => {
  it('marks every copy of the same shop as visited', () => {
    expect(b.call('update', { ids: ['fo-00000001', 'ca-00000002'], patch: { visited: true, visited_at: '2026-12-26' } }).data.updated).toBe(2)
    expect(b.grid[1].slice(6, 8)).toEqual([true, '2026-12-26'])
  })
  it('will not change columns outside its list', () => {
    const r = b.call('update', { ids: ['fo-00000001'], patch: { id: 'x' } })
    expect(r).toMatchObject({ ok: false, error: 'bad_request' })
    expect(b.grid[1][0]).toBe('fo-00000001')
  })
  it('says when a place has gone from the sheet', () => {
    expect(b.call('update', { ids: ['zz-0'], patch: { visited: true } }).error).toBe('not_found')
  })
  it('only removes rows the app added', () => {
    b.call('add', { row: NEW })
    expect(b.call('remove', { id: 'fo-00000001' }).error).toBe('not_allowed')
    expect(b.call('remove', { id: NEW.id }).data.removed).toBe(1)
    expect(b.call('remove', { id: NEW.id }).data.removed).toBe(0)
    expect(b.grid.map((r) => r[0])).toEqual(['id', 'fo-00000001', 'ca-00000002'])
  })
})

describe('TikTok and map links', () => {
  const short = 'https://vt.tiktok.com/ZSabc/'
  const video = 'https://www.tiktok.com/@/video/123?_r=1'
  const page = (item: object) =>
    `<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({ __DEFAULT_SCOPE__: { 'webapp.video-detail': { itemInfo: { itemStruct: item } } } })}</script>`
  const cover = 'https://p16-common-sign.tiktokcdn-us.com/a.jpeg'
  it('expands a short link and reads the caption, the tagged place, the text on screen and the spoken words', () => {
    const subs = 'https://v16m-webapp.tiktokcdn-us.com/s'
    const w = loadBridge(fresh(), {
      web: {
        [short]: { code: 301, to: video },
        [video]: {
          code: 200,
          body: page({
            desc: 'sedap 📍Kucing Cafe, Gombak\n#food "yum"', author: { uniqueId: 'makan' }, poi: { name: 'Kucing Cafe', address: 'Jalan 1, Gombak', ttTypeNameTiny: 'Cafe' },
            stickersOnItem: [{ stickerText: ['best roti', ''] }], textExtra: [{ hashtagName: 'food' }, { userUniqueId: 'kucing.cafe' }],
            video: { cover, subtitleInfos: [{ Source: 'MT', Url: 'https://evil.com/x' }, { Source: 'ASR', Url: subs }] },
          }),
        },
        [subs]: { code: 200, body: 'WEBVTT\n\n00:00:00.1 --> 00:00:01.0\nJom makan\n\n00:00:01.0 --> 00:00:02.0\ndi Kucing Cafe' },
      },
    })
    expect(w.call('tiktok', { url: short }).data).toEqual({
      kind: 'video', id: '123', caption: 'sedap 📍Kucing Cafe, Gombak\n#food "yum"', author: 'makan',
      place: { name: 'Kucing Cafe', address: 'Jalan 1, Gombak', type: 'Cafe' }, onScreen: ['best roti'], spoken: 'Jom makan di Kucing Cafe', handles: ['kucing.cafe'], cover,
    })
  })
  it('reads a photo post by asking for it as a video', () => {
    const photo = 'https://www.tiktok.com/@/photo/9'
    const w = loadBridge(fresh(), {
      web: {
        [short]: { code: 302, to: photo }, [photo]: { code: 200, body: 'nothing here' },
        'https://www.tiktok.com/@x/video/9': { code: 200, body: page({ desc: 'new cafe', imagePost: { images: [{ imageURL: { urlList: [cover] } }] } }) },
      },
    })
    expect(w.call('tiktok', { url: short }).data).toMatchObject({ kind: 'photo', id: '9', caption: 'new cafe', cover, place: null })
  })
  it('takes out letters that cannot be seen or turn a line around', () => {
    const w = loadBridge(fresh(), { web: { [video]: { code: 200, body: page({ desc: '\u202e📍Kucing\u0000 \u3164Cafe\nJom', poi: { name: '\u3164\u200bKucing Cafe', address: '' } }) } } })
    expect(w.call('tiktok', { url: video }).data).toMatchObject({ caption: '📍Kucing Cafe\nJom', place: { name: 'Kucing Cafe' } })
  })
  it('comes back empty when TikTok changes its page, and never passes on a picture from another site', () => {
    const w = loadBridge(fresh(), { web: { [video]: { code: 200, body: '<html>' } } })
    expect(w.call('tiktok', { url: video }).data).toMatchObject({ kind: 'video', caption: '', cover: '' })
    const odd = loadBridge(fresh(), { web: { [video]: { code: 200, body: page({ desc: 'x', video: { cover: 'https://evil.com/tiktokcdn.com/a.jpg' } }) } } })
    expect(odd.call('tiktok', { url: video }).data.cover).toBe('')
  })
  it('never fetches other sites, even through a redirect', () => {
    const w = loadBridge(fresh(), { web: { [short]: { code: 302, to: 'http://169.254.169.254/x' } } })
    for (const url of [short, 'https://evil.com/tiktok.com/', 'https://tiktok.com.evil.com/', 'http://www.tiktok.com/x']) {
      expect(w.call('tiktok', { url }).error).toBe('bad_link')
    }
    expect(w.fetched).toEqual([short])
  })
  it('expands a short Google Maps link', () => {
    const full = 'https://www.google.com/maps/place/X/data=!3d3.1!4d101.7'
    const w = loadBridge(fresh(), { web: { 'https://maps.app.goo.gl/a': { code: 302, to: full }, [full]: { code: 200 } } })
    expect(w.call('mapslink', { url: 'https://maps.app.goo.gl/a' }).data.url).toBe(full)
  })
})

describe('finding a place by name', () => {
  it('tells a real shop from a rough area match', () => {
    const result = (types: string[], address: string) => ({
      types, formatted_address: address, place_id: 'P', geometry: { location: { lat: 3, lng: 101 } },
      address_components: [{ long_name: 'Gombak', types: ['locality'] }],
    })
    const w = loadBridge(fresh(), {
      geo: { status: 'OK', results: [result(['establishment'], 'Kucing Cafe, Gombak'), result(['locality'], 'Gombak, Selangor')] },
    })
    const [shop, area] = w.call('lookup', { query: 'Kucing Cafe' }).data
    expect(shop).toMatchObject({ name: 'Kucing Cafe', placeId: 'P', city: 'Gombak', exact: true })
    expect(area).toMatchObject({ name: '', placeId: '', exact: false })
  })
  it('returns nothing rather than failing when there is no match', () => {
    expect(loadBridge(fresh(), { geo: { status: 'ZERO_RESULTS' } }).call('lookup', { query: 'zzz' }).data).toEqual([])
  })
})
