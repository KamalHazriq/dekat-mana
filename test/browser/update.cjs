// update.cjs : needs the dist of an older version in out/old. A phone has the version before, with changes that wait to be sent, a photo and its own settings.
// Then it finds the new one: the notice shows, nothing changes before the tap, and after it everything is still there and the changes reach the sheet.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path')
const S = __dirname + '/'
let root = S + 'out/old', bad = 0
const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `update: ${what}`, more) }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' }
const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'geo_confidence', 'visited', 'visited_at', 'rating', 'source_tabs']
const row = (o) => HEAD.map((h) => ({ category: 'food', lat: 3.0755, lng: 101.6067, geo_confidence: 'high', visited: false, ...o })[h] ?? '')
const ROWS = [HEAD, row({ id: 'fo-00000001', name: 'Warung Satu' }), row({ id: 'fo-00000002', name: 'Warung Dua', lat: 3.08 }), row({ id: 'fo-00000003', name: 'Kedai Tiga', lat: 3.09 })]
const QUEUE = [{ type: 'add', row: { id: 'fo-0000000a', name: 'Kedai Baru', category: 'food', lat: 3.081, lng: 101.607, geo_confidence: 'high' } }, { type: 'update', ids: ['fo-00000002'], patch: { visited: true, visited_at: '2026-12-20', rating: 4 } }]
const SETTINGS = { theme: 'dark', colour: 'green', glass: false, filter: 'food', searches: ['ramen'], myName: 'Budi', passed: ['find:x'] }

http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]))
  if (f.endsWith('/')) f += 'index.html'
  if (!fs.existsSync(f)) return r.writeHead(404).end()
  r.setHeader('content-type', TYPES[path.extname(f)] || 'text/plain')
  r.setHeader('cache-control', 'no-store')
  r.end(fs.readFileSync(f))
}).listen(4191, '127.0.0.1', async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  try {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 } })
    c.setDefaultTimeout(20000)
    let reach = false
    const sent = []
    await c.route('https://script.google.com/**', (r) => {
      if (!reach) return r.abort()
      const m = r.request().postDataJSON()
      sent.push(...(m.action === 'many' ? m.ops.map((o) => o.action) : [m.action]))
      return r.fulfill({ json: { ok: true, data: m.action === 'sync' ? { rows: [...ROWS, row({ id: 'fo-0000000a', name: 'Kedai Baru', lat: 3.081 })], fresh: [], tabs: {}, who: '', owner: '' } : { said: (m.ops ?? []).map(() => '') } }, headers: { 'access-control-allow-origin': '*' } })
    })
    const p = await c.newPage(), errs = []
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
    await p.goto('http://localhost:4191/')
    await p.locator('.sheet-body li button').first().waitFor()
    await p.evaluate(async ([rows, queue, settings]) => {
      localStorage.setItem('dekat.connection', JSON.stringify({ url: 'https://script.google.com/macros/s/ONE/exec', key: 'a'.repeat(64) }))
      localStorage.setItem('dekat.list', JSON.stringify({ values: rows, readAt: 1, queue }))
      for (const [k, v] of Object.entries(settings)) localStorage.setItem(`dekat.${k}`, JSON.stringify(v))
      const g = document.createElement('canvas')
      g.width = g.height = 40
      g.getContext('2d').fillRect(0, 0, 40, 40)
      const blob = await new Promise((done) => g.toBlob(done, 'image/jpeg'))
      const db = await new Promise((done) => { const r = indexedDB.open('dekat', 1); r.onsuccess = () => done(r.result) })
      await new Promise((done) => { const t = db.transaction('pictures', 'readwrite'); t.objectStore('pictures').put({ id: 'fo-00000001', blob, fit: 'photo', credit: 'Your photo', page: '', own: true }); t.oncomplete = done })
      db.close()
    }, [ROWS, QUEUE, SETTINGS])
    await p.evaluate(() => navigator.serviceWorker.ready)
    await p.waitForTimeout(3000)
    await p.reload()
    await p.waitForTimeout(2500)
    const now = () => p.evaluate(async (keys) => {
      const list = JSON.parse(localStorage.getItem('dekat.list'))
      const db = await new Promise((done) => { const r = indexedDB.open('dekat'); r.onsuccess = () => done(r.result) })
      const photo = await new Promise((done) => { const r = db.transaction('pictures').objectStore('pictures').get('fo-00000001'); r.onsuccess = () => done(r.result) })
      db.close()
      return { js: [...document.scripts].map((s) => s.src.split('/').pop()).find((x) => /^index/.test(x)), waiting: list.queue.length, rows: list.values.length, photo: photo?.own ? photo.blob.size : 0, settings: Object.fromEntries(keys.map((k) => [k, JSON.parse(localStorage.getItem(`dekat.${k}`))])), names: [...document.querySelectorAll('.sheet-body li [data-place]')].map((x) => x.dataset.place).sort().join(), photoShown: !!document.querySelector('.sheet-body li img[src^="blob:"]'), dark: document.documentElement.dataset.theme, colour: document.documentElement.dataset.colour, connected: localStorage.getItem('dekat.connection') }
    }, Object.keys(SETTINGS))
    const before = await now()
    ok('the version before has it all', before.waiting === 2 && before.photo > 0 && before.photoShown && before.names.includes('fo-0000000a'), before.names)
    root = S + '../../dist'
    await p.reload()
    const notice = p.getByRole('button', { name: /New version ready/ })
    await notice.waitFor()
    await p.waitForTimeout(800)
    ok('the notice shows, and the old version stays until it is tapped', (await now()).js === before.js)
    await notice.click()
    await p.waitForFunction((js) => [...document.scripts].every((s) => !s.src.endsWith(js)), before.js)
    await p.locator('.sheet-body li [data-place]').first().waitFor()
    await p.waitForTimeout(2500)
    const after = await now()
    ok('a tap brings the new version', after.js !== before.js, `${before.js} to ${after.js}`)
    ok('the list and what waits are still there', after.names === before.names && after.waiting === 2 && after.rows === before.rows, `${after.waiting} waiting, ${after.names}`)
    ok('the photo too, and it shows', after.photo === before.photo && after.photoShown)
    ok('the settings too', JSON.stringify(after.settings) === JSON.stringify(before.settings) && after.dark === 'dark' && after.colour === 'green', JSON.stringify(after.settings))
    ok('and the connection', after.connected === before.connected)
    reach = true
    await p.evaluate(() => window.dispatchEvent(new Event('online')))
    await p.waitForTimeout(2500)
    ok('the changes then reach the sheet, once each', sent.join() === 'add,update,sync', sent.join())
    ok('and nothing waits any more', (await now()).waiting === 0)
    ok('the notice is gone', await notice.count() === 0)
    await c.setOffline(true)
    await p.reload()
    await p.waitForTimeout(2000)
    ok('the new version opens with no signal', (await now()).js === after.js && (await now()).names.length > 0)
    ok('no errors', !errs.length, errs[0])
  } catch (e) { bad++; console.log('STOPPED', String(e).slice(0, 400)) }
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})
