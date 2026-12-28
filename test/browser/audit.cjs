// audit.cjs [part] : what the audit of December 2026 found on the screen, each checked on its own, and the map when it is zoomed out.
// Parts: removed typing offline guess stage far. All places are made up. `far` uses the real map, so it needs a way to tiles.openfreemap.org.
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
  await p.locator('.sheet-body li [data-place]').first().waitFor()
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
    for (const n of ['Kedai Tiga', 'Kedai Empat']) await d.locator('label', { hasText: n }).first().click()
    await d.getByRole('button', { name: /^Put 2/ }).click()
    await d.getByText(/Done around/).waitFor()
    const text = await d.innerText()
    ok('a day out says when its times are guesses', /guess|about \d+ min/i.test(text), text.match(/\d+ min drive/)?.[0])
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
