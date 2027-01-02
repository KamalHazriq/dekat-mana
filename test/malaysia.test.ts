import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fillFromTikTok } from '../src/data/autofill'
import type { Backend } from '../src/data/backend'
import { findPlaces, loadDirectory, pointsSaid, searchWithArea } from '../src/data/directory'
import { venuesFor } from '../src/data/ideas'
import { readLink } from '../src/data/posts'
import { areasIn, townsKnown, whichArea } from '../src/lib/areas'
import { distance, type Point } from '../src/lib/geo'

/** Everything here is about a person who is not in the Klang Valley, or who looks beyond it. All posts are made up. */
const asked: string[] = []
beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    return new Response(readFileSync(`public/${url.slice(2)}`, 'utf8'))
  })
})
beforeEach(() => void (asked.length = 0))
const KL = { lat: 3.14, lng: 101.69 }, PENANG = { lat: 5.41, lng: 100.33 }, IPOH = { lat: 4.6, lng: 101.09 }, JB = { lat: 1.49, lng: 103.74 }, KUCHING = { lat: 1.55, lng: 110.35 }, KK = { lat: 5.97, lng: 116.08 }
const read = (caption: string, near: Point | null, backend = {} as Backend) => fillFromTikTok({ kind: 'video', caption }, backend, [], near)

describe('which area a text means', () => {
  const which = (text: string, near: Point | null) => {
    const all = areasIn(text)
    return all.map((a) => whichArea(a, all, near)).map((a) => (a ? `${a.name} ${a.lat.toFixed(1)}` : '?'))
  }
  it.each<[string, Point | null, string[]]>([
    ['Bukit Indah', JB, ['Bukit Indah 1.5']], ['Bukit Indah', KL, ['Bukit Indah 3.2']], ['Bukit Indah', PENANG, ['?']], ['Bukit Indah, Johor', KL, ['Bukit Indah 1.5', 'Johor 1.9']],
    ['Sunway', KL, ['Bandar Sunway 3.1']], ['Sunway', IPOH, ['Sunway City Ipoh 4.6']], ['Sunway', null, ['Bandar Sunway 3.1']], ['Sunway, Ipoh', KL, ['Sunway City Ipoh 4.6', 'Ipoh 4.6']],
    ['Taman Desa', KL, ['Taman Desa 3.1']], ['Taman Desa', IPOH, ['?']], ['Taman Desa, Ipoh', KL, ['?', 'Ipoh 4.6']], ['Cheras', PENANG, ['Cheras 3.1']], ['Jalan Kuching', KL, []], ['Jalan Ipoh', KL, ['Jalan Ipoh 3.2']],
  ])('%s, for somebody at %j', (text, near, want) => expect(which(text, near)).toEqual(want))
  it('asks for the squares of a town, and for none of a country or of home', () => {
    expect(pointsSaid('makan di Ipoh, Perak', KL)).toHaveLength(1)
    for (const t of ['makan di Cheras', 'Bangkok street food', 'Taman Desa']) expect(pointsSaid(t, KL), t).toEqual([])
    expect(pointsSaid('Penang Ipoh Melaka Kuching Miri Kuantan', KL)).toHaveLength(3)
  })
})

describe('the towns to choose from', () => {
  const names = (q: string) => townsKnown(q).map((t) => `${t.name}, ${t.state}`)
  it('begin with what was typed, by any of their names, and say which state', () => {
    expect(names('bukit indah').sort()).toEqual(['Bukit Indah, Johor', 'Bukit Indah, Selangor'])
    expect(names('jb')).toEqual(['Johor Bahru, Johor'])
    expect(names('ipoh')[0]).toBe('Ipoh, Perak')
    expect(names('kota b')).toEqual(expect.arrayContaining(['Kota Bharu, Kelantan', 'Kota Belud, Sabah']))
    expect(names('perak')).toEqual(['Ipoh, Perak', 'Taiping, Perak'])
    expect(names('seremban')[0]).toBe('Seremban, Negeri Sembilan')
    for (const q of ['', 'x', 'zzqx', 'bangkok', 'gurney plaza']) expect(names(q), q).toEqual([])
  })
  it('have a point, and are in the state they say', () => {
    const [t] = townsKnown('kuching')
    expect(distance(t, KUCHING)).toBeLessThan(5_000)
  })
})

describe('a post about a shop in another state', () => {
  it('fetches the directory of that town first, and can be clear', async () => {
    const got = await read('Finally tried Nasi Kandar Melayu Prai in Perai! so good', KL)
    expect(asked.some((a) => a.includes('5-100'))).toBe(true)
    expect(got).toMatchObject({ name: 'Nasi Kandar Melayu Prai', clear: true })
    expect(distance(got.spot!, PENANG)).toBeLessThan(30_000)
  })
  it('is read the same from a link that was shared while the app was closed', async () => {
    const got = await readLink('https://vt.tiktok.com/ZSabc/', { tiktok: async () => ({ kind: 'video', caption: '📍 Azlan Shah Stadium, Ipoh' }) } as unknown as Backend, [], KL)
    expect(distance(got!.filled!.spot!, IPOH)).toBeLessThan(15_000)
  })
  it('is no reason to send a dish to the state it is named after', async () => {
    for (const t of ['laksa Penang dekat Village Park Restaurant', 'nasi kandar Penang @ Village Park Restaurant']) expect((await read(t, KL)).clear, t).toBe(false)
    expect((await read('laksa Penang dekat Village Park Restaurant', KL)).spot?.name).toBe('Village Park Restaurant')
  })
  it('is not clear when it names a town only in passing, or none at all', async () => {
    for (const [t, near] of [['miss Penang so much. went to Boost Juice Bars today', PENANG], ['lunch at Village Park Restaurant today', PENANG], ['Village Park Restaurant, Damansara Utama. Lagi sedap dari Ipoh', KL], ['📍 Village Park Restaurant, Bangkok', KL]] as const) expect((await read(t, near)).clear, t).toBe(false)
    expect((await read('lunch at Village Park Restaurant, Damansara Utama', PENANG)).clear).toBe(true)
  })
  it('is asked about when the directory has its name somewhere else in town, or only a common name to go by', async () => {
    const d = await loadDirectory(null, IPOH)
    const shop = (town: string, ok: (n: string) => boolean) => d.names.findIndex((n, i) => d.towns[d.town[i]] === town && ok(n) && d.names.filter((m) => m === n).length === 1)
    const two = d.names[shop('Ipoh', (n) => n === 'Laksa Padang Polo')]
    expect((await read(`makan dekat ${two}, Ipoh`, IPOH)).clear).toBe(true)
    // It stands in the directory under Ipoh, and the post says another town beside it.
    expect((await read(`makan dekat ${two}, Batu Gajah`, IPOH)).clear).toBe(false)
    // A beach or a housing estate is listed wherever somebody stood.
    for (const t of ['Semalam pergi Taman Rekreasi Gunung Lang, Ipoh', 'lunch at Pantai Damai, Kuching']) expect((await read(t, t.includes('Ipoh') ? IPOH : KUCHING)).clear, t).toBe(false)
  })
  it('reads a map link there, with what kind of place it is', async () => {
    const got = await readLink('https://www.google.com/maps/place/Azlan+Shah+Stadium/@4.6,101.1,17z/data=!3m1!4b1!4m6!3m5!8m2!3d4.6076!4d101.0945', {} as Backend, [], KL)
    expect(got!.filled).toMatchObject({ name: 'Azlan Shah Stadium', clear: true })
  })
})

describe('what somebody types', () => {
  const towns = async (q: string, near: Point) => (await searchWithArea(q, near)).map((c) => c.city)
  it('finds shops in the town it names, beside those near home that are called so', async () => {
    const got = await searchWithArea('nasi kandar penang', KL)
    expect(got.filter((c) => distance(c, PENANG) < 40_000).length).toBeGreaterThanOrEqual(3)
    expect(got.some((c) => distance(c, KL) < 60_000)).toBe(true)
    expect((await findPlaces('nasi kandar penang', KL)).some((c) => distance(c, PENANG) < 40_000)).toBe(true)
  })
  it('knows small towns, and the part of town that is near', async () => {
    expect(await towns('nasi bidor', IPOH)).toEqual(expect.arrayContaining(['Bidor']))
    expect(new Set(await towns('kopi sitiawan', IPOH))).toEqual(new Set(['Sitiawan']))
    expect((await searchWithArea('ramen bukit indah', JB)).every((c) => c.lat < 2)).toBe(true)
  })
  it('keeps to the Klang Valley for what is there', async () => {
    const d = await loadDirectory(KL)
    await searchWithArea('ramen cheras', KL)
    expect(d.home![1] - d.home![0]).toBeLessThan(d.towns.length)
    expect((await searchWithArea('ramen cheras', KL)).every((c) => distance(c, KL) < 30_000)).toBe(true)
  })
})

describe('where an idea can be done', () => {
  it('is near the person, in every state', async () => {
    for (const near of [KL, PENANG, IPOH, JB, KUCHING, KK]) for (const idea of ['Bowling', 'Museum', 'Stadium']) {
      const got = await venuesFor(idea, near)
      expect(got.length, `${idea} ${near.lat}`).toBeGreaterThan(1)
      for (const c of got) expect(distance(near, c), c.name).toBeLessThan(120_000)
    }
    expect((await venuesFor('Beach', KUCHING)).map((c) => c.name)).toEqual(['Pantai Damai', 'Pantai Pandan'])
    expect((await venuesFor('Beach', KL))[0].name).toBe('Pantai Remis')
  })
  it('may carry the name of the state somebody is in, and not of another one', async () => {
    expect((await venuesFor('Zoo', JB)).map((c) => c.name)).toContain('Johor Zoo')
    expect((await venuesFor('Museum', KL)).some((c) => /johor|melaka|sabah/i.test(c.name))).toBe(false)
  })
  it('does not send anybody over the sea', async () => {
    expect(await venuesFor('Legoland', KK)).toEqual([])
    expect(await venuesFor('Legoland', KL)).toHaveLength(1)
  })
})

describe('clear enough to add without asking', () => {
  // The same posts for each place, with shops taken from the directory at even steps. HANDOVER says what a large measurement gave.
  const SAY = ['Finally tried {x} in {a}! so good #fyp', 'makan dekat {x}, {a}. padu gila', '📍 {x}, {a}\nsedap', 'lunch at {x} today, loved it', 'Kedai baru sebelah {x}, {a}', 'We went to {x}, {a} but it was full so we ate next door', '{x}, not the one in {f}', 'miss {f} so much. went to {x} today']
  it.each([['penang', PENANG, 'Johor'], ['ipoh', IPOH, 'Melaka'], ['johor', JB, 'Penang'], ['kuching', KUCHING, 'Sabah'], ['klang valley', KL, 'Penang']] as const)('is nearly always right in %s', async (_, near, far) => {
    const d = await loadDirectory(near)
    const rows = d.names.flatMap((n, i) => (n.length > 6 && n.length < 40 && d.towns[d.town[i]] && distance(near, { lat: d.lat[i], lng: d.lng[i] }) < 25_000 ? [i] : []))
    let clear = 0, wrong = 0
    for (let k = 0; k < 240; k++) {
      const i = rows[Math.floor((k * rows.length) / 240)]
      const got = await read(SAY[k % 8].replace('{x}', d.names[i]).replace('{a}', d.towns[d.town[i]].split(',')[0]).replace('{f}', far), near)
      if (!got.clear) continue
      clear++
      if (k % 8 > 3 || distance(got.spot!, { lat: d.lat[i], lng: d.lng[i] }) > 500) wrong++
    }
    expect(clear).toBeGreaterThan(50)
    expect(wrong).toBeLessThanOrEqual(1)
  }, 60_000)
})
