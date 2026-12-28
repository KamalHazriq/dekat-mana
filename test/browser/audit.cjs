// audit.cjs [part] : what the audit of December 2026 found on the screen, each checked on its own, and the map when it is zoomed out.
// Parts: removed typing offline guess sheets first far full stage. All places are made up. `far` uses the real map, so it needs a way to tiles.openfreemap.org.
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
        const rivals = (t) => tags.filter((o) => Math.abs(o.x - t.x) < 84 && Math.abs(up(o) - up(t)) < 46)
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
        ok(`${what}, zoom ${zoom}: one question to the road service at most`, asked.length <= 1 && asked.every((n) => n <= 40), asked.join(' and '))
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
