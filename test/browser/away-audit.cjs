// away-audit.cjs [part...] : a made-up list spread over Malaysia, seen from several states, on a phone. About a minute.
// Parts: home penang sea island move area refused signal. "not yet" marks a fault that is known and not repaired. It does not count, and says so when it is right.
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), path = require('path')
const R = path.join(__dirname, '../..'), S = __dirname + '/', PORT = process.env.PORT || 4173, OUT = process.env.OUT
execFileSync('npx', ['esbuild', 'test/fakeGoogle.ts', '--bundle', '--platform=node', '--format=cjs', `--outfile=${S}out/google-away.cjs`, '--log-level=error', `--define:import.meta.url="file://${R}/test/fakeGoogle.ts"`], { cwd: R })
const { loadBridge } = require(S + 'out/google-away.cjs')
const HEAD = ['id', 'name', 'category', 'area', 'city', 'cuisine', 'lat', 'lng', 'geo_confidence', 'visited', 'visited_at', 'rating', 'source_link', 'source_tabs']
const LIST = [['Kedai Lembah', 'Bangsar', 'Kuala Lumpur', 3.13, 101.672], ['Kopi Lembah', 'Cheras', 'Kuala Lumpur', 3.1, 101.74], ['Warung Pulau', 'George Town', 'Penang', 5.417, 100.335], ['Kopi Pulau', 'Gurney', 'Penang', 5.437, 100.31], ['Kedai Seberang', 'Butterworth', 'Penang', 5.399, 100.364], ['Mee Kuching Contoh', 'Padungan', 'Kuching', 1.557, 110.353], ['Kopi Kinabalu Contoh', 'Gaya Street', 'Kota Kinabalu', 5.984, 116.076], ['Selatan Contoh', 'Taman Pelangi', 'Johor Bahru', 1.483, 103.775], ['Lagenda Contoh', 'Kuah', 'Langkawi', 6.32, 99.853], ['Pulau Kecil Contoh', 'Selat', 'Penang', 5.406, 100.352]]
/** An island two kilometres off, with no bridge. Only the part about it has it on the list. */
const ISLET = 9
/** `list` leaves out places by their number. */
const sheet = (list = (i) => i !== ISLET) => loadBridge([[...HEAD], ...LIST.map(([name, area, city, lat, lng], i) => HEAD.map((h) => ({ id: 'fo-0000000' + i, name, area, city, lat, lng, category: 'food', cuisine: 'Malay', geo_confidence: 'high', visited: i === 1, visited_at: i === 1 ? '2026-12-02' : '', rating: i === 1 ? 4 : '', source_tabs: 'App' })[h] ?? '')).filter((_, i) => list(i))], { geo: { status: 'ZERO_RESULTS', results: [] } })
const KL = [3.14, 101.69], PENANG = [5.4164, 100.3327], KUCHING = [1.5574, 110.3439]
let bad = 0, b

/** The road service knows no road between the peninsula and Borneo. */
const roads = (r) => {
  const u = new URL(r.request().url()), q = u.pathname.split('/driving/')[1].split(';').map((x) => x.split(',').map(Number))
  const dry = ([lng]) => Math.abs(lng - 100.352) > 0.0001
  const m = (x, y) => (dry(x) && dry(y) && (x[0] < 107) === (y[0] < 107) ? Math.hypot(x[0] - y[0], x[1] - y[1]) * 147000 : null)
  const rows = (u.searchParams.get('sources') === '0' ? [q[0]] : q).map((x) => q.map((y) => m(x, y)))
  return r.fulfill({ json: u.pathname.includes('/table/') ? { code: 'Ok', distances: rows, durations: rows.map((x) => x.map((d) => (d === null ? null : d / 15))) } : { code: 'NoRoute', routes: [] }, headers: { 'access-control-allow-origin': '*' } })
}
async function open([lat, lng], { refuse, squares, list } = {}) {
  const g = sheet(list), c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kuala_Lumpur', permissions: refuse ? [] : ['geolocation'], geolocation: { latitude: lat, longitude: lng, accuracy: 18 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
  c.setDefaultTimeout(9000)
  await c.route('https://routing.openstreetmap.de/**', roads)
  await c.route('https://script.google.com/**', (r) => r.fulfill({ json: g.raw(r.request().postData()), headers: { 'access-control-allow-origin': '*' } }))
  if (squares) await c.route('**/places/my/*.txt', squares)
  await c.addInitScript((k) => localStorage.setItem('dekat.connection', JSON.stringify({ url: 'https://script.google.com/macros/s/ONE/exec', key: k })), g.key)
  const p = await c.newPage(), errs = [], files = []
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  p.on('request', (r) => { const m = r.url().match(/places\/my\/(.+)\.txt/); if (m) files.push(m[1]) })
  const text = async () => (await p.locator('body').innerText()).replace(/\s*\n+\s*/g, ' | ')
  Object.assign(p, {
    errs, files, text,
    go: async (to) => { await p.locator('nav[aria-label=Pages]').getByRole('button', { name: to, exact: true }).click(); await p.waitForTimeout(700) },
    until: async (so) => { for (let i = 0; i < 40; i++) { if (await so()) return true; await p.waitForTimeout(200) } return false },
    says: (re) => p.until(async () => re.test(await text())),
    move: ([la, ln]) => c.setGeolocation({ latitude: la, longitude: ln, accuracy: 20 }),
  })
  await p.goto(`http://localhost:${PORT}/`)
  return p
}
const order = async (p) => p.locator('.sheet-body li [data-place]').evaluateAll((l) => l.map((e) => e.dataset.place))
const FAR = /\b\d{3,} min/

const parts = {
  async home(p, ok, soon) {
    p = await open(KL)
    ok('in Kuala Lumpur the list begins there', await p.says(/Near Bangsar/) && await p.until(async () => (await order(p))[0] === 'fo-00000000'))
    await p.waitForTimeout(7000)
    soon('a list with places far away does not fetch the directory of those states by itself', p.files.every((f) => /^[23]-10[12]$/.test(f)), `${p.files.length} files: ${p.files.join(' ')}`)
    return p
  },
  async penang(p, ok, soon) {
    p = await open(PENANG)
    ok('in George Town the nearest is there', await p.says(/Near George Town/) && await p.until(async () => (await order(p))[0] === 'fo-00000002'))
    await p.go('Insights')
    ok('Insights is about there', await p.says(/From George Town/))
    await p.go('Discover')
    ok('Discover shows nothing from the Klang Valley', await p.says(/makan viral George Town/) && !/TTDI|Bangsar|Ara Damansara/.test(await p.text()))
    soon('Discover has places nearby', await p.locator('.sheet-body li').count() > 5)
    return p
  },
  async sea(p, ok, soon) {
    // Nothing of theirs is on Borneo.
    p = await open(KUCHING, { list: (i) => i !== 5 && i !== 6 && i !== ISLET })
    ok('in Kuching a place over the sea has a distance and no drive', await p.says(/\| 97\d km\. \| Kedai Lembah/))
    await p.go('Insights')
    await p.says(/From Padungan/)
    await p.waitForTimeout(1500)
    const t = await p.text()
    ok('Insights gives no minutes to a place that no road goes to', !/The nearest is [^|]*\d+ min/.test(t), t.match(/The nearest is[^|]*/)?.[0])
    ok('and says hours when it is hours', !FAR.test(t), t.match(FAR)?.[0])
    await p.go('Nearby')
    await p.getByRole('button', { name: 'Pick for me' }).click()
    await p.locator('dialog[open]').waitFor()
    await p.waitForTimeout(1200)
    const d = await p.locator('dialog[open]').innerText()
    ok('nor does Pick for me', !/\d+ minutes/.test(d) && /\d+ km/.test(d), d.match(/[^\n]*\d+ minutes/)?.[0])
    return p
  },
  /** Near, and still out of reach. */
  async island(p, ok) {
    p = await open(PENANG, { list: (i) => i === ISLET })
    ok('an island has its distance in the list', await p.says(/2\.\d km\. \| Pulau Kecil/))
    await p.go('Insights')
    ok('and is not in reach of a car', await p.says(/The nearest is Pulau Kecil Contoh, 2\.\d km away, and no road goes there\./), (await p.text()).match(/\d+ \| places? within[^|]*\|[^|]*\|[^|]*/)?.[0])
    return p
  },
  async move(p, ok) {
    p = await open(KL)
    await p.says(/Near Bangsar/)
    await p.go('Discover')
    ok('Discover begins with the Klang Valley there', await p.says(/Gula Camca/))
    await p.move(PENANG)
    ok('and follows to another state while it is open', await p.says(/makan viral George Town/) && !/Gula Camca/.test(await p.text()))
    await p.go('Nearby')
    ok('the list does too', await p.says(/Near George Town/))
    await p.move(KL)
    await p.go('Discover')
    ok('and both come back', await p.says(/Gula Camca/))
    return p
  },
  async area(p, ok, soon) {
    p = await open(KL)
    await p.getByRole('button', { name: /^Near Bangsar/ }).first().click()
    const d = p.locator('dialog[open]'), f = d.locator('input').first(), finds = async (q) => { await f.fill(q); await p.waitForTimeout(900); return d.locator('li button').count() }
    await f.waitFor()
    soon('an area can be found by its city', await finds('Kuching') > 0)
    soon('and a town with nothing saved in it can be chosen too', await finds('Ipoh') > 0)
    await finds('Padungan')
    await d.locator('li button', { hasText: 'Padungan' }).first().click()
    ok('a place in another state can be chosen by hand', await p.says(/Near Padungan/) && await p.until(async () => (await order(p))[0] === 'fo-00000005'))
    await p.go('Discover')
    ok('and Discover is about there, whatever the phone says', await p.says(/makan viral Padungan/) && !/Gula Camca/.test(await p.text()))
    return p
  },
  async refused(p, ok, soon) {
    p = await open([0, 0], { refuse: true })
    ok('with location off the app says how to go on', await p.says(/Choose an area/))
    await p.go('Discover')
    await p.says(/Trending now/)
    await p.waitForTimeout(800)
    const t = await p.text()
    soon('a list from the Klang Valley says that it is', !/TTDI/.test(t) || /Klang Valley/.test(t))
    return p
  },
  async signal(p, ok) {
    let n = 0
    p = await open(PENANG, { squares: (r) => (++n % 2 ? r.abort() : r.fulfill({ status: 404, body: '' })) })
    ok('with no directory for here the list still works', await p.says(/Near George Town/))
    for (const t of ['Discover', 'Insights', 'Been', 'Nearby']) { await p.go(t); await p.waitForTimeout(500) }
    ok('and so does every page', await p.says(/Warung Pulau/))
    return p
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const want = process.argv[2] ? process.argv.slice(2) : Object.keys(parts)
  await Promise.all([0, 1, 2].map(async () => {
    for (let k = want.shift(); k; k = want.shift()) {
      const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `${k}: ${what}`, more) }
      const soon = (what, yes, more = '') => console.log(yes ? '  ok ' : ' not yet', `${k}: ${what}${yes ? ' (this was a known fault: make it count now)' : ''}`, more)
      try {
        const p = await parts[k](null, ok, soon)
        ok('no errors', !p.errs.length, p.errs[0])
        if (OUT) await p.screenshot({ path: `${OUT}/away-${k}.png` })
        await p.context().close()
      } catch (e) { bad++; console.log('FAIL ', `${k}: stopped`, String(e).replace(/\s+/g, ' ').slice(0, 260)) }
    }
  }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
