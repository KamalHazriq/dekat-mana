// two.cjs : two devices on one stand-in sheet, the real Code.gs. Each writes while the other cannot be heard, and nothing written may go without a word. About a minute.
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path')
const R = path.join(__dirname, '../..'), S = __dirname + '/'
execFileSync('npx', ['esbuild', 'test/fakeGoogle.ts', '--bundle', '--platform=node', '--format=cjs', `--outfile=${S}out/google.cjs`, '--log-level=error', `--define:import.meta.url="file://${R}/test/fakeGoogle.ts"`], { cwd: R })
const { loadBridge } = require(S + 'out/google.cjs')
const HEAD = ['id', 'name', 'category', 'area', 'cuisine', 'price_raw', 'lat', 'lng', 'geo_confidence', 'visited', 'visited_at', 'rating', 'review', 'earlier_visits', 'plan_at', 'notes', 'source_link', 'added_at', 'source_tabs', 'hidden', 'people']
const row = (o) => HEAD.map((h) => ({ category: 'food', area: 'Klang', cuisine: 'Malay', lng: 101.6067, geo_confidence: 'high', visited: false, source_tabs: 'App', ...o })[h] ?? '')
const sheet = () => loadBridge([[...HEAD], row({ id: 'fo-00000001', name: 'Kedai Satu', lat: 3.0755 }), row({ id: 'fo-00000002', name: 'Kedai Dua', lat: 3.08 }), row({ id: 'fo-00000003', name: 'Kedai Tiga', lat: 3.09, visited: true, visited_at: '2026-11-02', rating: 3 })], { geo: { status: 'ZERO_RESULTS', results: [] } })
const cell = (b, id, c) => String(b.grid.find((r) => r[0] === id)?.[b.grid[0].indexOf(c)] ?? '(no row)')
let bad = 0, br
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `two: ${what}`, more) }

async function device(b, key, owner) {
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block' })
  c.setDefaultTimeout(15000)
  await require('./roads.cjs')(c)
  const p = await c.newPage(), d = p.locator('dialog[open]')
  p.up = true
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 160)))
  await c.route('https://script.google.com/**', (r) => (p.up ? r.fulfill({ json: b.raw(r.request().postData()), headers: { 'access-control-allow-origin': '*' } }) : r.abort()))
  await p.addInitScript((v) => { if (!localStorage.getItem('dekat.connection')) localStorage.setItem('dekat.connection', v) }, JSON.stringify({ url: 'https://script.google.com/macros/s/ONE/exec', key, ...(owner ? { owner } : {}) }))
  await p.goto('http://localhost:4173/')
  await p.waitForTimeout(1800)
  const home = async () => { const x = p.getByRole('button', { name: 'Back to the list' }); if (await x.count()) await x.click(); await p.waitForTimeout(400) }
  const see = async (name) => { await home(); await p.locator('.sheet-body li button', { hasText: name }).first().click(); await p.waitForTimeout(500) }
  return Object.assign(p, {
    home, see,
    async visit(name, button, { stars, words, day } = {}) {
      await see(name)
      await p.getByRole('button', { name: button }).first().click()
      await p.waitForTimeout(500)
      if (stars) await d.getByRole('radio').nth(stars - 1).click()
      if (words) await d.getByLabel('Worth remembering').fill(words)
      if (day) await d.getByRole('button', { name: day, exact: true }).click()
      await d.getByRole('button', { name: 'Save', exact: true }).click()
      await p.waitForTimeout(700)
    },
    async off(name) {
      await see(name)
      await p.getByRole('button', { name: 'Edit or remove' }).click()
      await p.getByRole('button', { name: 'Take it off the list' }).click()
      await p.getByRole('button', { name: /Tap again/ }).click()
      await p.waitForTimeout(800)
    },
    /** After a while without signal. Changes younger than ten seconds count as sent at once. */
    async back() { await p.waitForTimeout(10500); p.up = true; await p.evaluate(() => dispatchEvent(new Event('online'))); await p.waitForTimeout(1500) },
  })
}

const parts = [
  async () => {
    const b = sheet(), x = await device(b, b.key), y = await device(b, b.key)
    x.up = false
    await x.visit('Kedai Satu', 'I’ve been', { stars: 5, words: 'Pesan ikan bakar' })
    await y.off('Kedai Satu')
    await x.back()
    await x.home()
    ok('a visit written down brings back a place taken off meanwhile', cell(b, 'fo-00000001', 'review') === 'Pesan ikan bakar' && cell(b, 'fo-00000001', 'rating') === '5', cell(b, 'fo-00000001', 'review'))
    ok('and says so, by its name', /Kedai Satu[^\n]*\b(off|back|again|gone|removed)\b/i.test(await x.locator('.sheet-body').first().innerText()))
    ok('no errors', !x.errs.length && !y.errs.length, [...x.errs, ...y.errs][0])
  },
  async () => {
    const b = sheet(), { key } = b.call('invite', { name: 'Aina', me: 'Budi' }).data
    const x = await device(b, key, 'Budi'), y = await device(b, b.key)
    x.up = false
    await x.visit('Kedai Dua', 'I’ve been', { stars: 4, words: 'Kuah pedas' })
    await y.off('Kedai Dua')
    await x.back()
    ok('the same for a friend, under their own name', /"Aina".*Kuah pedas/.test(cell(b, 'fo-00000002', 'people')) && cell(b, 'fo-00000002', 'review') === '', cell(b, 'fo-00000002', 'people'))
  },
  async () => {
    const b = sheet(), x = await device(b, b.key), y = await device(b, b.key)
    x.up = false
    await x.visit('Kedai Satu', 'I’ve been', { words: 'Dari telefon' })
    await y.visit('Kedai Satu', 'I’ve been', { words: 'Dari komputer' })
    await x.back()
    const words = cell(b, 'fo-00000001', 'review')
    ok('the words of both devices are kept', /telefon/.test(words) && /komputer/.test(words), words.replace('\n', ' / '))
  },
  async () => {
    const b = sheet(), x = await device(b, b.key), y = await device(b, b.key)
    x.up = false
    for (const [p, day] of [[x, 'Yesterday'], [y, 'Today']]) { await p.home(); await p.getByRole('button', { name: 'Been', exact: true }).click(); await p.waitForTimeout(600); await p.visit('Kedai Tiga', 'I went again', { day }) }
    await x.back()
    const days = `${cell(b, 'fo-00000003', 'visited_at')}, ${cell(b, 'fo-00000003', 'earlier_visits')}`
    ok('and the days of both', days.split(', ').length === 3 && days.endsWith('2026-11-02'), days)
  },
]
;(async () => {
  br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  await Promise.all([0, 1].map(async () => { for (let f = parts.shift(); f; f = parts.shift()) await f().catch((e) => { bad++; console.log('FAIL ', 'two: stopped', String(e).replace(/\s+/g, ' ').slice(0, 260)) }) }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await br.close()
  process.exit(bad ? 1 : 0)
})()
