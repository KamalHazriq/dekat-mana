// away-audit.cjs [part...] : a made-up list spread over Malaysia, seen from several states, on a phone. About a minute.
// Parts: home penang sea island move area refused signal flown old lost day longday together half laptop dark. "not yet" marks a fault that is known and not repaired. It does not count, and says so when it is right.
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
async function open([lat, lng], { refuse, squares, list, last, gps, size, dark, sw, port = PORT } = {}) {
  const g = sheet(list), c = await b.newContext({ ...(size ? { viewport: size } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), colorScheme: dark ? 'dark' : 'light', timezoneId: 'Asia/Kuala_Lumpur', permissions: refuse ? [] : ['geolocation'], geolocation: { latitude: lat, longitude: lng, accuracy: 18 }, serviceWorkers: sw ? 'allow' : 'block', reducedMotion: 'reduce' })
  c.setDefaultTimeout(9000)
  await c.route('https://routing.openstreetmap.de/**', roads)
  await c.route('https://script.google.com/**', (r) => r.fulfill({ json: g.raw(r.request().postData()), headers: { 'access-control-allow-origin': '*' } }))
  if (squares) await c.route('**/places/my/*.txt', squares)
  await c.addInitScript((k) => localStorage.setItem('dekat.connection', JSON.stringify({ url: 'https://script.google.com/macros/s/ONE/exec', key: k })), g.key)
  // Where the phone was some hours ago, and a GPS that takes its time or gives up.
  if (last) await c.addInitScript(([la, ln, hours]) => localStorage.getItem('dekat.lastFix') || localStorage.setItem('dekat.lastFix', JSON.stringify({ lat: la, lng: ln, accuracy: 20, at: Date.now() - hours * 3600_000 })), last)
  if (gps) await c.addInitScript((how) => {
    const g = navigator.geolocation, real = g.watchPosition.bind(g)
    g.watchPosition = (yes, no, o) => { setTimeout(() => (how === 'lost' ? no({ code: 3, PERMISSION_DENIED: 1 }) : real(yes, no, o)), how === 'lost' ? 300 : 5000); return 0 }
  }, gps)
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
  await p.goto(`http://localhost:${port}/`)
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
    p = await open(PENANG, { list: (i) => i === ISLET || i === 2 || i === 3 })
    ok('an island has its distance in the list', await p.says(/2\.\d km\. \| Pulau Kecil/))
    await p.go('Insights')
    ok('and is not in reach of a car', await p.says(/\| 2 \| places within/), (await p.text()).match(/\d+ \| places? within[^|]*/)?.[0])
    await p.getByRole('button', { name: 'Plan a day' }).waitFor()
    await p.go('Nearby')
    await p.getByRole('button', { name: 'Plan and share' }).click()
    await p.getByRole('button', { name: /^Choose together/ }).click()
    const d = p.locator('dialog[open]')
    await d.getByLabel('How far').selectOption('20')
    ok('nor dealt among the cards that are', await d.getByRole('button', { name: 'Deal 2 cards' }).isVisible(), (await d.innerText()).match(/Deal \d+ cards/)?.[0])
    await d.getByLabel('How far').selectOption('any')
    ok('but it is at any distance', await d.getByRole('button', { name: 'Deal 3 cards' }).isVisible())
    await p.context().close()
    p = await open(PENANG, { list: (i) => i === ISLET })
    await p.says(/2\.\d km\. \| Pulau Kecil/)
    await p.go('Insights')
    ok('alone on the list, Insights says why', await p.says(/The nearest is Pulau Kecil Contoh, 2\.\d km away, and no road goes there\./))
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
  /** Off a plane: an hour ago it was in Kuala Lumpur. */
  async flown(p, ok) {
    p = await open(KUCHING, { last: [...KL, 1], gps: 'slow' })
    ok('until the phone knows, it says that the position is the last one', await p.says(/Last near Bangsar/) && /Checking where you are now/.test(await p.text()), (await p.text()).slice(0, 200))
    ok('and then it is about where they landed', await p.says(/Near Padungan/) && await p.until(async () => (await order(p))[0] === 'fo-00000005'))
    await p.go('Discover')
    ok('with nothing left from before', await p.says(/makan viral Padungan/) && !/Bangsar|TTDI/.test(await p.text()))
    return p
  },
  async old(p, ok) {
    p = await open(KUCHING, { last: [...KL, 7], gps: 'slow' })
    await p.waitForTimeout(2500)
    ok('a position from seven hours ago is not used', !/Bangsar \|/.test((await p.text()).slice(0, 300)) && (await order(p)).length === 0, (await p.text()).slice(0, 200))
    ok('and the right one is when it comes', await p.says(/Near Padungan/))
    return p
  },
  async lost(p, ok) {
    p = await open(KUCHING, { last: [...PENANG, 2], gps: 'lost' })
    ok('with no signal it says so, and from when the position is', await p.says(/No GPS signal, last seen 2 h/), (await p.text()).slice(0, 200))
    return p
  },
  async day(p, ok) {
    p = await open(KUCHING)
    await p.says(/Near Padungan/)
    await p.getByRole('button', { name: 'Plan and share' }).click()
    await p.getByRole('button', { name: /^Plan a day out/ }).click()
    const d = p.locator('dialog[open]')
    const first = await d.locator('li label').first().innerText()
    ok('the nearest is first to choose', /Mee Kuching/.test(first), first.replace(/\s+/g, ' '))
    for (const n of ['Mee Kuching Contoh', 'Kedai Lembah']) await d.getByText(n, { exact: true }).click()
    await d.getByRole('button', { name: 'Put 2 in order' }).click()
    await p.says(/Done around/)
    const t = (await d.innerText()).replace(/\s*\n+\s*/g, ' | ')
    ok('a day out has no drive over the sea', /\d{3} km, no road \| Kedai Lembah/.test(t) && !/\d{3,} min|\d h( \d+ min)? drive/.test(t), t.match(/[^|]*Kedai Lembah/)?.[0])
    ok('and says why there is no time', /No road goes from Mee Kuching Contoh to Kedai Lembah/.test(t) && !/Done around|guesses/.test(t))
    if (OUT) await p.screenshot({ path: `${OUT}/away-day-plan.png` })
    return p
  },
  /** Long drives on dry land, where the minutes are right and hard to read. */
  async longday(p, ok) {
    p = await open(PENANG)
    await p.says(/Near George Town/)
    await p.getByRole('button', { name: 'Plan and share' }).click()
    await p.getByRole('button', { name: /^Plan a day out/ }).click()
    const d = p.locator('dialog[open]')
    for (const n of ['Warung Pulau', 'Kedai Lembah']) await d.getByText(n, { exact: true }).click()
    await d.getByRole('button', { name: 'Put 2 in order' }).click()
    await p.says(/Done around/)
    const t = await d.innerText()
    ok('a day out says hours when it is hours', !/\d{3,} min/.test(t), t.match(/\d{3,} min[^\n]*/)?.[0])
    return p
  },
  async together(p, ok) {
    p = await open(KUCHING)
    await p.says(/Near Padungan/)
    await p.getByRole('button', { name: 'Plan and share' }).click()
    await p.getByRole('button', { name: /^Choose together/ }).click()
    const d = p.locator('dialog[open]')
    ok('alone in a town there is nothing to choose between', await d.getByRole('button', { name: 'Not enough places that close' }).isDisabled())
    await d.getByLabel('How far').selectOption('any')
    await d.getByRole('button', { name: /^Deal \d+ cards/ }).click()
    await p.waitForTimeout(1500)
    const seen = []
    for (let i = 0; i < 9 && !/You said yes/.test(await d.innerText()); i++) { seen.push(await d.innerText()); await d.getByRole('button', { name: 'Yes', exact: true }).click(); await p.waitForTimeout(500) }
    const far = seen.join(' ').match(/\b\d{3,}\s*min[^\n]*/)
    ok('the cards give no minutes over the sea', seen.length > 3 && !far, `${seen.length} cards ${far?.[0] ?? ''}`)
    return p
  },
  /** The line goes dead in the middle of a file. With the service worker, which must not keep the half. */
  async half(p, ok, soon) {
    const http = require('http'), fs = require('fs'), cuts = {}
    const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' }
    /** Which files are cut. */
    let cut = /\/places\/my\//
    const s = http.createServer((q, a) => {
      const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(R, 'dist', u === '/' ? 'index.html' : u)
      if (!fs.existsSync(f)) { a.writeHead(404); return a.end() }
      const body = fs.readFileSync(f)
      a.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'content-length': body.length })
      if (!cut.test(u)) return a.end(body)
      cuts[u] = (cuts[u] ?? 0) + 1
      a.write(body.subarray(0, body.length >> 1), () => setTimeout(() => a.destroy(), 200))
    })
    await new Promise((y) => s.listen(0, '127.0.0.1', y))
    try {
      // A name that is in the second half of a file and nowhere else, so finding it means that all of it was read.
      const lines = fs.readFileSync(path.join(R, 'dist/places/my/5-100.txt'), 'utf8').split('\n').slice(1)
      const count = (n) => lines.filter((l) => l.toLowerCase().includes(n.toLowerCase())).length
      const name = lines.slice(Math.floor(lines.length * 0.8)).map((l) => l.split('\t')[0]).find((n) => /^[A-Za-z]{6,} [A-Za-z]{6,}( [A-Za-z]{4,})?$/.test(n) && count(n) === 1)
      p = await open(PENANG, { port: s.address().port, sw: true })
      await p.says(/Near George Town/)
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1))
      await p.reload()
      await p.says(/Near George Town/)
      const q = p.locator('input[type=search]').first()
      // In the results, and not in the words that offer to look elsewhere.
      const there = async () => (await p.locator('section ul.card li').allInnerTexts()).some((t) => t.includes(name))
      const look = async () => { await q.fill(''); await p.waitForTimeout(500); await q.fill(name) }
      await look()
      await p.waitForTimeout(3000)
      ok('half a file of a state finds nothing and breaks nothing', Object.keys(cuts).length > 0 && !(await there()), Object.entries(cuts).map((x) => x.join(' x')).join(', '))
      const kept = await p.evaluate(async () => (await (await caches.open('directory')).keys()).map((r) => r.url.split('/places/')[1]))
      ok('and no half is kept', !kept.some((k) => /^my/.test(k)), kept.join(' '))
      cut = /^$/
      await look()
      ok('with the signal back the same search finds it, without opening the app again', await p.until(there))
      // The other way round, on a phone that never had the big file.
      await p.context().close()
      cut = /\/places\/klang/
      p = await open(PENANG, { port: s.address().port })
      await p.says(/Near George Town/)
      await p.locator('input[type=search]').first().fill(name)
      soon('without the file of the Klang Valley a search in George Town still finds what is there', await p.until(there), `klang-valley.txt asked for ${cuts['/places/klang-valley.txt']} times`)
      return p
    } finally { s.close(); s.closeAllConnections?.() }
  },
  async laptop(p, ok) {
    p = await open(PENANG, { size: { width: 1440, height: 900 } })
    ok('on a laptop the nearest is there too', await p.says(/Near George Town/) && await p.until(async () => (await order(p))[0] === 'fo-00000002'))
    await p.waitForTimeout(3000)
    const at = await p.evaluate(() => window.dekatMap?.getCenter().toArray())
    ok('and the map is over it', at && Math.hypot(at[0] - PENANG[1], at[1] - PENANG[0]) < 0.3, String(at))
    for (const t of ['Discover', 'Insights', 'Been', 'Nearby']) {
      await p.go(t)
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (OUT) await p.screenshot({ path: `${OUT}/away-laptop-${t}.png` })
      ok(`${t} fits`, over <= 0, `${over}`)
    }
    return p
  },
  async dark(p, ok) {
    p = await open(KUCHING, { dark: true })
    ok('in the dark it works as well', await p.says(/Near Padungan/))
    for (const t of ['Discover', 'Insights', 'Nearby']) { await p.go(t); await p.waitForTimeout(800); if (OUT) await p.screenshot({ path: `${OUT}/away-dark-${t}.png` }) }
    ok('on a dark page', await p.evaluate(() => { const [r, g, l] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return r + g + l < 200 }))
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
