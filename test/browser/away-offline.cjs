// away-offline.cjs [old] : a phone in a town far from the Klang Valley, with signal once and then in flight mode. With `old` it starts with the dist of an older version in out/old.
// Without a second visit, after an update, and with a square from an older release. All places on the list are made up; the town is a public one.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path')
const S = __dirname + '/', NOW = S + '../../dist'
let root = NOW, bad = 0, changed = null, off = false
const asked = []
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `away: ${what}`, more) }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' }
const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'geo_confidence']
const LIST = [HEAD, ['fo-00000001', 'Warung Satu', 'food', 5.42, 100.33, 'high'], ['fo-00000002', 'Warung Dua', 'food', 5.43, 100.32, 'high']]
const TOWN = { latitude: 5.4141, longitude: 100.3288, accuracy: 18 }
const SQUARE = '/places/my/5-100.txt'
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

http.createServer((q, r) => {
  const url = decodeURIComponent(q.url.split('?')[0])
  // Playwright's own flight mode does not reach what a service worker fetches, so the server hangs up as well.
  if (off) return q.socket.destroy()
  asked.push(url)
  let f = path.join(root, url)
  if (f.endsWith('/')) f += 'index.html'
  if (!fs.existsSync(f)) return r.writeHead(404).end()
  r.setHeader('content-type', TYPES[path.extname(f)] || 'text/plain')
  r.setHeader('cache-control', 'no-cache')
  r.end(changed && url === SQUARE ? changed : fs.readFileSync(f))
}).listen(4192, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const phone = async () => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: TOWN, timezoneId: 'Asia/Kuala_Lumpur' })
    c.setDefaultTimeout(20000)
    await c.addInitScript((v) => { if (!localStorage.getItem('dekat.fromFile')) { localStorage.setItem('dekat.fromFile', '1'); localStorage.setItem('dekat.list', JSON.stringify({ values: v, readAt: null, queue: [] })) } }, LIST)
    return [c, await c.newPage()]
  }
  const go = (p) => p.goto('http://localhost:4192/').then(() => p.locator('nav button', { hasText: 'Discover' }).waitFor())
  const flight = async (c, on) => { off = on; await c.setOffline(on) }
  /** What a search by name finds that is not on the list. */
  const search = async (p, words) => {
    await p.locator('nav button', { hasText: 'Nearby' }).click().catch(() => {})
    await p.getByRole('searchbox').fill(words)
    const first = p.locator('.sheet-body button[aria-label^="Save "]').first()
    await first.waitFor({ timeout: 12000 }).catch(() => {})
    const got = await p.locator('.sheet-body button[aria-label^="Save "]').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label').slice(5).replace(/ to your list$/, '')))
    await p.getByRole('searchbox').fill('')
    return got
  }
  const discover = async (p) => {
    await p.locator('nav button', { hasText: 'Discover' }).click()
    await wait(4000)
    return p.locator('.sheet-body').first().innerText().then((t) => t.replace(/\s+/g, ' '))
  }
  const kept = (p) => p.evaluate(async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) if (/\/places\//.test(r.url)) out.push(`${n.replace(/-http.*/, '')}:${r.url.split('/places/')[1]}`); return out.sort() })
  const inFlight = async (c, p, when) => {
    await flight(c, true)
    await p.reload().catch(() => {})
    await wait(2500)
    const found = await search(p, 'line clear')
    ok(`${when}, a search in flight mode finds a shop of this town`, found.some((n) => /line clear/i.test(n)), found.slice(0, 3).join(', '))
    const head = await discover(p)
    ok(`${when}, Discover in flight mode knows the town`, /George Town/i.test(head), (head.match(/.{0,30}George Town.{0,20}/i) ?? [head.slice(0, 80)])[0])
  }
  try {
    {
      const [c, p] = await phone()
      await go(p)
      await wait(16000)
      ok('one visit, with nothing searched, keeps the square', (await kept(p)).some((k) => /5-100/.test(k)), (await kept(p)).join(' '))
      await inFlight(c, p, 'after one visit')
      await flight(c, false)
      // The next release has one more shop in this square.
      const lines = fs.readFileSync(path.join(NOW, SQUARE), 'utf8').split('\n')
      const row = lines.find((l) => /line clear/i.test(l)).split('\t')
      changed = [...lines, ['Kedai Contoh Ujian', ...row.slice(1)].join('\t')].join('\n')
      await go(p)
      await wait(1500)
      await search(p, 'kedai contoh ujian')
      await wait(3000)
      await p.reload()
      await wait(2000)
      const again = await search(p, 'kedai contoh ujian')
      ok('a square of an older release is renewed by the second visit', again.some((n) => /Contoh Ujian/.test(n)), again.slice(0, 3).join(', '))
      await flight(c, true)
      await p.reload().catch(() => {})
      await wait(2000)
      ok('and the new one is there in flight mode', (await search(p, 'kedai contoh ujian')).some((n) => /Contoh Ujian/.test(n)))
      await flight(c, false)
      changed = null
      await c.close()
    }
    if (process.argv.includes('old')) {
      root = S + 'out/old'
      const [c, p] = await phone()
      await go(p)
      await p.evaluate(() => navigator.serviceWorker.ready)
      await wait(3000)
      await p.reload()
      await wait(11000)
      const had = await kept(p)
      root = NOW
      await p.reload()
      const notice = p.getByRole('button', { name: /New version ready/ })
      await notice.waitFor()
      await wait(800)
      await notice.click()
      await wait(16000)
      const has = await kept(p)
      ok('the live version, updated, keeps the Klang Valley and fetches the square', had.every((k) => has.includes(k)) && has.some((k) => /5-100/.test(k)), `${had.join(' ')} > ${has.join(' ')}`)
      await inFlight(c, p, 'after an update from the live version')
      await flight(c, false)
      await c.close()
    }
  } catch (e) { bad++; console.log('STOPPED', String(e).slice(0, 400)) }
  console.log(bad ? `${bad} wrong` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})
