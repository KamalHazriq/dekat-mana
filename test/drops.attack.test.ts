import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillFromTikTok } from '../src/data/autofill'
import type { Backend, TikTokInfo } from '../src/data/backend'
import { findLink } from '../src/lib/links'
import { loadBridge } from './fakeGoogle'

/** What somebody can do who has the address that a phone shares to, and nothing else. */

const HEAD = ['id', 'name', 'category', 'visited', 'visited_at', 'rating', 'review', 'notes', 'source_link', 'source_tabs', 'hidden', 'people']
const table = () => [[...HEAD], ['fo-00000001', 'Kedai Rahsia', 'food', true, '2026-12-01', 5, 'Kata saya', 'Catatan', '', 'App', '', '']] as (string | number | boolean)[][]
const T = 'https://vt.tiktok.com/'
let b: ReturnType<typeof loadBridge>
let key: string
let friend: string
const send = (link: string, k = key) => b.get(`drop=${k}&link=${link}`)
const waiting = () => (b.call('sync').data.drops as { id: string; link: string }[]).map((d) => d.link)

beforeEach(() => {
  b = loadBridge(table())
  key = b.call('dropkey').data.key
  friend = b.call('invite', { name: 'Aina', me: 'Siti' }).data.key
})

describe('the address for sharing', () => {
  it('opens nothing but the way in for a link', () => {
    const before = JSON.stringify([b.grid, [...b.props]])
    const actions = ['list', 'sync', 'add', 'update', 'remove', 'link', 'dropped', 'dropkey', 'many', 'lookup', 'tiktok', 'youtube', 'mapslink', 'trending', 'hours', 'people', 'invite', 'uninvite']
    for (const a of actions) {
      expect(b.call(a, { id: 'fo-00000001', ids: ['fo-00000001'], patch: { hidden: true }, row: { id: 'fo-0000000a', name: 'X', category: 'food' }, name: 'Zul', fresh: true }, key), a).toMatchObject({ ok: false, error: 'bad_key' })
      for (const q of [`action=${a}&key=${key}`, `drop=${key}&action=${a}&key=${b.key}`, `action=${a}&key=${b.key}`, `drop=${key}&link=&action=${a}`]) expect(b.get(q)).not.toMatch(/Rahsia|Kata|Catatan|fo-0|Aina|Siti/)
    }
    expect(JSON.stringify([b.grid, [...b.props]])).toBe(before)
    expect(b.fetched).toEqual([])
  })
  it('says nothing about the list, whatever is sent', () => {
    for (const l of ['', 'x', `${T}a`, `${T}a`, 'https://example.com/', '%', '%E0%A4%A', '__proto__', '{"ids":[]}']) {
      const said = send(l)
      expect(said).not.toMatch(/Rahsia|Kata|Catatan|fo-0|Aina|Siti|SHEET|Error|undefined|[0-9a-f]{16}/)
      expect(said.length).toBeLessThan(120)
    }
    expect(b.google.opened).toBeLessThan(3)
  })
  it('takes no other key, not the owner’s and not a friend’s', () => {
    const near = [b.key, friend, '', key.slice(0, -1), `${key}0`, key.toUpperCase() === key ? 'x' : key.toUpperCase(), 'null', 'undefined', 'constructor']
    for (const k of near) expect(send(`${T}a`, k)).toMatch(/does not work any more/)
    expect(b.get(`drop=x&drop=${key}&link=${T}a`)).toMatch(/does not work any more/)
    expect(waiting()).toEqual([])
  })
  it('stops at once with a new address, and when every phone is disconnected', () => {
    const next = b.call('dropkey', { fresh: true }).data.key
    expect(next).not.toBe(key)
    expect(send(`${T}a`)).toMatch(/does not work any more/)
    expect(send(`${T}b`, next)).toMatch(/^Saved/)
    try { b.run('resetKey') } catch { /* the sheet's own window is not made up here */ }
    expect(send(`${T}c`, next)).toMatch(/does not work any more/)
    expect(b.call('sync').error).toBe('bad_key')
    expect(b.props.get('DROP')).toBeUndefined()
  })
  it('does not work before anybody asked for it', () => {
    const fresh = loadBridge(table())
    for (const k of ['', 'null', 'undefined', fresh.key]) expect(fresh.get(`drop=${k}&link=${T}a`)).toMatch(/does not work any more/)
  })
})

describe('what is sent there', () => {
  it('is kept only when it leads to one of the four sites', () => {
    const bad = ['https://tiktok.com.evil.example/x', 'https://eviltiktok.com/x', 'https://evil-tiktok.com/x', 'https://user@tiktok.com/x', 'https://tiktok.com@evil.example/x', 'https://www.tiktok.com:8080/x', 'https://tıktok.com/x', 'https://tiktok。com/x',
      'https://xn--tktok-q4a.com/x', 'javascript:alert(1)//tiktok.com/x', 'ftp://tiktok.com/x', '//tiktok.com/x', 'https://tiktok.com\\@evil.example/x', 'https://youtube.com.evil.example/watch?v=abcdefghijk', 'https://youtu.be.evil.example/abc', 'https://www.youtube.com/redirect?q=https://evil.example',
      'https://instagram.com.evil.example/p/abc/', 'https://maps.google.com.evil.example/?cid=1', 'https://maps.google.evil.example/maps/place/K/@3,101', 'https://maps.google.com@evil.example/maps', 'https://www.google.com/url?q=https://evil.example', 'https://www.google.com.evil.example/maps/', 'https://goo.gl/abc', 'https://maps.app.goo.gl.evil.example/x']
    for (const l of bad) for (const sent of [l, encodeURIComponent(l)]) {
      const said = send(sent)
      // If it keeps something, that is a link to one of the sites and not to the other one.
      expect([sent, said.startsWith('Saved') ? waiting().filter((w) => /evil|8080/.test(new URL(w).host)) : []]).toEqual([sent, []])
    }
    for (const w of waiting()) expect(new URL(w).host).toMatch(/^([\w-]+\.)?(tiktok\.com|youtube\.com|instagram\.com|google\.com)$|^(youtu\.be|maps\.app\.goo\.gl|goo\.gl)$/)
  })
  it('is only kept from Google under an address that is Google’s', () => {
    for (const l of ['https://maps.google.xyz/maps/place/K/@3,101', 'https://www.google.icu/maps/place/K/@3,101', 'https://google.top/maps/place/K/@3,101', 'https://maps.google.zip/?cid=1']) send(l)
    expect(waiting()).toEqual([])
  })
  it('is something the app can read too, in every form a phone sends', () => {
    const good = [`${T}ZS1abc/`, 'https://www.tiktok.com/@contoh/video/7100000000000000001?is_from_webapp=1', 'https://www.tiktok.com/t/ZT1abc/', 'https://youtu.be/abcdefghijk?si=x', 'https://www.youtube.com/watch?app=desktop&v=abcdefghijk&t=4', 'https://youtube.com/shorts/abcdefghijk?feature=share',
      'https://www.instagram.com/reel/Cabc123/?igsh=x', 'https://www.instagram.com/share/reel/Babc/', 'https://www.instagram.com/contoh/p/Cabc/', 'https://maps.app.goo.gl/abcDEF?g_st=ic', 'https://goo.gl/maps/abc', 'https://maps.google.com/?cid=1234&entry=gps', 'https://www.google.com/maps/place/Kedai+Peta+Uji/@3.0449,101.4456,17z?hl=en', 'https://www.google.com.my/maps/place/Kedai/@3,101,17z',
      'https://www.google.com/maps/place/Kedai%20Caf%C3%A9/@3.1,101.6,17z']
    for (const l of good) {
      const kept = [l, encodeURIComponent(l), encodeURIComponent(`Tengok ni! 😋\n${l}\nSedap`), encodeURIComponent(l).toLowerCase()].map((sent, i) => {
        const fresh = loadBridge(table())
        const k = fresh.call('dropkey').data.key
        const said = fresh.get(`drop=${k}&link=${sent}`)
        // The last one is for encoding in small letters, and changes the link itself as well.
        return i === 3 ? said : [said, fresh.call('sync').data.drops[0]?.link]
      })
      expect(kept[0][0]).toMatch(/^Saved/)
      expect(kept[1]).toEqual(kept[0])
      expect(kept[2]).toEqual(kept[0])
      expect(kept[3]).toMatch(/^Saved/)
      expect([l, findLink(kept[0][1])?.site]).toEqual([l, findLink(l)?.site])
      expect(findLink(l)?.site).toBeTruthy()
    }
  })
  it('never fills the storage, and never pushes out what waits', () => {
    expect(send(`${T}first`)).toMatch(/^Saved/)
    let kept = 0
    for (let i = 0; i < 1000; i++) if (send(i % 2 ? `${T}n${i}` : encodeURIComponent(`https://www.google.com/maps/place/${'é'.repeat(20)}${i}/@3.1,101.6,17z/data=${'x'.repeat(100)}`)).startsWith('Saved')) kept++
    expect(kept).toBeLessThan(40)
    expect(new TextEncoder().encode(b.props.get('DROPS')!).length).toBeLessThanOrEqual(9 * 1024)
    expect(waiting()[0]).toBe(`${T}first`)
    expect(send(`${T}last`)).toMatch(/Open Dekat first/)
    b.call('dropped', { ids: b.call('sync').data.drops.map((d: { id: string }) => d.id) })
    expect(send(`${T}last`)).toMatch(/^Saved/)
    expect(b.google.locks).toBe(0)
  })
  it('is answered quickly, however long it is', () => {
    const long = 60_000
    const slow = ['a'.repeat(long), 'https://'.repeat(long / 8), 'https://tiktok.com/'.repeat(long / 19), 'https://www.youtube.com/watch?'.repeat(long / 30), `https://www.youtube.com/watch?${'a&'.repeat(long / 2)}`, `https://www.google.com/maps/${'%'.repeat(long)}`, '%0a'.repeat(long / 3), `https://instagram.com/${'a.'.repeat(long / 2)}`, 'link='.repeat(long / 5), '&'.repeat(long), `https://maps.google.com/?${'a=b&'.repeat(long / 4)}`]
    for (const l of slow) {
      const at = performance.now()
      const said = send(l)
      expect([l.slice(0, 30), performance.now() - at < 1500, said.length < 120]).toEqual([l.slice(0, 30), true, true])
    }
  })
  it('never becomes a formula', () => {
    for (const l of [`=HYPERLINK("${T}x")`, `+${T}y`, `@${T}z`]) send(encodeURIComponent(l))
    for (const w of waiting()) expect(w).toMatch(/^https:\/\//)
    const [d] = b.call('sync').data.drops
    b.call('add', { row: { id: 'fo-0000000a', name: '=IMPORTXML("http://x")', category: 'food', notes: '+1', source_link: d.link }, drop: d.id })
    expect(b.formulas).toEqual([])
  })
})

describe('a friend', () => {
  it('sees no sign of links, and cannot touch them', () => {
    const shape = () => JSON.stringify(b.call('sync', {}, friend))
    const before = shape()
    send(`${T}a`)
    expect(shape()).toBe(before)
    const [d] = b.call('sync').data.drops
    const row = { id: 'fo-0000000a', name: 'Kopi', category: 'food' }
    for (const [a, args] of [['dropkey', {}], ['dropped', { ids: [d.id] }], ['add', { row, drop: d.id }], ['add', { row, drop: 'x' }]] as const) expect(b.call(a, args, friend)).toMatchObject({ ok: false, error: 'not_allowed' })
    b.call('many', { ops: [{ action: 'dropped', ids: [d.id] }, { action: 'dropkey', fresh: true }] }, friend)
    b.call('many', { ops: [{ action: 'update', ids: ['fo-00000001'], patch: { price_raw: 'RM1' } }, { action: 'dropped', ids: [d.id] }] }, friend)
    expect(waiting()).toEqual([`${T}a`])
    expect(send(`${T}b`)).toMatch(/^Saved/)
  })
})

describe('reading what a link says', () => {
  it('never lets the script be sent to another site', () => {
    const steps = ['https://evil.example/x', 'http://169.254.169.254/', 'https://tiktok.com.evil.example/', '//evil.example/x', 'https://tiktok.com@evil.example/']
    for (const to of steps) {
      const web = { [`${T}a`]: { code: 302, to }, 'https://maps.app.goo.gl/a': { code: 302, to }, 'https://www.youtube.com/watch?v=abcdefghijk': { code: 302, to }, [`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=abcdefghijk')}`]: { code: 302, to } }
      const c = loadBridge(table(), { web })
      c.call('tiktok', { url: `${T}a` })
      c.call('mapslink', { url: 'https://maps.app.goo.gl/a' })
      c.call('youtube', { url: 'https://youtu.be/abcdefghijk' })
      for (const u of c.fetched) expect(new URL(u).host).toMatch(/(^|\.)(tiktok\.com|youtube\.com)$|^maps\.app\.goo\.gl$/)
    }
    const c = loadBridge(table())
    for (const url of ['https://youtu.be/../../evil', 'https://www.youtube.com/watch?v=a&v=b/../x', 'https://youtube.com.evil.example/watch?v=abc', 'https://youtu.be/abc%2F..%2Fx', 'https://youtu.be@evil.example/abc']) c.call('youtube', { url })
    for (const u of c.fetched) expect(u).toMatch(/^https:\/\/www\.youtube\.com\/(watch\?v=[\w-]+$|oembed\?format=json&url=https%3A%2F%2Fwww\.youtube\.com%2Fwatch%3Fv%3D[\w-]+$)/)
  })
})

/** The posts are made up. The one real name in them stands in the open directory, and in the other tests of posts. */
describe('a wrong place never puts itself on the list', () => {
  beforeAll(() => {
    const text = readFileSync(new URL('../public/places/klang-valley.txt', import.meta.url), 'utf8')
    vi.stubGlobal('fetch', async () => ({ ok: true, text: async () => text }))
  })
  afterAll(() => vi.unstubAllGlobals())
  /** A map search that finds whatever it is asked for. */
  const maps = { lookup: async (q: string) => [{ name: q.split(',')[0], lat: 3.07, lng: 101.6, address: q, placeId: 'x', area: 'Bandar Sunway', city: 'Subang Jaya', exact: true }] } as unknown as Backend
  const read = (caption: string, more: Partial<TikTokInfo> = {}) => fillFromTikTok({ kind: 'video', caption, ...more }, maps, [], { lat: 3.0733, lng: 101.6067 })
  const V = 'Village Park Restaurant'
  it.each([
    `We went to ${V} in Damansara Utama but it was full, so we ate next door`,
    `Ex chef from ${V} in Damansara Utama opened his own stall`,
    `5 minutes from ${V}, Damansara Utama. Finally opened my own cafe`,
    `parking dekat ${V}, damansara utama lepas tu jalan kaki ke kedai ni`,
    `Jangan pergi ${V}, Damansara Utama! Kena tipu`,
    `Semua orang beratur kat ${V}, Damansara Utama, tapi aku pilih kedai hujung tu`,
    `POV: kau penat beratur kat ${V}, Damansara Utama so kau lari ke gerai pakcik ni`,
    `Everyone goes to ${V} in Damansara Utama. Hardly anyone knows this one`,
    `My grab guy said his fav is ${V} in Damansara Utama but mine is this stall`,
    `Sambal dia supply ke ${V}, Damansara Utama tau`,
    `Tak payah pergi ${V}, Damansara Utama dah, kat rumah pun boleh buat`,
    `Went to ${V} in Damansara Utama so you dont have to`,
    `We queued at ${V} in Damansara Utama, gave up, and found this gem across the road`,
  ])('when it is only named on the way to another one: %s', async (caption) => {
    expect((await read(caption)).clear).toBe(false)
  })
  it.each([
    ['Zzorbi Lutan sedap gila', 'Sunway Pyramid', 'Shopping Mall'],
    ['makan2 dgn family', 'Sunway Pyramid', ''],
    ['lepak petang', 'The Zzcontoh Curve', 'Retail'],
    ['staycation breakfast buffet', 'Zz Contoh Suites Kuala Lumpur', 'Accommodation'],
    ['jom', 'Pasar Malam Zz Contoh', 'Market'],
    ['lunch', 'Medan Selera Zz Contoh', 'Food Court'],
    ['iftar', 'Bazaar Ramadhan Zz Contoh', 'Food'],
    ['ngopi', 'Zz Contoh Hub', 'Commercial Area'],
    ['movie then makan', 'Zz Contoh Cineplex', 'Movie Theater'],
    ['family day', 'Taman Tasik Zz Contoh', 'Park'],
    ['snack', 'Zz Contoh Convenience', 'Convenience Store'],
    ['minum kopi petang', 'Zz Contoh Shopping Mall', 'Mall'],
    ['Makan di kedai baru', 'Universiti Zz Contoh', 'College'],
    ['ootd hari ini', 'Hotel Zz Contoh', 'Hotel'],
  ])('when the post is tagged with the building that it was filmed in: %s, %s', async (caption, name, type) => {
    expect((await read(caption, { place: { name, address: 'Bandar Sunway, Subang Jaya', type } })).clear).toBe(false)
  })
  it.each([
    'Zz Contoh Food Fest, this weekend only! 10-12 Jan', 'Pasar Malam Taman Zz Contoh, setiap Rabu', 'Uptown Zz Contoh, cari van warna kuning', 'Karnival Makan Zz Contoh, Shah Alam', 'Pasar Tani Zz Contoh, Seksyen 7',
    'Zz Contoh Expo Hall 3, booth B12', 'Astaka Zz Contoh, gerai Kak Zz', 'Kiosk Zzlutan, LG Zz Contoh Mall',
  ])('when it is a market or a fair with many stalls: %s', async (where) => {
    expect((await read(`📍 ${where}`)).clear).toBe(false)
  })
  /** Asking about everything would be no help either. */
  it.each<[string, string?, string?]>([
    [`Finally tried ${V} in Damansara Utama! The nasi lemak is so good #fyp`], [`Jom pergi ${V}, Damansara Utama! Ayam goreng dia rangup gila`], [`📍 ${V}, Damansara Utama\nBuka 7am-7pm`], [`Breakfast at ${V}, Damansara Utama. Worth the queue 🔥`],
    [`makan kat ${V}, damansara utama, sedap tak tipu`], [`Best nasi lemak in PJ 📍 ${V}, Damansara Utama`], [`Lunch at ${V} in Damansara Utama, RM15 for two, dont miss the sambal`], [`Tried ${V} in Damansara Utama for the first time and wow`],
    [`Queue panjang but worth it! 📍 ${V}, Damansara Utama`], [`Sarapan kat ${V}, Damansara Utama pagi tadi, sambal dia padu`], [`Lunch kat ${V}, Damansara Utama dengan family`],
    ['must try laksa', 'Kedai Kopi Zz Lutan', 'Restaurant'], ['date night', 'Zzorbi Bistro Lutan', 'Bar & Grill'], ['kopi sedap', 'Zzlutan Coffee', 'Coffee Shop'], ['best cendol', 'Cendol Zz Lutan', 'Dessert Shop'],
    ['ramen!!', 'Zzorbi Ramen Lutan', 'Ramen Restaurant'], ['Kek batik dia', 'Zz Lutan Bakery', 'Bakery'], ['sedap', 'Warung Zz Lutan', ''],
  ])('but a plain one does: %s %s', async (caption, name, type) => {
    expect((await read(caption, name ? { place: { name, address: 'Bandar Sunway, Subang Jaya', type: type! } } : {})).clear).toBe(true)
  })
})
