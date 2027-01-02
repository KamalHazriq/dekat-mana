// audit.cjs [part] : what the audit of December 2026 found on the screen, each checked on its own, and the map when it is zoomed out.
// Parts: removed typing offline guess sheets first far full swipe photo offer letters lands discover stage. All places are made up. `far` uses the real map, so it needs a way to tiles.openfreemap.org.
const { chromium } = require('playwright'), fs = require('fs')
const S = __dirname + '/'
require('child_process').execFileSync('node', [S + 'many.cjs'])
let bad = 0, b
const say = (part) => (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `${part}: ${what}`, more) }
const HEAD = ['id', 'name', 'category', 'cuisine', 'lat', 'lng', 'geo_confidence', 'google_name', 'place_id', 'google_rating', 'google_reviews', 'visited', 'source_tabs']
const food = { category: 'food', cuisine: 'Malay', lat: 3.0755, lng: 101.6067, geo_confidence: 'high', visited: false }
const FEW = [
  { ...food, id: 'fo-00000001', name: 'Warung Satu', place_id: 'P1', google_name: 'Warung Satu', source_tabs: 'App' },
  { ...food, id: 'fo-00000002', name: 'Warung Satu Kafe', place_id: 'P1', google_name: 'Warung Satu', source_tabs: 'Foodies' },
  { ...food, id: 'fo-00000003', name: 'Warung Dua', place_id: 'P2', google_name: 'Warung Dua', google_rating: 4.1, google_reviews: 9, lat: 3.08, source_tabs: 'App' },
  { ...food, id: 'fo-00000004', name: 'Kedai Tiga', lat: 3.12, source_tabs: 'Foodies' },
  { ...food, id: 'fo-00000005', name: 'Kedai Empat', lat: 3.15, source_tabs: 'Foodies' },
]
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, LAPTOP = { viewport: { width: 1440, height: 860 } }
const open = async (shape, list, more = {}) => {
  const c = await b.newContext({ timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block', ...shape, ...more })
  c.setDefaultTimeout(20000)
  await require('./roads.cjs')(c)
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)))
  await p.goto('http://localhost:4173/')
  await p.locator('input[aria-label="List file"]').first().setInputFiles(list === 'many' ? S + 'out/many.json' : { name: 'few.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ dekat: 1, values: [HEAD, ...FEW.map((r) => HEAD.map((h) => r[h] ?? ''))] })) })
  // Not the sample places, which are there until the file has been read.
  await p.waitForFunction(()=>{const r=[...document.querySelectorAll('.sheet-body li [data-place]')];return r.length>0&&r.every(x=>!x.dataset.place.includes('-5a0000'))})
  await p.waitForTimeout(1200)
  return p
}
const ids = (p) => p.locator('.sheet-body li [data-place]').evaluateAll((r) => r.map((x) => x.dataset.place))

const parts = {
  async removed(ok) {
    const p = await open(PHONE, 'few')
    const off = async (name) => {
      await p.locator('.sheet-body li button', { hasText: name }).first().click()
      await p.getByRole('button', { name: 'Edit or remove' }).click()
      await p.getByRole('button', { name: 'Take it off the list' }).click()
      await p.getByRole('button', { name: /Tap again/ }).click()
      await p.waitForTimeout(700)
    }
    await off('Warung Satu')
    const left = await ids(p)
    ok('a place that was saved twice goes away as one', !left.includes('fo-00000001') && !left.includes('fo-00000002'), left.join(' '))
    const rated = async () => /4\.1/.test(await p.locator('.sheet-body li button', { hasText: 'Warung Dua' }).first().innerText())
    const before = await rated()
    await off('Warung Dua')
    await p.getByRole('button', { name: 'Undo' }).click()
    await p.waitForTimeout(600)
    ok('Undo brings its rating back too', before && await rated())
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  async typing(ok) {
    const p = await open(PHONE, 'few')
    const asked = []
    await p.context().route('https://nominatim.openstreetmap.org/**', (r) => { asked.push(new URL(r.request().url()).searchParams.get('q')); return r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }) })
    for (const w of ['zzqwar', 'zzqwarung', 'zzqwarung kecil']) { await p.getByRole('searchbox').fill(w); await p.waitForTimeout(1400) }
    ok('unfinished words are not sent to OpenStreetMap', !asked.length, asked.join(' | '))
    await p.context().close()
  },
  async offline(ok) {
    const p = await open(PHONE, 'few', { serviceWorkers: 'allow' })
    await p.evaluate(() => navigator.serviceWorker.ready)
    await p.waitForTimeout(1500)
    await p.reload()
    await p.waitForTimeout(4000)
    await p.context().setOffline(true)
    await p.reload()
    await p.waitForTimeout(2000)
    ok('the list opens with no signal', (await ids(p)).length > 2)
    ok('and so do the opening hours', await p.evaluate(() => fetch('./places/hours.txt').then((r) => r.ok, () => false)))
    await p.context().close()
  },
  async guess(ok) {
    const p = await open(PHONE, 'few')
    await p.context().route('https://routing.openstreetmap.de/**', (r) => r.abort())
    await p.getByRole('button', { name: 'Plan and share' }).click()
    await p.getByRole('button', { name: /^Plan a day out/ }).click()
    const d = p.getByRole('dialog')
    // The app ignores a tap that comes right after a form has closed, so that a double tap does nothing by accident.
    await p.waitForTimeout(900)
    for (const n of ['Kedai Tiga', 'Kedai Empat']) await d.locator('label', { hasText: n }).first().click()
    await d.getByRole('button', { name: /^Put 2/ }).click()
    await d.getByText(/Done around/).waitFor()
    const text = await d.innerText()
    ok('a day out says when its times are guesses', /guess|about \d+ min/i.test(text), text.match(/\d+ min drive/)?.[0])
    await p.context().close()
  },
  /** The owner's own words: "when I zoom out, it doesn't display the time of the other places around me, like a bit far." */
  async far(ok) {
    for (const [shape, what] of [[LAPTOP, 'laptop'], [PHONE, 'phone']]) {
      const p = await open(shape, 'many')
      const asked = []
      p.on('request', (r) => { if (r.url().includes('/table/')) asked.push(new URL(r.url()).pathname.split(';').length - 1) })
      const read = () => p.evaluate(() => {
        const m = window.dekatMap, box = m.getContainer().getBoundingClientRect(), me = [101.6067, 3.0733]
        const km = (g) => Math.hypot((g[0] - me[0]) * 111.2, (g[1] - me[1]) * 110.6)
        const seen = (layer) => [...new Map(m.queryRenderedFeatures({ layers: [layer] }).map((f) => { const q = m.project(f.geometry.coordinates); return [f.properties.id, { id: f.properties.id, tag: f.properties.tag, under: f.properties.under, km: km(f.geometry.coordinates), x: q.x, y: q.y }] })).values()].filter((t) => t.x > 0 && t.y > 0 && t.x < box.width && t.y < box.height)
        const tags = seen('tag'), ids = new Set(tags.map((t) => t.id)), up = (t) => t.y + (t.under ? 28 : -28)
        // A place with no tag has lost to one beside it, or to the dot that is the person. That one has to be nearer.
        const dot = m.project(me)
        // From its point to its far edge a tag is about 41 pixels tall. One that would touch the dot is left out, with the 2 pixels the map keeps around a tag.
        const onDot = (t) => Math.abs(t.x - dot.x) < 42 && (t.under ? t.y - 13 < dot.y && t.y + 43 > dot.y - 10 : t.y - 43 < dot.y + 10 && t.y > dot.y - 13)
        const without = seen('place').filter((t) => !ids.has(t.id) && t.tag && !onDot(t))
        const rivals = (t) => tags.filter((o) => Math.abs(o.x - t.x) < 102 && Math.abs(up(o) - up(t)) < 46)
        return { tags, wrong: without.filter((t) => rivals(t).length && rivals(t).every((o) => o.km > t.km + 0.01)).map((t) => `${t.tag} at ${Math.round(t.x - dot.x)},${Math.round(t.y - dot.y)} to ${rivals(t).map((o) => `${o.tag} at ${Math.round(o.x - dot.x)},${Math.round(o.y - dot.y)}`)}`), alone: without.filter((t) => !rivals(t).length).length, without: without.length }
      })
      await p.waitForTimeout(2500)
      // The closer view of a phone holds only about 5.6 km to either side.
      for (const [zoom, away] of [[11.4, 4], [10, 8]]) {
        asked.length = 0
        await p.evaluate((z) => window.dekatMap.jumpTo({ center: [101.6067, 3.0733], zoom: z }), zoom)
        await p.waitForTimeout(3500)
        const r = await read(), far = r.tags.filter((t) => t.km > away), note = `${r.tags.length} tags, ${far.length} of them farther than ${away} km: ${far.slice(0, 5).map((t) => t.tag).join(', ')}`
        ok(`${what}, zoom ${zoom}: far places have a tag`, far.length >= 3, note)
        ok(`${what}, zoom ${zoom}: every tag says minutes`, r.tags.length > 0 && r.tags.every((t) => /min|h/.test(t.tag)), r.tags.filter((t) => !/min|h/.test(t.tag)).map((t) => t.tag).join(', '))
        ok(`${what}, zoom ${zoom}: the nearer one wins`, !r.wrong.length, `${r.wrong.length} lost to one farther away ${r.wrong.slice(0, 4).join('; ')}, ${r.alone} of ${r.without} have no tag and nothing beside them`)
        // "9.4 km" and "20 min" are not equally wide, so an answer can make room for a tag that was not there. The app may ask about that one too.
        ok(`${what}, zoom ${zoom}: one question to the road service, and one more for a few late tags at most`, asked.length <= 2 && asked.slice(0, 1).every((n) => n <= 40) && asked.slice(1).every((n) => n <= 3), asked.join(' and '))
      }
      asked.length = 0
      await p.evaluate(() => window.dekatMap.panBy([2, 0], { duration: 0 }))
      await p.waitForTimeout(2500)
      ok(`${what}: the same view again asks nothing`, asked.length <= 1 && asked.every((n) => n < 10), asked.join(' and '))
      ok(`${what}: no errors`, !p.errs.length, p.errs[0])
      await p.screenshot({ path: `${S}out/far-${what}.png` })
      await p.context().close()
    }
    // With no answer from the road service nothing on the map may look worked out.
    const c = await open(LAPTOP, 'few')
    await c.context().route('https://routing.openstreetmap.de/**', (r) => r.abort())
    await c.evaluate(() => localStorage.removeItem('dekat.drives'))
    await c.reload()
    await c.waitForTimeout(4500)
    const said = await c.evaluate(() => { window.dekatMap.jumpTo({ center: [101.6067, 3.1], zoom: 11 }); return new Promise((done) => setTimeout(() => done(window.dekatMap.queryRenderedFeatures({ layers: ['tag'] }).map((f) => [f.properties.name, f.properties.tag])), 2500)) })
    ok('a drive nobody worked out is not given in minutes', said.length > 0 && said.filter(([n]) => /Tiga|Empat/.test(n)).every(([, t]) => /km/.test(t) || /about|~/.test(t)), said.map((x) => x.join(' ')).join(', '))
    await c.context().close()
  },
  /** Moving to another sheet is asked about first, and nothing goes to it before a yes. */
  async sheets(ok) {
    const c = await b.newContext({ ...PHONE, timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block' })
    c.setDefaultTimeout(20000)
    await require('./roads.cjs')(c)
    const heard = { ONE: [], TWO: [] }
    let away = false
    await c.route('https://script.google.com/**', async (r) => {
      const who = r.request().url().includes('/ONE/') ? 'ONE' : 'TWO', m = r.request().postDataJSON()
      if (who === 'ONE' && away) return r.abort()
      heard[who].push(m.action)
      const data = m.action === 'sync' ? { rows: [HEAD, ...FEW.map((x) => HEAD.map((h) => x[h] ?? ''))], fresh: [], tabs: {}, who: '', owner: '' } : m.action === 'many' ? { said: m.ops.map(() => '') } : {}
      return r.fulfill({ json: { ok: true, data }, headers: { 'access-control-allow-origin': '*' } })
    })
    const link = (id, k, o) => '#connect=dekat:' + Buffer.from(JSON.stringify({ u: `https://script.google.com/macros/s/${id}/exec`, k: k.repeat(64), ...(o ? { o } : {}) })).toString('base64url')
    const p = await c.newPage()
    const go = async (hash) => { await p.goto('about:blank'); await p.goto('http://localhost:4173/' + hash); await p.waitForTimeout(2200) }
    const on = () => p.evaluate(() => (JSON.parse(localStorage.getItem('dekat.connection') ?? 'null')?.url ?? '').split('/s/')[1]?.split('/')[0])
    const ask = p.getByRole('dialog', { name: 'Change to another sheet?' })
    await go(link('ONE', 'a'))
    ok('the first sheet connects without a question', await ask.count() === 0 && await on() === 'ONE')
    await p.keyboard.press('Escape')
    away = true
    await p.locator('.sheet-body li button', { hasText: 'Kedai Tiga' }).first().click()
    await p.getByRole('button', { name: 'I’ve been' }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
    await p.waitForTimeout(900)
    await go(link('TWO', 'b'))
    ok('another sheet is asked about', await ask.count() === 1)
    ok('with what has not been sent', /1 change/.test(await ask.innerText().catch(() => '')))
    ok('nothing has gone to it, and the first is still connected', !heard.TWO.length && await on() === 'ONE', heard.TWO.join())
    await p.keyboard.press('Escape')
    await p.waitForTimeout(800)
    ok('closing the question stays', !heard.TWO.length && await on() === 'ONE')
    // In a tab that is already open.
    await p.evaluate((h) => { location.hash = h }, link('TWO', 'b'))
    await ask.waitFor()
    await ask.getByRole('button', { name: 'Keep my sheet' }).click()
    await p.waitForTimeout(800)
    ok('and so does Keep my sheet', !heard.TWO.length && await on() === 'ONE')
    away = false
    const before = heard.ONE.length
    await go('')
    ok('the change went to the first sheet', heard.ONE.slice(before).includes('update'), heard.ONE.slice(before).join())
    await go(link('ONE', 'a'))
    ok('the same sheet again is not asked about', await ask.count() === 0)
    await go(link('TWO', 'b'))
    await ask.getByRole('button', { name: 'Change to the other sheet' }).click()
    await p.waitForTimeout(1500)
    ok('a yes changes it', await on() === 'TWO' && heard.TWO.length > 0)
    await c.close()
  },
  /** A phone with no room left says so, and stops saying it once there is room. */
  async full(ok) {
    const p = await open(PHONE, 'few')
    await p.evaluate(() => { const put = Storage.prototype.setItem; window.room = false; Storage.prototype.setItem = function (k, v) { if (k === 'dekat.list' && !window.room) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, k, v) } })
    const been = async (name) => {
      await p.locator('.sheet-body li button', { hasText: name }).first().click()
      await p.getByRole('button', { name: 'I’ve been' }).click()
      await p.waitForTimeout(500)
      await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
      await p.waitForTimeout(500)
      await p.getByRole('button', { name: 'Back to the list' }).click()
      await p.waitForTimeout(600)
    }
    const words = () => p.locator('.sheet-body').first().innerText()
    await been('Kedai Tiga')
    ok('a full phone says that a change is not kept', /no room/i.test(await words()), (await words()).split('\n').find((l) => /room|kept/i.test(l)))
    await p.evaluate(() => { window.room = true })
    await been('Kedai Empat')
    ok('and stops saying it once there is room', !/no room/i.test(await words()))
    await p.reload()
    await p.waitForTimeout(1500)
    const left = await ids(p)
    ok('both changes are there afterwards', !left.includes('fo-00000004') && !left.includes('fo-00000005'), left.join(' '))
    await p.context().close()
  },
  /** The same question for a list that lives on the phone alone, and for a code that is pasted. */
  async first(ok) {
    const p = await open(PHONE, 'few', { permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] })
    const heard = []
    await p.context().route('https://script.google.com/**', (r) => {
      const m = r.request().postDataJSON()
      heard.push(m.action)
      return r.fulfill({ json: { ok: true, data: m.action === 'sync' ? { rows: [HEAD, HEAD.map((h) => ({ id: 'fo-0000000a', name: 'Dari Helaian', category: 'food', visited: false, lat: 3.08, lng: 101.61 })[h] ?? '')], fresh: [], tabs: {}, who: '', owner: '' } : m.action === 'many' ? { said: m.ops.map(() => '') } : {} }, headers: { 'access-control-allow-origin': '*' } })
    })
    const code = (id, k) => 'dekat:' + Buffer.from(JSON.stringify({ u: `https://script.google.com/macros/s/${id}/exec`, k: k.repeat(64) })).toString('base64url')
    const on = () => p.evaluate(() => (JSON.parse(localStorage.getItem('dekat.connection') ?? 'null')?.url ?? '').split('/s/')[1]?.split('/')[0] ?? '')
    const paste = async (text) => {
      await p.evaluate((t) => navigator.clipboard.writeText(t), text)
      await p.getByRole('button', { name: 'Plan and share' }).click()
      await p.waitForTimeout(500)
      await p.getByRole('button', { name: /^Open a link I was sent/ }).click()
      await p.waitForTimeout(900)
    }
    await p.locator('.sheet-body li button', { hasText: 'Kedai Tiga' }).first().click()
    await p.getByRole('button', { name: 'I’ve been' }).click()
    await p.waitForTimeout(500)
    await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
    await p.waitForTimeout(500)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.waitForTimeout(500)
    const ask = p.getByRole('dialog', { name: 'Connect this sheet?' }), other = p.getByRole('dialog', { name: 'Change to another sheet?' })
    await p.evaluate((h) => { location.hash = '#connect=' + h }, code('ONE', 'a'))
    await p.waitForTimeout(900)
    ok('a list on the phone with a change is asked about', await ask.count() === 1 && /1 change/.test(await ask.innerText()))
    await ask.getByRole('button', { name: 'Not now' }).click()
    await p.waitForTimeout(700)
    ok('Not now leaves all as it was', !heard.length && await on() === '' && (await ids(p)).length > 1)
    await paste(code('ONE', 'a'))
    ok('a pasted code is asked about too', await ask.count() === 1 && !heard.length)
    await ask.getByRole('button', { name: 'Connect it' }).click()
    await p.waitForTimeout(1500)
    ok('a yes connects, and sends the change', await on() === 'ONE' && heard.includes('update') && (await ids(p)).includes('fo-0000000a'), heard.join())
    for (let i = 0; i < 3 && await p.getByRole('dialog').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
    heard.length = 0
    await paste(code('TWO', 'b'))
    ok('a pasted code for another sheet is asked about', await other.count() === 1 && await on() === 'ONE')
    await p.keyboard.press('Escape')
    await p.waitForTimeout(600)
    ok('closing it stays', await on() === 'ONE')
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** A form is pulled down by its title to close it, and never with something unsaved in it. */
  async swipe(ok) {
    const p = await open(PHONE, 'many')
    const cdp = await p.context().newCDPSession(p)
    const touch = (type, x, y, timestamp) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }], ...(timestamp && { timestamp }) })
    /** Slowly, and it rests before it lifts, so only the distance counts. */
    const pull = async (x, y, by, { across = 0, end = 'touchEnd', rest = 150, gap = 16, steps = 10 } = {}) => {
      await touch('touchStart', x, y)
      for (let i = 1; i <= steps; i++) { await touch('touchMove', x + (across * i) / steps, y + (by * i) / steps); if (gap) await p.waitForTimeout(gap) }
      if (rest) await p.waitForTimeout(rest)
      await touch(end)
      await p.waitForTimeout(550)
    }
    const d = p.locator('dialog[open]'), head = async () => { const r = await d.locator('.form-head').boundingBox(); return [r.x + 90, r.y + 26] }
    const settings = async () => { await p.getByRole('button', { name: 'Settings' }).click(); await p.waitForTimeout(500) }
    const home = async () => Math.abs(await d.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).m42)) < 1
    await settings()
    let [x, y] = await head()
    await pull(x, y, 60)
    ok('a short pull comes back', await d.count() === 1 && await home())
    await pull(x, y, -120)
    ok('a push upwards does nothing', await d.count() === 1 && await home())
    await pull(x, y, 200, { end: 'touchCancel' })
    ok('nor does a touch the phone takes away', await d.count() === 1 && await home())
    await pull(x, y, 60, { across: 200 })
    ok('nor one that goes sideways', await d.count() === 1 && await home())
    const inside = await d.locator('.sheet-words').boundingBox(), top = () => d.locator('.sheet-words').evaluate((e) => e.scrollTop)
    await pull(200, inside.y + 30, 220)
    ok('a drag inside the form, at its top, does not close it', await d.count() === 1 && await home())
    await pull(200, inside.y + 330, -250)
    ok('and a drag up inside it scrolls', await top() > 100, `by ${Math.round(await top())}`)
    await pull(x, y, 230)
    ok('a long pull closes it', await d.count() === 0)
    const list = () => p.evaluate(() => [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert).scrollTop)
    const was = await list()
    await pull(200, 620, -300)
    ok('the list behind scrolls right after', await list() > was + 60, `${Math.round(was)} to ${Math.round(await list())}`)
    ok('and Back has nothing left to close', await p.evaluate(() => history.state?.dekat ?? 0) === 0)
    await settings();
    [x, y] = await head()
    // As on a phone, each touch has its own time. On a busy machine the last one is handed over late, and would look like a finger that stopped.
    const from = Date.now() / 1000
    await touch('touchStart', x, y, from)
    for (const i of [1, 2, 3]) await touch('touchMove', x, y + (110 * i) / 3, from + i * 0.016)
    await touch('touchEnd', x, y, from + 0.064)
    await p.waitForTimeout(550)
    ok('a throw closes it too', await d.count() === 0)
    // The visit form, with words, a star and a photo.
    await p.evaluate(() => { [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert).scrollTop = 0 })
    await p.locator('.sheet-body li [data-place]').first().click()
    const visit = async () => { await p.getByRole('button', { name: 'I’ve been' }).click(); await p.waitForTimeout(600); return head() }
    const png = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }
    for (const [what, put] of [['words', () => d.getByLabel('Worth remembering').fill('Pesan yang pedas')], ['a star', () => d.getByRole('radio').nth(3).click()], ['a photo', async () => { await d.locator('input[type=file]').setInputFiles(png); await d.getByRole('img', { name: 'Your photo' }).waitFor() }], ['a day', () => d.getByRole('button', { name: 'Yesterday' }).click()]]) {
      const [hx, hy] = await visit()
      await put()
      await d.locator('h2').evaluate(() => document.activeElement?.blur())
      await pull(hx, hy, 260)
      ok(`${what} not saved yet holds the form open`, await d.count() === 1 && await home())
      if (what === 'words') ok('and nothing is lost', await d.getByLabel('Worth remembering').inputValue() === 'Pesan yang pedas')
      await d.getByRole('button', { name: 'Close' }).click()
      await p.waitForTimeout(500)
    }
    const [hx, hy] = await visit()
    await pull(hx, hy, 260)
    ok('with nothing in it the same form closes', await d.count() === 0)
    // On a full phone a saved visit is still there after a form was swiped away.
    await p.evaluate(() => { const put = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'dekat.list') throw new DOMException('full', 'QuotaExceededError'); return put.call(this, k, v) } })
    await visit()
    await d.getByLabel('Worth remembering').fill('Pesan yang pedas')
    await d.getByRole('button', { name: 'Save', exact: true }).click()
    await p.waitForTimeout(600)
    await p.getByRole('button', { name: /^You went/ }).click()
    await p.waitForTimeout(500)
    const [fx, fy] = await head()
    await pull(fx, fy, 260)
    ok('on a full phone what was saved stays while the app is open', /Pesan yang pedas/.test(await p.locator('article').innerText()))
    // Words taken out are a change as well.
    await p.getByRole('button', { name: /^You went/ }).click()
    await p.waitForTimeout(500)
    const [cx, cy] = await head()
    await d.getByLabel('Worth remembering').fill('')
    await d.locator('h2').evaluate(() => document.activeElement?.blur())
    await pull(cx, cy, 260)
    ok('words taken out and not saved yet hold the form open', await d.count() === 1 && await home())
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** Add my photo, on a place that was visited and has none. */
  async photo(ok) {
    const LONG = 'Restoran Contoh Yang Mempunyai Nama Sangat Panjang Sekali Di Bandar Sunway Cawangan Utama'
    const p = await open({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, 'few')
    await p.evaluate(([head, rows]) => localStorage.setItem('dekat.list', JSON.stringify({ values: [head, ...rows], readAt: null, queue: [] })), [HEAD, [{ ...food, id: 'fo-00000001', name: LONG, visited: true }, { ...food, id: 'fo-00000002', name: 'Pendek', visited: true, lat: 3.08 }].map((r) => HEAD.map((h) => r[h] ?? ''))])
    await p.reload()
    await p.waitForTimeout(1500)
    await p.getByRole('button', { name: 'Been', exact: true }).click()
    await p.waitForTimeout(900)
    for (const name of [LONG, 'Pendek']) {
      await p.locator('.sheet-body li button', { hasText: name }).first().click()
      await p.waitForTimeout(900)
      const add = p.getByRole('button', { name: 'Add my photo' }), again = p.getByRole('button', { name: 'I went again' })
      const [a, g] = [await add.boundingBox(), await again.boundingBox()]
      const cut = await p.evaluate(() => [...document.querySelectorAll('article button')].filter((e) => /photo|again/.test(e.textContent) && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).length)
      ok(`320 x 568, ${name === LONG ? 'a long name' : 'a short name'}: both buttons are whole and apart`, a && g && a.x >= 0 && g.x + g.width <= 321 && a.height >= 44 && !cut && (a.x + a.width <= g.x || a.y + a.height <= g.y), JSON.stringify([a, g].map((r) => r && Math.round(r.width))))
      await p.screenshot({ path: `${S}out/photo-${name === LONG ? 'long' : 'short'}.png` })
      if (name === 'Pendek') {
        const [chooser] = await Promise.all([p.waitForEvent('filechooser'), add.click()])
        await chooser.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
        await p.waitForTimeout(1200)
        ok('the photo shows, and the button goes', await add.count() === 0 && await p.locator('article img[src^="blob:"]').count() === 1)
        await p.reload()
        await p.waitForTimeout(1500)
        await p.locator('.sheet-body li button', { hasText: name }).first().click()
        await p.waitForTimeout(700)
        ok('and it is still there after a reload', await p.locator('article img[src^="blob:"]').evaluate((i) => i.complete && i.naturalWidth > 0).catch(() => false))
      } else { await p.getByRole('button', { name: 'Back to the list' }).click(); await p.waitForTimeout(500) }
    }
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** The message after a visit takes a photo in one tap, unless there is one already. */
  async offer(ok) {
    const p = await open({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, 'few')
    const png = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }
    const add = p.getByRole('button', { name: 'Add photo', exact: true }), undo = p.getByRole('button', { name: 'Undo' }), d = p.locator('dialog[open]')
    const been = async (name, before = async () => {}) => {
      await p.locator('.sheet-body li button', { hasText: name }).first().click()
      await p.getByRole('button', { name: 'I’ve been' }).click()
      await p.waitForTimeout(500)
      await before()
      await d.getByRole('button', { name: 'Save', exact: true }).click()
      await p.waitForTimeout(600)
    }
    await been('Kedai Tiga')
    for (const size of ['', '200%']) {
      await p.evaluate((x) => { document.documentElement.style.fontSize = x }, size)
      await p.waitForTimeout(200)
      const [a, u] = [await add.boundingBox(), await undo.boundingBox()], cut = await add.evaluate((e) => [e, e.previousElementSibling].some((x) => x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1))
      ok(`the message has a photo button${size && ', whole with letters twice the size'}`, a && u && !cut && a.height >= 44 && a.x >= 0 && u.x + u.width <= 321 && a.y >= 0 && u.y + u.height <= 568 && (a.x + a.width <= u.x || a.y + a.height <= u.y), JSON.stringify([a, u].map((r) => r && Object.values(r).map(Math.round))))
      await p.screenshot({ path: `${S}out/offer${size && '-large'}.png` })
    }
    await p.evaluate(() => { document.documentElement.style.fontSize = '' })
    const [chooser] = await Promise.all([p.waitForEvent('filechooser'), add.click()])
    await p.waitForTimeout(7500)
    await chooser.setFiles(png)
    await p.waitForTimeout(900)
    ok('one tap, and a photo chosen later still finds its place', await p.locator('article img[src^="blob:"]').count() === 1)
    await undo.click()
    await p.waitForTimeout(600)
    ok('and the visit can still be undone, which keeps the photo', await p.getByRole('button', { name: 'I’ve been' }).count() === 1 && await p.locator('article img[src^="blob:"]').count() === 1)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.waitForTimeout(500)
    await been('Kedai Empat')
    const [other] = await Promise.all([p.waitForEvent('filechooser'), add.click()])
    await other.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') })
    await p.getByText(/not the photo|could not be saved/).waitFor()
    ok('a photo that fails leaves the visit, its Undo and another try', await undo.count() === 1 && await add.count() === 1)
    await undo.click()
    await p.waitForTimeout(600)
    ok('and that Undo takes the visit back', await p.getByRole('button', { name: 'I’ve been' }).count() === 1)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.waitForTimeout(500)
    const back = async () => { await p.getByRole('button', { name: 'Back to the list' }).click(); await p.waitForTimeout(500) }
    await been('Kedai Empat', () => d.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }))
    ok('a photo that fails in the form leaves Undo too, and another try', await p.getByText('Visit saved, but not the photo').count() === 1 && await undo.count() === 1 && await add.count() === 1)
    await Promise.all([p.waitForEvent('filechooser'), add.click()])
    await p.waitForTimeout(7500)
    const waits = await undo.count() === 1 && await add.count() === 1
    await p.getByLabel('Photo of the last visit').dispatchEvent('cancel')
    await p.waitForTimeout(7500)
    ok('the message waits while a photo is chosen, and goes when none was', waits && await undo.count() === 0)
    // A photo that takes long to keep, and what is done meanwhile.
    await p.evaluate(() => { const was = HTMLCanvasElement.prototype.toBlob; window.slow = 9000; HTMLCanvasElement.prototype.toBlob = function (...a) { setTimeout(() => was.apply(this, a), window.slow) } })
    const slowly = async () => { const [c] = await Promise.all([p.waitForEvent('filechooser'), add.click()]); await c.setFiles(png) }
    const saved = p.getByText('Visit and photo saved')
    await p.getByRole('button', { name: /^You went/ }).click()
    await d.getByRole('button', { name: 'Save', exact: true }).click()
    await p.waitForTimeout(500)
    await slowly()
    await p.getByRole('button', { name: /^You went/ }).click()
    await d.getByRole('button', { name: /not been/ }).click()
    await p.waitForTimeout(500)
    const told = await p.getByText('Back on your wishlist').count() === 1
    await p.waitForTimeout(9500)
    ok('a visit taken back is not called saved when its photo is there at last', told && await saved.count() === 0 && await undo.count() === 0)
    await back()
    await p.evaluate(() => { window.slow = 1500 })
    await been('Warung Dua')
    await slowly()
    await p.waitForTimeout(200)
    ok('no other photo can be chosen while one is saved', await undo.count() === 1 && await add.count() === 0)
    await back()
    await been('Warung Satu', () => d.locator('input[type=file]').setInputFiles(png))
    await p.waitForTimeout(1800)
    ok('a later visit keeps its own message', await p.getByText('In your diary').count() === 1 && await undo.count() === 1)
    await undo.click()
    await back()
    await p.evaluate(() => { window.slow = 0 })
    await p.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    const first = await p.getByRole('searchbox').evaluate((e) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, 'k')
      e.dispatchEvent(new Event('input', { bubbles: true }))
      return [e.clientWidth, !!document.querySelector('[aria-label="Clear the search"]')]
    })
    ok('with letters twice the size, the first letter typed has room at once', first[0] >= 80, `${first[0]} px${first[1] ? '' : ', before the cross is there'}`)
    await p.getByRole('searchbox').fill('ked')
    await p.waitForTimeout(500)
    const [x, f] = await p.getByRole('button', { name: 'Clear the search' }).evaluate((e) => [e, e.closest('label')].map((n) => { const r = n.getBoundingClientRect(); return [r.top, r.bottom, r.height].map(Math.round) }))
    ok('with letters twice the size, the cross stays inside the search field', x[0] >= f[0] && x[1] <= f[1] && x[2] >= 44, JSON.stringify([x, f]))
    const typed = await p.getByRole('searchbox').evaluate((e) => e.clientWidth)
    ok('and what is typed can be seen', typed >= 80, `${typed} px`)
    await p.getByRole('button', { name: 'Clear the search' }).click()
    await p.evaluate(() => { document.documentElement.style.fontSize = '' })
    await p.waitForTimeout(500)
    await been('Kedai Empat', () => d.locator('input[type=file]').setInputFiles(png))
    ok('no button when the form took a photo already', await undo.count() === 1 && await add.count() === 0)
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** No word is broken in two or runs out of its page, however large the letters are. */
  async letters(ok) {
    const broken = (p) => p.evaluate(() => {
      const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body, out = new Set()
      for (const e of top.querySelectorAll('*')) {
        // Names of other sites can be one word that is wider than the page.
        if (e.closest('.sr-only,svg,[inert],.maplibregl-map,ul a[target],a[href*="commons.wikimedia"]') || !e.checkVisibility()) continue
        for (const t of e.childNodes) for (const m of t.nodeType === 3 ? t.data.matchAll(/\p{L}{3,}/gu) : []) {
          const g = document.createRange()
          g.setStart(t, m.index)
          g.setEnd(t, m.index + m[0].length)
          const at = [...g.getClientRects()].filter((r) => r.width)
          if (new Set(at.map((r) => Math.round(r.top))).size > 1) out.add(m[0])
          const page = e.closest('dialog,.stage,.sheet-scroll')?.getBoundingClientRect()
          if (page && !e.closest('.no-bar:not(.sheet-grip)') && at.some((r) => r.right > page.right + 1)) out.add(`${m[0]} (cut)`)
        }
      }
      // A choice without a word in sight is a blank box.
      for (const e of top.querySelectorAll('.board-head [role=group] button')) {
        const seen = [...e.querySelectorAll('*')].some((x) => [...x.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && x.getBoundingClientRect().width > 8)
        if (e.checkVisibility() && !seen && ![...e.childNodes].some((t) => t.nodeType === 3 && t.data.trim())) out.add(`${e.textContent} (blank)`)
      }
      return [...out].join(', ')
    })
    const sizes = [[320, 568, 100], [320, 568, 130], [320, 568, 200], [390, 844, 115], [390, 844, 130], [390, 844, 150], [390, 844, 200], [844, 390, 200]]
    await Promise.all([0, 1].map(async () => {
      for (let one = sizes.shift(); one; one = sizes.shift()) {
        const [width, height, much] = one, p = await open({ ...PHONE, viewport: { width, height } }, 'few'), found = []
        await p.addStyleTag({ content: `html{font-size:${much}%!important}` })
        const look = async (name) => { await p.waitForTimeout(600); const w = await broken(p); if (w) found.push(`${name}: ${w}`) }
        for (const tab of ['Been', 'Discover', 'Insights', 'Nearby']) { await p.getByRole('button', { name: tab, exact: true }).click(); await look(tab) }
        await p.getByRole('button', { name: 'Settings', exact: true }).click()
        await look('Settings')
        await p.keyboard.press('Escape')
        await p.waitForTimeout(500)
        await p.locator('.sheet-body li button', { hasText: 'Kedai Tiga' }).first().click()
        await look('a place')
        await p.getByRole('button', { name: /^Edit/ }).first().click()
        await look('its form')
        await p.keyboard.press('Escape')
        await p.waitForTimeout(500)
        await p.getByRole('button', { name: 'Back to the list' }).click()
        await p.getByRole('button', { name: 'Discover', exact: true }).click()
        await p.waitForTimeout(900)
        await p.locator('.sheet-body li button').first().click()
        await look('a place that is not on the list yet')
        ok(`${width} x ${height} at ${much}%`, !found.length, found.join('; '))
        await p.context().close()
      }
    }))
  },
  /** The photo offered after a visit lands on the place that was visited, whatever happens while it is chosen. */
  async lands(ok) {
    const png = { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }
    let p
    const own = () => p.evaluate(async () => {
      const db = await new Promise((k) => { const r = indexedDB.open('dekat'); r.onsuccess = () => k(r.result) })
      const all = await new Promise((k) => { const r = db.transaction('pictures').objectStore('pictures').getAll(); r.onsuccess = () => k(r.result) })
      db.close()
      return all.filter((x) => x.own).map((x) => x.id).join()
    })
    const visit = async (name, button) => {
      const back = p.getByRole('button', { name: 'Back to the list' })
      if (await back.count()) await back.click()
      await p.waitForTimeout(500)
      await p.locator('.sheet-body li button', { hasText: name }).first().click()
      await p.waitForTimeout(500)
      await p.getByRole('button', { name: button }).first().click()
      await p.waitForTimeout(500)
      await p.locator('dialog[open]').getByRole('button', { name: 'Save', exact: true }).click()
      await p.waitForTimeout(500)
    }
    const choose = async () => (await Promise.all([p.waitForEvent('filechooser'), p.getByRole('button', { name: 'Add photo', exact: true }).click()]))[0]
    // Chromium makes the picture in a quiet moment, which can take it a second to find.
    const put = async (chooser) => {
      const had = await own()
      await chooser.setFiles(png)
      for (let i = 0; i < 50 && await own() === had; i++) await p.waitForTimeout(100)
      await p.waitForTimeout(300)
    }

    p = await open(PHONE, 'few')
    await visit('Kedai Tiga', 'I’ve been')
    const slow = await choose()
    await visit('Kedai Empat', 'I’ve been')
    await put(slow)
    ok('on the first place, when a second visit is written down meanwhile', await own() === 'fo-00000004', await own())
    await p.context().setOffline(true)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.getByRole('button', { name: 'Been', exact: true }).click()
    await visit('Kedai Empat', /^You went/)
    await put(await choose())
    ok('with no signal, and for a visit that is changed later', (await own()).split(',').includes('fo-00000005'), await own())
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()

    p = await open(PHONE, 'few')
    await p.getByRole('button', { name: 'Discover', exact: true }).click()
    await p.waitForTimeout(1500)
    const name = await p.locator('.sheet-body li .font-bold.line-clamp-2').first().innerText()
    await visit(name, /been/i)
    await put(await choose())
    const row = await p.evaluate(() => JSON.parse(localStorage.getItem('dekat.list')).queue.find((o) => o.type === 'add')?.row.id)
    ok('on a place from Discover, under the name it has on the list', row && await own() === row && await p.locator('article img[src^="blob:"]').count() === 1, `${row} ${await own()}`)
    ok('no errors there', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** With keys alone: the line you are on can be seen, focus is never lost, and a message waits for you. */
  async keys(ok) {
    const on = (p) => p.evaluate(() => {
      const e = document.activeElement, r = e.getBoundingClientRect()
      const at = document.elementFromPoint(r.x + r.width / 2, r.bottom - 3), top = document.elementFromPoint(r.x + r.width / 2, r.top + 3)
      return { body: e === document.body, line: !!e.closest('.sheet-body li')?.querySelector('[data-place]'), seen: e.contains(at) && e.contains(top), map: !!e.closest('.maplibregl-map'), name: (e.getAttribute('aria-label') || e.textContent).slice(0, 40) }
    })
    for (const [what, size] of [['laptop', LAPTOP], ['phone', PHONE]]) {
      const p = await open(size, 'many')
      await p.locator('.sheet-body li [data-place]').first().focus()
      const hidden = []
      let lines = 0
      for (let i = 0; i < 24; i++) {
        await p.keyboard.press('Tab')
        await p.waitForTimeout(60)
        const f = await on(p)
        if (f.line) { lines++; if (!f.seen) hidden.push(f.name) }
      }
      ok(`${what}: every line reached by key is in view`, lines > 15 && !hidden.length, `${lines} lines, ${hidden.length} hidden ${hidden.slice(0, 2).join('; ')}`)
      await p.context().close()
    }

    const p = await open(LAPTOP, 'few')
    await p.locator('.sheet-body [data-place]').first().focus()
    await p.keyboard.press('Enter')
    await p.waitForTimeout(500)
    await p.getByRole('button', { name: 'I’ve been' }).first().focus()
    await p.keyboard.press('Enter')
    await p.waitForTimeout(500)
    await p.locator('dialog[open]').getByRole('button', { name: 'Save', exact: true }).focus()
    await p.keyboard.press('Enter')
    await p.waitForTimeout(700)
    const after = await on(p)
    ok('after Save in a form, focus is on the page it came from', !after.body, after.name)
    const undo = p.getByRole('button', { name: 'Undo' })
    await undo.focus()
    await p.keyboard.press('Shift')
    await p.waitForTimeout(8500)
    ok('the message stays while Undo has focus', await undo.count() === 1)
    await p.evaluate(() => document.activeElement.blur())
    await p.waitForTimeout(1500)
    ok('and goes once focus has left it', await undo.count() === 0)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.getByRole('button', { name: 'Insights', exact: true }).click()
    await p.waitForTimeout(1500)
    const lost = []
    for (let i = 0; i < 45; i++) {
      await p.keyboard.press('Tab')
      const f = await on(p)
      if (f.map) lost.push(f.name)
    }
    ok('on Insights, keys do not go to the map behind it', !lost.length, lost.slice(0, 3).join('; '))
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** On Discover the map and the list say the same, and a mouse has buttons to come closer. */
  async discover(ok) {
    const p = await open(LAPTOP, 'few')
    await p.getByRole('button', { name: 'Discover', exact: true }).click()
    await p.waitForTimeout(5000)
    const list = await p.locator('.sheet-body li').evaluateAll((r) => Object.fromEntries(r.map((x) => [x.querySelector('.font-bold.line-clamp-2')?.textContent, x.textContent.match(/(\d+) minute (?:drive|walk)/)?.[1]]).filter((x) => x[1])))
    const map = await p.evaluate(() => Object.fromEntries(window.dekatMap.queryRenderedFeatures({ layers: ['tag'] }).map((f) => [f.properties.name, f.properties.tag])))
    const both = Object.keys(map).filter((k) => list[k]), off = both.filter((k) => map[k] !== `${list[k]} min`)
    ok('the pins say the minutes of the list', both.length > 2 && !off.length, `${both.length} the same${off.length ? `, ${map[off[0]]} against ${list[off[0]]} min` : ''}`)
    const zoom = () => p.evaluate(() => window.dekatMap.getZoom()), was = await zoom()
    await p.getByRole('button', { name: 'Zoom in' }).click()
    await p.waitForTimeout(900)
    const closer = await zoom()
    await p.getByRole('button', { name: 'Zoom out' }).focus()
    await p.keyboard.press('Enter')
    await p.waitForTimeout(900)
    ok('Zoom in and Zoom out work, by mouse and by key', closer > was + 0.5 && await zoom() < closer - 0.5, [was, closer, await zoom()].map((z) => z.toFixed(1)).join(' '))
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
    const q = await open(PHONE, 'few')
    ok('a phone has no such buttons', await q.getByRole('button', { name: 'Zoom in' }).count() === 0)
    await q.context().close()
  },
  async stage(ok) {
    const p = await open(LAPTOP, 'many')
    await p.getByRole('button', { name: 'Insights', exact: true }).click()
    await p.waitForTimeout(1500)
    const at = () => p.locator('.stage').evaluate((e) => e.scrollTop)
    await p.locator('.stage').evaluate((e) => e.scrollTo({ top: 420, behavior: 'instant' }))
    const was = await at()
    await p.locator('.sheet-body li [data-place]').nth(2).click()
    await p.locator('article h2').waitFor()
    await p.waitForTimeout(900)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.waitForTimeout(900)
    ok('Insights is where it was after a place was opened', was > 200 && Math.abs(await at() - was) < 3, `${was} and ${await at()}`)
    await p.context().close()
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const want = process.argv[2] ? process.argv.slice(2) : Object.keys(parts)
  // Three pages at a time is what a small machine can draw.
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let k = want.shift(); k; k = want.shift()) await parts[k](say(k)).catch((e) => { bad++; console.log('FAIL ', `${k}: stopped`, String(e).replace(/\s+/g, ' ').slice(0, 260)) })
  }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
