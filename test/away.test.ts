import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** Dekat anywhere in Malaysia, and just over its edges. Nothing here is from anybody's list: towns, and the open directory. */
let asked: string[] = []
/** What the site answers, when it is not the file itself. */
let instead: (url: string) => Response | Promise<Response> | null = () => null
beforeEach(() => {
  vi.resetModules()
  asked = []
  instead = () => null
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    return (await instead(url)) ?? new Response(readFileSync(`public/${url.slice(2)}`, 'utf8'))
  })
})
afterEach(() => vi.unstubAllGlobals())
const directory = () => import('../src/data/directory')
const nearby = () => import('../src/data/nearby')
const P = (lat: number, lng: number) => ({ lat, lng })
const KL = P(3.14, 101.69), PENANG = P(5.4164, 100.3327), KUCHING = P(1.5574, 110.3439)
const TOWNS: [string, ReturnType<typeof P>, string][] = [
  ['George Town', PENANG, 'George Town'], ['Ipoh', P(4.5975, 101.0901), 'Ipoh'], ['Johor Bahru', P(1.4655, 103.7578), 'Johor Bahru'], ['Melaka', P(2.1944, 102.2491), 'Melaka'], ['Kuantan', P(3.8077, 103.326), 'Kuantan'],
  ['Kota Bharu', P(6.1254, 102.2381), 'Kota Bharu'], ['Kuching', KUCHING, 'Kuching'], ['Kota Kinabalu', P(5.9804, 116.0735), 'Kota Kinabalu'], ['Langkawi', P(6.3167, 99.85), 'Kuah'], ['Raub', P(3.79, 101.857), 'Raub'], ['Gua Musang', P(4.8843, 101.9682), 'Gua Musang'],
  ['Tioman', P(2.79, 104.17), 'Pulau Tioman'], ['Labuan', P(5.2767, 115.2417), 'Labuan'], ['Tawau', P(4.2447, 117.8912), 'Tawau'], ['Teluk Intan, on a whole degree', P(4, 101), 'Teluk Intan'],
]

describe('standing somewhere', () => {
  it.each(TOWNS)('%s has a name and places of every kind', async (_, p, town) => {
    const { townNear } = await directory()
    const { placesNearby } = await nearby()
    expect(await townNear(p)).toBe(town)
    for (const t of ['food', 'cafe', 'activity', 'date'] as const) {
      const got = await placesNearby(t, p)
      expect(got.length, t).toBeGreaterThan(9)
      expect(new Set(got.map((f) => f.ids[0])).size).toBe(got.length)
    }
  })
  it('on a highway between two squares, and where four meet, there are places from every side', async () => {
    const { loadDirectory, linesAround, lineAt } = await directory()
    for (const p of [P(3.53, 102.999), P(3, 102)]) {
      const d = await loadDirectory(p)
      const all = (await linesAround(d, p, 30_000)).map(({ i }) => lineAt(d, i))
      expect(new Set(all.map((c) => Math.floor(c.lng))).size).toBeGreaterThan(1)
    }
  })
  it('abroad, over the border and out at sea nothing breaks', async () => {
    const { townNear, searchDirectory } = await directory()
    const { placesNearby } = await nearby()
    for (const p of [P(35.68, 139.69), P(4.5, 106), P(7.0086, 100.4747), P(-33.9, 151.2), P(0, -179.99), P(89.9, 180)]) {
      expect(await townNear(p)).toBe('')
      expect(await placesNearby('food', p)).toEqual([])
      expect(Array.isArray(await searchDirectory('nasi kandar', p))).toBe(true)
    }
    expect((await placesNearby('food', P(1.29, 103.85))).every((f) => f.lat! > 1.4)).toBe(true)
  })
})

describe('the book while it grows', () => {
  it('keeps every line number, for a post that is being read and for a page that was found', async () => {
    const { loadDirectory, indexGently, nameAt, pageOf, fromTag } = await directory()
    const { wordsOf } = await import('../src/lib/words')
    const d = await loadDirectory()
    const words = wordsOf('Village Park Restaurant')
    const before = nameAt(d, words, 0)!
    const names = d.names.slice(0, 5000)
    const i = d.rows.findIndex((r, k) => r[4] && k > 2000 && /^\p{L}{5,} \p{L}{5,}$/u.test(r[0]))
    const at = { ids: ['x'], name: d.names[i], lat: 2.6 + parseInt(d.rows[i][1], 36) / 1e5, lng: 101.2 + parseInt(d.rows[i][2], 36) / 1e5, confidence: 'high' } as never
    const page = pageOf(d, at)
    expect(page).toMatch(/^\d{6,}$/)
    // Three trips at once, while the index is being built.
    await Promise.all([loadDirectory(PENANG), indexGently(d), loadDirectory(KUCHING, PENANG), indexGently(d)])
    await indexGently(d)
    expect(d.names.slice(0, 5000)).toEqual(names)
    expect(nameAt(d, words, 0)!.rows.slice(0, before.rows.length)).toEqual(before.rows)
    expect(pageOf(d, at)).toBe(page)
    expect([d.names.length, d.plain.length]).toEqual([d.rows.length, d.rows.length])
    const all = fromTag(d, 'villageparkrestaurant')
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('what is offered around somebody', () => {
  it('leaves out offices, schools, places to sleep, halls and housing estates', async () => {
    const { placesNearby } = await nearby()
    for (const [town, p] of TOWNS) for (const t of ['food', 'cafe', 'activity'] as const) for (const f of await placesNearby(t, p)) {
      expect(`${town}: ${f.name}`).not.toMatch(/\b(?:ballroom|hospital|kolej|college|sekolah|school|jabatan|parking|reflexology|massage|medispa|security|hotels?|surau|boutique|insurance|KFC|McDonald)\b/i)
    }
  })
  it('keeps parks and museums', async () => {
    const { placesNearby } = await nearby()
    const near = async (p: ReturnType<typeof P>) => (await placesNearby('activity', p, 60)).map((f) => f.name).join('|')
    expect(await near(P(3.79, 101.857))).toMatch(/Taman Tasik Raub/)
    expect(await near(P(1.4655, 103.7578))).toMatch(/Taman Bunga Istana/)
    expect(await near(P(2.1944, 102.2491))).toMatch(/Stadthuys/)
  })
  it('says no place twice', async () => {
    const { placesNearby } = await nearby()
    const names = (await placesNearby('food', P(2.1944, 102.2491))).map((f) => f.name.split(' (')[0])
    expect(names.filter((n) => n === 'San Shu Gong')).toHaveLength(1)
  })
})

describe('when something is missing or slow, and far from Kuala Lumpur', () => {
  const soon = <T>(p: Promise<T>, ms = 1500) => Promise.race([p, new Promise<'nothing'>((ok) => setTimeout(() => ok('nothing'), ms))])
  it('a square that is slow to come does not hold up what is there already', async () => {
    const { loadDirectory, searchDirectory } = await directory()
    await loadDirectory()
    instead = (u) => (u.includes('/my/') ? new Promise<Response>(() => {}) : null)
    expect(await soon(searchDirectory('village park', KL))).not.toBe('nothing')
  })
  it('a post that names a town waits for its square, but not for ever', async () => {
    const { loadDirectory } = await directory()
    const { fillFromTikTok } = await import('../src/data/autofill')
    await loadDirectory()
    instead = (u) => (u.includes('/my/') ? new Promise<Response>(() => {}) : null)
    vi.useFakeTimers()
    let got: unknown = null
    void fillFromTikTok({ kind: 'video', caption: '📍 Kedai Zzorbi, Ipoh' }, {} as never, [], null).then((f) => (got = f))
    await vi.advanceTimersByTimeAsync(7_000)
    expect(got).toBeNull()
    await vi.advanceTimersByTimeAsync(5_000)
    expect(got).toMatchObject({ name: 'Kedai Zzorbi', clear: false })
    vi.useRealTimers()
  })
  it('what there is around somebody does not wait for the file of the Klang Valley, or need it', async () => {
    const { townNear } = await directory()
    instead = (u) => (u.includes('klang-valley') ? Promise.reject(new TypeError('no signal')) : null)
    expect(await townNear(PENANG).catch(() => 'no answer')).toBe('George Town')
  })
  it('a square that is not on the site is not asked for again with every letter', async () => {
    const { searchDirectory } = await directory()
    instead = (u) => (u.includes('/my/') ? new Response('', { status: 404 }) : null)
    for (const q of ['vil', 'vill', 'villa', 'villag', 'village']) await searchDirectory(q, KL)
    expect(asked.filter((a) => a.includes('/my/3-101')).length).toBeLessThan(3)
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 3600_000)
    await searchDirectory('village', KL)
    expect(asked.filter((a) => a.includes('/my/3-101'))).toHaveLength(1)
    vi.restoreAllMocks()
  })
  it('a page that is no directory, as some wifi gives, does not get into the book', async () => {
    const { loadDirectory } = await directory()
    instead = (u) => (u.includes('5-100') ? new Response('<!doctype html>\n<html>\n<title>Log in</title>\n</html>') : null)
    expect((await loadDirectory(PENANG)).names).not.toContain('<html>')
  })
  it.each([['George Town', PENANG, 'Nasi Kandar Imigresen'], ['Johor Bahru', P(1.4655, 103.7578), 'Kopitiam Quan Jin'], ['Kuching', KUCHING, 'Min Huat Laksa & Kolo Mee']])('a post that names %s is understood by somebody who is there', async (town, p, shop) => {
    const { fillFromTikTok } = await import('../src/data/autofill')
    expect((await fillFromTikTok({ kind: 'video', caption: `📍 ${shop}` }, {} as never, [], p)).spot).not.toBeNull()
    // The same words, and the town as well, should not say less.
    expect((await fillFromTikTok({ kind: 'video', caption: `📍 ${shop}, ${town}` }, {} as never, [], p)).spot).not.toBeNull()
  })
  it.each([['George Town', PENANG], ['Kuching', KUCHING], ['Kota Kinabalu', P(5.9804, 116.0735)]])('a beach for somebody in %s is not one near Klang', async (_, p) => {
    const { venuesFor } = await import('../src/data/ideas')
    const { distance } = await import('../src/lib/geo')
    const got = await venuesFor('Beach picnic', p)
    expect(distance(got[0], p)).toBeLessThan(60_000)
  })
})
