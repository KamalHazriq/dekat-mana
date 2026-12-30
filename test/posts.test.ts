import { beforeAll, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fillFromTikTok } from '../src/data/autofill'
import { BackendError, type Backend, type Candidate, type TikTokInfo } from '../src/data/backend'
import { readLink } from '../src/data/posts'
import { areasIn } from '../src/lib/areas'
import { findLink } from '../src/lib/links'
import { readSharedLink } from '../src/lib/share'

/** All posts are made up. The names in them stand in the open directory, or nowhere. */
beforeAll(() => {
  const text = readFileSync(new URL('../public/places/klang-valley.txt', import.meta.url), 'utf8')
  vi.stubGlobal('fetch', async () => ({ ok: true, text: async () => text }))
})
const HOME = { lat: 3.0733, lng: 101.6067 }
const read = (caption: string, more: Partial<TikTokInfo> = {}, backend = {} as Backend) => fillFromTikTok({ kind: 'video', caption, ...more }, backend, [], HOME)
const names = (l: { name: string }[]) => l.map((x) => x.name)

describe('a name in an ordinary sentence', () => {
  it.each([
    'Finally tried Village Park Restaurant in Damansara Utama! The nasi lemak is so good #fyp',
    'makan dekat village park restaurant, damansara utama. ayam goreng dia padu',
    'Semalam pergi Village Park Restaurant, sambal dia lain macam',
    '𝗛𝗶𝗱𝗱𝗲𝗻 𝗴𝗲𝗺 📍 𝗩𝗶𝗹𝗹𝗮𝗴𝗲 𝗣𝗮𝗿𝗸 𝗥𝗲𝘀𝘁𝗮𝘂𝗿𝗮𝗻𝘁, 𝗗𝗮𝗺𝗮𝗻𝘀𝗮𝗿𝗮',
  ])('is found, with its spot: %s', async (caption) => {
    expect(await read(caption)).toMatchObject({ name: 'Village Park Restaurant', sure: true, clear: true, several: [], spot: { name: 'Village Park Restaurant' } })
  })
  it('is found on the screen and in speech too', async () => {
    expect(await read('best thing I ate this week', { onScreen: ['5/5', 'Village Park Restaurant'] })).toMatchObject({ name: 'Village Park Restaurant', clear: true })
    expect((await read('#viral', { spoken: 'okay hari ni kita pergi village park restaurant dekat damansara utama nak cuba nasi lemak dia' })).name).toBe('Village Park Restaurant')
  })
  it('is offered or filled in when no list of shops has it, and never put on the list', async () => {
    const shop = await read('Finally tried Warung Zzorbi Lutan in Cheras! so good')
    expect(shop).toMatchObject({ name: 'Warung Zzorbi Lutan', sure: false, clear: false })
    const bare = await read('We went to Zzorbi Lutan and ordered the laksa')
    expect([bare.name, names(bare.others)]).toEqual(['', ['Zzorbi Lutan']])
  })
  it('is not the shop next door, nor the one it is better than', async () => {
    expect((await read('Kedai baru sebelah Village Park Restaurant! 📍Warung Zzorbi Lutan, Cheras')).name).toBe('Warung Zzorbi Lutan')
    expect((await read('better than Village Park Restaurant! finally tried Warung Zzorbi Lutan in Cheras')).name).toBe('Warung Zzorbi Lutan')
  })
  it.each([
    'Resepi nasi lemak mudah, simpan dulu', 'what i ate today: fried chicken, nasi lemak and ramen', 'happy birthday sayang, love you always', 'We are hiring! Barista at Bangsar. DM',
    'Lokasi: sebelah Petronas', 'Location: link in bio', '📍Bangsar, Kuala Lumpur\nweekend walk', '📍No 5, Jalan SS 21/37, Damansara Utama', 'jom pergi Pavilion shopping',
  ])('is not made of ordinary words: %s', async (caption) => {
    expect(await read(caption)).toMatchObject({ name: '', clear: false, several: [] })
  })
})

describe('a name after a pin, a label or an @', () => {
  it('keeps its branch', async () => {
    expect((await read('📍 Boost Juice @ The Starling\n📌 Jalan Kenari 5, Petaling Jaya')).name).toBe('Boost Juice @ The Starling')
  })
  it('is not the start of another word', async () => {
    const got = await read('Location: Kek, Belon dan Bunga Zz')
    expect(got.spot?.name ?? '').not.toMatch(/kekal/i)
  })
  it('is read whole from a handle with dots, and not from the friend who came along', async () => {
    expect((await read('ayam at @village.park.restaurant is so good')).name).toBe('Village Park Restaurant')
    expect((await read('lunch date with @siti.zz today')).name).toBe('')
  })
})

describe('whether it may go on the list by itself', () => {
  it('not when a shop has branches and the post does not say which', async () => {
    const got = await read('lunch at ZUS Coffee')
    expect(got).toMatchObject({ name: 'ZUS Coffee', clear: false })
  })
  it('not when the post is about somewhere else', async () => {
    expect(await read('Breakfast at Village Park Restaurant in Penang')).toMatchObject({ name: 'Village Park Restaurant', clear: false, spot: null })
    expect((await read('📍Village Park Restaurant, Rawang')).clear).toBe(false)
  })
  it('not for a trip, a list, or two places in one post', async () => {
    for (const t of ['3 hari 2 malam, singgah Village Park Restaurant', 'Top 5 cafes! first one: Village Park Restaurant', 'sunset at KL Tower then dinner at Bijan']) expect((await read(t)).clear, t).toBe(false)
  })
  it('only takes an answer from the map when it has the same name', async () => {
    const at = (name: string): Backend => ({ lookup: async (): Promise<Candidate[]> => [{ name, address: 'Cheras', lat: 3.06, lng: 101.755, placeId: 'p', area: '', city: '', exact: true }] }) as unknown as Backend
    expect(await read('📍Warung Zzorbi Lutan, Cheras', {}, at('Warung Zzorbi Lutan'))).toMatchObject({ clear: true, spot: { placeId: 'p' } })
    expect(await read('📍Warung Zzorbi Lutan, Cheras', {}, at('Restoran Lain'))).toMatchObject({ clear: false, spot: null })
  })
})

describe('a building with shops in it', () => {
  /** A map that finds whatever it is asked for. */
  const all = { lookup: async (q: string): Promise<Candidate[]> => [{ name: q.split(',')[0], address: q, lat: 3.05, lng: 101.585, placeId: 'p', area: '', city: '', exact: true }] } as unknown as Backend
  const at = (caption: string, name: string, type: string) => read(caption, { place: { name, address: 'Subang Jaya, Selangor', type } }, all)
  it.each([
    ['Zzorbi Lutan sedap gila', 'Sunway Pyramid', 'Shopping Mall'], ['minum kopi petang', 'Zz Contoh Shopping Mall', 'Mall'], ['Makan di kedai baru', 'Universiti Zz Contoh', 'College'],
    ['ootd hari ini', 'Hotel Zz Contoh', 'Hotel'], ['tunggu tren', 'Stesen Zz Contoh', ''],
  ])('never goes on the list by itself: %s, in %s', async (caption, name, type) => {
    expect((await at(caption, name, type)).clear).toBe(false)
  })
  it('gives way to a shop that is named, and says where to look for it', async () => {
    expect(await at('Finally tried Warung Zzorbi Lutan! laksa padu', 'Zz Contoh Shopping Mall', 'Mall')).toMatchObject({ name: 'Warung Zzorbi Lutan', spot: { address: 'Warung Zzorbi Lutan, Zz Contoh Shopping Mall' } })
    expect(names((await at('Zzorbi Lutan sedap gila', 'Sunway Pyramid', 'Shopping Mall')).others)).toContain('Zzorbi Lutan')
  })
  it('is not a restaurant with such a word in its name', async () => {
    expect((await at('sedapnya', 'Zz Plaza Contoh', 'Restaurant')).clear).toBe(true)
  })
})

describe('a shop that is only named on the way', () => {
  const X = 'Village Park Restaurant, Damansara Utama'
  it.each([
    `We went to ${X} but it was full, so we ate next door`, `Ex chef from ${X} opened his own stall`, `5 minutes from ${X}. Finally opened my own cafe`,
    `parking dekat ${X} lepas tu jalan kaki ke kedai ni`, `Jangan pergi ${X}! Kena tipu`, 'Nak pergi Village Park Restaurant tapi tutup, singgah sini je', `Otw ke ${X} terjumpa kedai ni`,
    `Meet at ${X} then follow the van`, `Tukang masak lama ${X} kini berniaga sendiri`, `I used to work at ${X}, now I sell laksa from home`, `Kerja kosong di ${X}`, `laksa at ${X} gave me food poisoning`,
    `Lokasi: belakang ${X}`, `Not going to Village Park Restaurant again. Damansara Utama`, '5 minutes from @village.park.restaurant',
  ])('does not go on the list by itself: %s', async (caption) => {
    expect((await read(caption)).clear).toBe(false)
  })
  it.each([`nasi lemak from ${X} is so good`, `Jangan lupa singgah ${X}`, `Tak tipu, sedap gila! Makan dekat ${X}`, `Finally tried ${X}. Closed on Mondays`, `Bawa family makan kat ${X}`])('but one that was eaten at does: %s', async (caption) => {
    expect((await read(caption)).clear).toBe(true)
  })
})

describe('a post that lists places', () => {
  const LIST = ['Village Park Restaurant', 'Warung Zzorbi Lutan', 'Restoran Zzab Kari']
  it.each([
    ['numbers', `3 tempat makan wajib pergi!\n1. ${LIST[0]}\n2. ${LIST[1]}\n3. ${LIST[2]}\n#fyp`],
    ['numbers with areas', `${LIST[0]} dan lagi:\n1. ${LIST[0]}, Damansara Utama\n2. ${LIST[1]}, Cheras\n3. ${LIST[2]}, Klang`],
    ['keycaps on one line', `3 cafe wajib try 1️⃣ ${LIST[0]} 2️⃣ ${LIST[1]} 3️⃣ ${LIST[2]}`],
    ['bullets and prices', `Food crawl PJ\n✅ ${LIST[0]} (RM12)\n✅ ${LIST[1]} (RM8)\n✅ ${LIST[2]} (RM30)`],
    ['pins', `Tempat makan best\n📍${LIST[0]}, Damansara Utama\n📍${LIST[1]}, Cheras\n📍${LIST[2]}`],
    ['commas', `Top 3 kedai: ${LIST.join(', ')}`],
  ])('gives them in order, with what is known of where: %s', async (_how, caption) => {
    const got = await read(caption)
    expect(names(got.several)).toEqual(LIST)
    expect(got.several[0].spot?.name).toBe('Village Park Restaurant')
    expect(got.several[1].spot).toBeNull()
    expect(got).toMatchObject({ name: '', clear: false })
  })
  it.each([
    'Menu kami:\n1. Roti canai RM5\n2. Tiramisu RM7\n3. Croissant RM9', 'Tips jimat:\n1. Buat senarai\n2. Beli waktu malam\n3. Bandingkan harga', 'Day 1 - pantai\nDay 2 - pasar\nDay 3 - balik',
    'My week:\n- Gym\n- Work\n- Sleep', 'How to get there: 1. Take LRT 2. Walk to exit B 3. Turn left', 'Skincare I use:\n1. Cetaphil\n2. The Ordinary\n3. Laneige',
  ])('is not a list of dishes, tips or days: %s', async (caption) => {
    expect(await read(caption)).toMatchObject({ several: [], name: '', clear: false })
  })
})

describe('areas in a text', () => {
  it('are found in words and hashtags, the longer name first', () => {
    expect(areasIn('kat Pavilion Bukit Jalil, KL #cafecheras #klfoodie').map((a) => a.name)).toEqual(['Pavilion Bukit Jalil', 'Kuala Lumpur', 'Cheras'])
  })
})

describe('reading a link', () => {
  const info: TikTokInfo = { kind: 'video', caption: '📍Village Park Restaurant, Damansara Utama' }
  const fails = (code: string, message: string) => async () => { throw new BackendError(code, message, false) }
  const go = (link: string, backend: Partial<Backend>) => readLink(`look ${link}`, backend as Backend, [], HOME)
  const TT = 'https://vt.tiktok.com/ZSabc12/', YT = 'https://youtube.com/shorts/abcDEF12345', IG = 'https://www.instagram.com/reel/Cabc123/', MAP = 'https://maps.app.goo.gl/abcDEF123'
  it('reads TikTok and YouTube the same way', async () => {
    expect(await go(TT, { tiktok: async () => info })).toMatchObject({ site: 'tiktok', link: TT, info, filled: { name: 'Village Park Restaurant', clear: true } })
    expect(await go(YT, { tiktok: async () => info, youtube: async () => info })).toMatchObject({ site: 'youtube', filled: { name: 'Village Park Restaurant' } })
  })
  it('says why nothing came of it, and never throws', async () => {
    expect(await go(TT, {})).toMatchObject({ why: 'no sheet', filled: null })
    expect(await go(MAP, {})).toMatchObject({ why: 'no sheet', filled: null })
    expect(await go(YT, { tiktok: async () => info })).toMatchObject({ why: 'old script' })
    expect(await go(YT, { tiktok: async () => info, youtube: fails('bad_request', 'Unknown action.') })).toMatchObject({ why: 'old script' })
    expect(await go(TT, { tiktok: fails('offline', 'x') })).toMatchObject({ why: 'no answer' })
    expect(await go(IG, { tiktok: async () => info })).toMatchObject({ site: 'instagram', link: IG, why: 'closed', filled: null })
    expect(await go(MAP, { expandMapsLink: fails('offline', 'x') })).toMatchObject({ site: 'maps', why: 'no answer' })
    expect(await readLink('no link here', {} as Backend, [], null)).toBeNull()
  })
  it('reads a map link, with its own point or by its name', async () => {
    const long = 'https://www.google.com/maps/place/Village+Park+Restaurant/@3.13,101.62,17z/data=!3m1!4b1!4m6!3m5!8m2!3d3.1377!4d101.6225'
    expect((await go(MAP, { expandMapsLink: async () => long }))?.filled).toMatchObject({ name: 'Village Park Restaurant', clear: true, category: 'food', spot: { lat: 3.1377, lng: 101.6225 }, several: [] })
    // Only the middle of the map that was on the screen.
    expect((await go('https://www.google.com/maps/place/Warung+Zz/@3.13,101.62,17z', {}))?.filled).toMatchObject({ name: 'Warung Zz', clear: false })
    // A name to search for, or the middle of the map, is not where the place is.
    for (const l of ['https://www.google.com/maps/place/Warung+Zz/@3.13,101.62,17z?q=Warung+Zz', 'https://www.google.com/maps/place/Warung+Zz/?ll=3.13,101.62']) expect((await go(l, {}))?.filled, l).toMatchObject({ name: 'Warung Zz', clear: false })
    // A shop the directory knows goes where the directory has it, and is asked about when the map stood somewhere else.
    const middle = (at: string) => go(`https://www.google.com/maps/place/Village+Park+Restaurant/@${at},17z`, {})
    expect((await middle('3.0500,101.7000'))?.filled?.clear).toBe(false)
    const near = (await middle('3.1385,101.6230'))?.filled
    expect(near?.clear).toBe(true)
    expect(near?.spot?.lat).not.toBe(3.1385)
    expect(near?.spot?.lat).toBeCloseTo(3.1377, 2)
  })
  it('knows the links of all four, also from the share menu', () => {
    expect([TT, YT, IG, MAP].map((l) => findLink(`(${l}).`))).toEqual([['tiktok', TT], ['youtube', YT], ['instagram', IG], ['maps', MAP]].map(([site, link]) => ({ site, link })))
    expect(readSharedLink(`#add=${encodeURIComponent(YT)}`, '')).toBe(YT)
    expect(readSharedLink('', `?text=${encodeURIComponent(`Look at this ${IG}`)}`)).toBe(IG)
  })
})
