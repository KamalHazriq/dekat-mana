import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bridge } from '../src/data/bridge'
import { findLink } from '../src/lib/links'
import { loadBridge } from './fakeGoogle'

const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'visited', 'source_link', 'source_tabs', 'hidden']
const fresh = () => [[...HEAD], ['fo-00000001', 'Senja Grill', 'food', 3.1, 101.7, false, '', 'App', '']]
const ROW = { id: 'fo-abcdef12', name: 'Roti Laju', category: 'food', lat: 3.15, lng: 101.71 }

const SAVED = 'Saved. Dekat reads it when you open it.'
const WAITING = 'That link is already waiting.'
const UNKNOWN = 'Dekat does not know this kind of link.'
const REFUSED = 'This address does not work any more. In Dekat, open Settings, then Share from other apps.'
const TIKTOK = 'https://vt.tiktok.com/ZSabc12/'
const YOUTUBE = 'https://www.youtube.com/watch?v=abc_DEF-123'

let b: ReturnType<typeof loadBridge>
let key: string
const share = (link: string, k = key) => b.get(`drop=${k}&link=${link}`)
const drops = () => b.call('sync').data.drops as { id: string; link: string; at: string }[]
const links = () => drops().map((d) => d.link)
beforeEach(() => {
  b = loadBridge(fresh())
  key = b.call('dropkey').data?.key
})

describe('the key for sharing', () => {
  it('is long, stays the same, and can be replaced', () => {
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(key).not.toBe(b.key)
    expect(b.call('dropkey').data).toEqual({ key })
    const next = b.call('dropkey', { fresh: true }).data.key
    expect(next).not.toBe(key)
    expect(share(TIKTOK)).toBe(REFUSED)
    expect(share(TIKTOK, next)).toBe(SAVED)
  })
  it('is only given to the owner', () => {
    const friend = b.call('invite', { name: 'Mira', me: 'Danial' }).data.key
    expect(b.call('dropkey', {}, friend)).toMatchObject({ ok: false, error: 'not_allowed' })
    expect(b.call('dropkey', { fresh: true }, friend).ok).toBe(false)
    expect(b.call('dropkey').data.key).toBe(key)
  })
  it('opens nothing else', () => {
    share(TIKTOK)
    for (const action of ['list', 'sync', 'add', 'update', 'remove', 'link', 'many', 'dropped', 'dropkey', 'lookup', 'tiktok', 'youtube', 'mapslink', 'trending', 'hours', 'people', 'invite', 'uninvite']) {
      const r = b.call(action, { row: ROW, ids: ['x'], ops: [], url: TIKTOK }, key)
      expect(r, action).toMatchObject({ ok: false, error: 'bad_key' })
      expect(r.data).toBeUndefined()
    }
  })
  it('is the only one an address takes', () => {
    const friend = b.call('invite', { name: 'Mira', me: 'Danial' }).data.key
    for (const k of [b.key, friend, '', 'wrong', `${key}0`, key.slice(1), 'undefined', 'null']) expect(share(TIKTOK, k), k.length + ' letters').toBe(REFUSED)
    expect(links()).toEqual([])
  })
  it('does not exist before it is asked for', () => {
    const other = loadBridge(fresh())
    for (const k of ['', 'null', 'undefined', other.key]) expect(other.get(`drop=${k}&link=${TIKTOK}`)).toBe(REFUSED)
  })
  it('goes when every phone is disconnected, and the links that wait stay', () => {
    share(TIKTOK)
    // The window with the connect code needs Google's own screens, which come after the keys are changed.
    expect(() => b.run('resetKey')).toThrow()
    expect(share(YOUTUBE)).toBe(REFUSED)
    expect(b.call('sync', {}, b.props.get('KEY')).data.drops.map((d: { link: string }) => d.link)).toEqual([TIKTOK])
  })
})

describe('sharing a link', () => {
  it('answers as before without a key', () => {
    expect(JSON.parse(b.get(''))).toEqual({ ok: true, data: 'Dekat is running. Open the app to use it.' })
    expect(JSON.parse(b.get(`link=${TIKTOK}`)).ok).toBe(true)
    expect(() => b.run('doGet')).not.toThrow()
  })
  it('keeps it for the app, and says so in words the phone can show', () => {
    expect(share(TIKTOK)).toBe(SAVED)
    expect(b.google.answer).toBe('text')
    expect(drops()).toEqual([{ id: expect.stringMatching(/^[0-9a-f]{8}$/), link: TIKTOK, at: new Date().toISOString().slice(0, 10) }])
  })
  it('does not open the spreadsheet, and gives the lock back', () => {
    const before = b.google.opened
    for (const l of [TIKTOK, TIKTOK, 'nothing']) share(l)
    expect(b.google.opened).toBe(before)
    expect(b.google.locks).toBe(0)
    expect(b.grid).toHaveLength(2)
  })
  it('waits for a phone that is writing, and asks to try again when that takes too long', () => {
    b.google.busy = true
    expect(share(TIKTOK)).toBe('Dekat is busy. Share it again in a moment.')
    b.google.busy = false
    expect(share(TIKTOK)).toBe(SAVED)
  })
  it('keeps the same link once', () => {
    share(TIKTOK)
    expect(share(`${TIKTOK}?_r=1&_t=zzz`)).toBe(WAITING)
    expect(links()).toEqual([TIKTOK])
  })
  it.each([
    ['as it is', `${YOUTUBE}&t=10`, YOUTUBE],
    ['v not first', 'https://m.youtube.com/watch?app=desktop&v=abc_DEF-123&si=zz', 'https://m.youtube.com/watch?v=abc_DEF-123'],
    ['encoded', encodeURIComponent(`${YOUTUBE}&t=10`), YOUTUBE],
    ['in a text', encodeURIComponent(`Look at this ${TIKTOK}?_r=1 so good 🍜 100%`), TIKTOK],
    ['in a text with only its spaces encoded', `Look%20at%20this%20${TIKTOK}%20so%20good`, TIKTOK],
    ['in a text that was not encoded', `Look at this ${TIKTOK} so good`, TIKTOK],
    ['with a stray %', `100% ${encodeURIComponent(TIKTOK)}`, TIKTOK],
    ['with a full stop after it', 'https://www.tiktok.com/@some.one/video/123.', 'https://www.tiktok.com/@some.one/video/123'],
    ['http', 'http://WWW.TikTok.com/@a/photo/9#x', 'https://www.tiktok.com/@a/photo/9'],
    ['a short', 'https://youtube.com/shorts/abc_DEF-123?si=zzz', 'https://youtube.com/shorts/abc_DEF-123'],
    ['youtu.be', 'https://youtu.be/abc_DEF-123?si=zzz', 'https://youtu.be/abc_DEF-123'],
    ['Instagram', 'https://www.instagram.com/reel/Cx_1-a/?igsh=zzz&utm_source=x', 'https://www.instagram.com/reel/Cx_1-a/'],
    ['Instagram with a name', 'https://instagram.com/some.one/p/Cx1/', 'https://instagram.com/some.one/p/Cx1/'],
    ['a short Maps link', encodeURIComponent('Kedai Contoh\nhttps://maps.app.goo.gl/AbC123?g_st=ic'), 'https://maps.app.goo.gl/AbC123'],
    ['an old short Maps link', 'https://goo.gl/maps/AbC123', 'https://goo.gl/maps/AbC123'],
    ['a long Maps link', 'https://www.google.com/maps/place/Kedai+Contoh/@3.1,101.7,17z/data=!3d3.1!4d101.7?entry=ttu&g_ep=zz', 'https://www.google.com/maps/place/Kedai+Contoh/@3.1,101.7,17z/data=!3d3.1!4d101.7'],
    ['a Maps search', 'https://maps.google.com/?q=Kedai%20Contoh&ftid=0x1:0x2&utm_source=x', 'https://maps.google.com/?q=Kedai%20Contoh&ftid=0x1:0x2'],
    ['a Maps link with a line below it', 'Kedai%0Ahttps://www.google.com/maps?cid=123%0AOpen%20now', 'https://www.google.com/maps?cid=123'],
    ['a Maps link of another country', encodeURIComponent('https://www.google.com.my/maps?cid=123'), 'https://www.google.com.my/maps?cid=123'],
    ['a Maps name in other letters', encodeURIComponent('https://www.google.com/maps/place/茶室/'), 'https://www.google.com/maps/place/%E8%8C%B6%E5%AE%A4/'],
    ['a link with "link=" and "drop=" inside', 'https://maps.google.com/?q=a&link=b&drop=c', 'https://maps.google.com/?q=a&link=b&drop=c'],
  ])('reads a link: %s', (_, sent, kept) => {
    expect(share(sent)).toBe(SAVED)
    expect(links()).toEqual([kept])
    // The app knows the same link by the same rules, or it would wait for nothing.
    expect(findLink(kept)?.link).toBe(kept)
  })
  it.each([
    '', 'hello', '%', '%E0%A4%A', 'https://example.com/a', 'https://nottiktok.com/x', 'https://tiktok.com.evil.example/x', 'https://tiktok.com@evil.example/x',
    'https://www.tiktok.com/', 'https://www.youtube.com/', 'https://www.youtube.com/watch?t=10', 'https://youtu.be/', 'https://www.instagram.com/some.one/',
    'https://maps.google.evil.example/x', 'https://www.google.com/search?q=maps', 'https://www.google.com/mapsx', 'https://www.google.xyz/maps/place/X', 'https://maps.google.zip/?q=X', 'https://google.co.example/maps/place/X', 'javascript:alert(1)', '=IMPORTXML(1)', 'ftp://www.tiktok.com/x',
  ])('does not take %j', (sent) => {
    expect(share(sent)).toBe(UNKNOWN)
    expect(links()).toEqual([])
  })
  it('says so when it is given no link at all', () => {
    expect(b.get(`drop=${key}`)).toBe(UNKNOWN)
  })
  it('never cuts a long link, which would then open something else', () => {
    expect(share(`https://www.google.com/maps/place/${'a'.repeat(300)}`)).toBe('That link is too long. Paste it into Dekat instead.')
    expect(share(`https://www.tiktok.com/@a/video/1?x=${'a'.repeat(5000)}`)).toBe(SAVED)
    expect(links()).toEqual(['https://www.tiktok.com/@a/video/1'])
  })
  it('stops at 40', () => {
    for (let i = 0; i < 40; i++) expect(share(`https://vt.tiktok.com/ZS${i}/`)).toBe(SAVED)
    expect(share(TIKTOK)).toBe('40 links are waiting. Open Dekat first.')
    expect(share('https://vt.tiktok.com/ZS7/')).toBe(WAITING)
    expect(drops()).toHaveLength(40)
    expect(new Set(drops().map((d) => d.id)).size).toBe(40)
  })
  it('stops sooner when long links fill the room Google gives', () => {
    let said = ''
    let n = 0
    for (; n < 40; n++) {
      said = share(encodeURIComponent(`https://www.google.com/maps/place/${n}${'茶'.repeat(28)}/`))
      if (said !== SAVED) break
    }
    expect(n).toBeGreaterThan(20)
    expect(said).toBe(`${n} links are waiting. Open Dekat first.`)
    expect(b.props.get('DROPS')!.length).toBeLessThanOrEqual(9000)
    expect(drops()).toHaveLength(n)
  })
  it('starts again when what was kept cannot be read', () => {
    for (const bad of ['{', 'null', '{}', '[null,1,{"id":"x"}]']) {
      b.props.set('DROPS', bad)
      expect(drops(), bad).toEqual([])
      expect(share(TIKTOK)).toBe(SAVED)
      expect(links()).toEqual([TIKTOK])
    }
  })
  it('never repeats the link or a fault of its own', () => {
    b.props.set('SHEET', 'gone')
    expect(share(TIKTOK)).toBe(SAVED)
    for (const said of [share(TIKTOK), share('https://example.com/secret'), share(TIKTOK, 'x')]) expect(said).not.toMatch(/http|secret|tiktok\.com|Error/)
  })
})

describe('the links that wait', () => {
  let id: string
  beforeEach(() => {
    share(TIKTOK)
    id = drops()[0].id
  })
  const names = () => b.grid.slice(1).map((r) => r[1])

  it('are not shown to a friend, not even that there are none', () => {
    const friend = b.call('invite', { name: 'Mira', me: 'Danial' }).data.key
    expect(b.call('sync', {}, friend).data).not.toHaveProperty('drops')
    expect(b.call('list', {}, friend).ok).toBe(true)
  })
  it('bring several places, and go when the app says so, also when it says so twice', () => {
    expect(b.call('add', { row: ROW, drop: id }).data).toEqual({ id: ROW.id })
    expect(b.call('add', { row: { ...ROW, id: 'fo-abcdef13', name: 'Mee Contoh' }, drop: id }).data.already).toBeUndefined()
    expect(links()).toEqual([TIKTOK])
    share(YOUTUBE)
    for (let i = 0; i < 2; i++) expect(b.call('dropped', { ids: [id] }).ok).toBe(true)
    expect(links()).toEqual([YOUTUBE])
    expect(names()).toEqual(['Senja Grill', 'Roti Laju', 'Mee Contoh'])
  })
  it('add nothing when another phone has dealt with them', () => {
    b.call('dropped', { ids: [id] })
    expect(b.call('add', { row: ROW, drop: id }).data).toEqual({ id: ROW.id, already: true })
    expect(names()).toEqual(['Senja Grill'])
    // One added by hand has nothing to do with a link.
    b.call('add', { row: ROW })
    expect(names()).toEqual(['Senja Grill', 'Roti Laju'])
  })
  it('do not bring back a place that was taken off, but a person who adds it again does', () => {
    b.call('add', { row: ROW, drop: id })
    b.call('update', { ids: [ROW.id], patch: { hidden: true } })
    b.call('dropped', { ids: [id] })
    expect(b.call('add', { row: ROW, drop: id }).data.already).toBe(true)
    expect(b.grid[2][HEAD.indexOf('hidden')]).toBe(true)
    expect(b.call('add', { row: ROW }).data.already).toBe(true)
    expect(b.grid[2][HEAD.indexOf('hidden')]).toBe('')
  })
  it('work the same in a batch, and when the batch is sent again', () => {
    const ops = [
      { action: 'add', row: ROW, drop: id },
      { action: 'add', row: { ...ROW, id: 'fo-abcdef13', name: 'Mee Contoh' }, drop: id },
      { action: 'dropped', ids: [id] },
      { action: 'add', row: { ...ROW, id: 'fo-abcdef14', name: 'Too Late' }, drop: id },
    ]
    for (let i = 0; i < 2; i++) expect(b.call('many', { ops }).data).toEqual({ said: ['', '', '', ''] })
    expect(names()).toEqual(['Senja Grill', 'Roti Laju', 'Mee Contoh'])
    expect(links()).toEqual([])
  })
  it('two phones with the same link add its place once', () => {
    const phone = (row: string) => [{ action: 'add', row: { ...ROW, id: row }, drop: id }, { action: 'dropped', ids: [id] }]
    b.call('many', { ops: phone('fo-aaaaaaaa') })
    b.call('many', { ops: phone('fo-bbbbbbbb') })
    expect(names()).toEqual(['Senja Grill', 'Roti Laju'])
  })
  it('are the owner’s to deal with', () => {
    const friend = b.call('invite', { name: 'Mira', me: 'Danial' }).data.key
    expect(b.call('add', { row: ROW, drop: id }, friend).error).toBe('not_allowed')
    expect(b.call('dropped', { ids: [id] }, friend).error).toBe('not_allowed')
    for (const op of [{ action: 'add', row: ROW, drop: id }, { action: 'dropped', ids: [id] }]) expect(b.call('many', { ops: [op] }, friend).ok).toBe(false)
    expect(names()).toEqual(['Senja Grill'])
    expect(links()).toEqual([TIKTOK])
    expect(b.call('add', { row: ROW }, friend).ok).toBe(true)
  })
  it('survive a request that makes no sense', () => {
    for (const ids of [undefined, null, [], ['nope'], [null], [{}]]) expect(b.call('dropped', { ids }).ok).toBe(true)
    expect(links()).toEqual([TIKTOK])
    expect(b.call('add', { row: ROW, drop: { id } }).data.already).toBe(true)
  })
})

describe('reading a YouTube link', () => {
  const V = 'abc_DEF-123'
  const oembed = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${V}`)}`
  const page = `https://www.youtube.com/watch?v=${V}`
  const about = { code: 200, body: JSON.stringify({ title: ' 3 kedai contoh ', author_name: 'Contoh Makan', thumbnail_url: 'https://evil.example/x.jpg' }) }
  const words = 'Kedai "Satu" \\ Klang\nKedai Dua & anak'
  const html = { code: 200, body: `<html><script>var ytInitialPlayerResponse = {"videoDetails":{"videoId":"${V}","shortDescription":${JSON.stringify(words)},"x":1}};</script>` }
  const read = (web: Record<string, { code: number; body?: string; to?: string }>, url = YOUTUBE) => {
    const w = loadBridge(fresh(), { web })
    return { w, got: w.call('youtube', { url }) }
  }
  const whole = { kind: 'video', id: V, caption: `3 kedai contoh\n${words}`, author: 'Contoh Makan', place: null, onScreen: [], spoken: '', handles: [], cover: `https://i.ytimg.com/vi/${V}/hqdefault.jpg` }

  it.each([[YOUTUBE], [`https://m.youtube.com/watch?app=x&v=${V}&t=1`], [`https://youtu.be/${V}?si=z`], [`https://youtube.com/shorts/${V}`], [`https://www.youtube.com/live/${V}?feature=share`]])('gives the title, the words under it and who made it: %s', (url) => {
    const { w, got } = read({ [oembed]: about, [page]: html }, url)
    expect(got.data).toEqual(whole)
    expect(w.fetched).toEqual([oembed, page])
  })
  it('has the same fields as a TikTok', () => {
    const { w, got } = read({ [oembed]: about, [page]: html })
    const tiktok = 'https://www.tiktok.com/@x/video/1'
    expect(Object.keys(got.data).sort()).toEqual(Object.keys(loadBridge(fresh(), { web: { [tiktok]: { code: 200, body: '' } } }).call('tiktok', { url: tiktok }).data).sort())
    expect(w.call('youtube', { url: YOUTUBE }, w.call('invite', { name: 'Mira', me: 'Danial' }).data.key).data).toEqual(whole)
  })
  it.each([
    ['is missing', { code: 404 }], ['asks for consent', { code: 302, to: `https://consent.youtube.com/m?continue=${encodeURIComponent(page)}` }],
    ['sends somewhere else', { code: 302, to: 'https://evil.example/' }], ['is broken', { code: 200, body: '"shortDescription":"\\u12"' }], ['has no words', { code: 200, body: '"shortDescription":""' }],
  ])('works with the title alone when the page %s', (_, answer) => {
    const { w, got } = read({ [oembed]: about, [page]: answer })
    expect(got.data).toEqual({ ...whole, caption: '3 kedai contoh' })
    expect(w.fetched).toHaveLength(2)
  })
  it.each([['private', { code: 401, body: 'Unauthorized' }], ['not JSON', { code: 200, body: '<html>' }], ['null', { code: 200, body: 'null' }]])('comes back empty for one that is %s', (_, answer) => {
    expect(read({ [oembed]: answer }).got.data).toEqual({ ...whole, caption: '', author: '', cover: '' })
  })
  it('takes out letters that cannot be seen or turn a line around, and never cuts one in half', () => {
    const say = (title: string, below = '') => read({ [oembed]: { code: 200, body: JSON.stringify({ title, author_name: title }) }, [page]: { code: 200, body: `"shortDescription":${JSON.stringify(below)}` } }).got.data
    expect(say('\u202eKe\u0000dai\u200b \u2066Contoh\ufeff\u2069', 'Satu\r\n\u0007Dua')).toMatchObject({ caption: 'Kedai Contoh\nSatu\nDua', author: 'Kedai Contoh' })
    // Blank to look at, but letters to a computer: a place with no name to tap on.
    expect(say('📍 \u3164\u2800\u200b').caption).toBe('📍')
    expect(say('Kafé 茶室 👨‍👩‍👧 مطعم').caption).toBe('Kafé 茶室 👨‍👩‍👧 مطعم')
    const long = say(`a${'🍜'.repeat(3000)}`)
    expect(long.caption).toBe(`a${'🍜'.repeat(1099)}`)
    expect(long.author).toBe(`a${'🍜'.repeat(29)}`)
  })
  it('puts nothing that runs into the sheet', () => {
    const { w, got } = read({ [oembed]: { code: 200, body: JSON.stringify({ title: '=IMPORTXML("http://x")' }) }, [page]: { code: 200, body: '"shortDescription":"+1"' } })
    const [name, notes] = got.data.caption.split('\n')
    w.call('add', { row: { ...ROW, name, notes } })
    expect(w.formulas).toEqual([])
    expect(w.grid[2][1]).toBe('=IMPORTXML("http://x")')
  })
  it('fetches nothing for any other address', () => {
    for (const url of ['', TIKTOK, 'https://www.youtube.com/', 'https://evil.example/watch?v=abc', 'https://youtube.com.evil.example/watch?v=abc', 'https://www.youtube.com@evil.example/watch?v=a', 'https://evil.example/?u=https://youtu.be/abc', 'http://169.254.169.254/']) {
      const { w, got } = read({}, url)
      expect(got.error, url).toBe('bad_link')
      expect(w.fetched).toEqual([])
    }
  })
})

describe('from the app', () => {
  afterEach(() => vi.unstubAllGlobals())
  const url = 'https://script.google.com/macros/s/AAA/exec'
  const answer = (reply: object) => vi.stubGlobal('fetch', vi.fn(async (_: string, r: RequestInit) => new Response(JSON.stringify(b.raw(r.body as string) && reply))))

  it('gives the address a phone needs, and the script takes it', async () => {
    vi.stubGlobal('fetch', async (_: string, r: RequestInit) => new Response(JSON.stringify(b.raw(r.body as string))))
    const app = bridge({ url, key: b.key })
    const address = await app.dropAddress!()
    expect(address).toBe(`${url}?drop=${key}&link=`)
    expect(b.get(`${address.split('?')[1]}${YOUTUBE}`)).toBe(SAVED)
    expect((await app.sync!()).drops!.map((d) => d.link)).toEqual([YOUTUBE])
    expect(await app.dropAddress!(true)).not.toBe(address)
  })
  it('asks for the new script when the sheet has an old one', async () => {
    answer({ ok: false, error: 'bad_request', message: 'Unknown action.' })
    const app = bridge({ url, key: b.key })
    for (const asked of [app.dropAddress!(), app.youtube!(YOUTUBE)]) await expect(asked).rejects.toMatchObject({ message: 'The script in your sheet has to be updated first.', retry: false })
  })
})
