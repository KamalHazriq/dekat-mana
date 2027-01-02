// away-speed.cjs [port ...] : Discover and a search by name in three parts of Malaysia, with the processor slowed four times and made-up places on the list.
// Give the ports of two builds to compare them, for example `4173 4183` with the live version served on the second. They take turns, so a busy moment hits both.
// `away-speed.cjs parts` takes the work of the directory apart instead: how long the page does not answer in each of its jobs.
// Nothing may keep the page from answering for more than about 50 ms at a time: a finger feels that.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), S = __dirname + '/'
const parts = process.argv.includes('parts')
const ports = process.argv.slice(2).filter((a) => /^\d+$/.test(a))
if (!ports.length) ports.push('4173')
const TIMES = +(process.env.TIMES ?? 3)
/** Public towns. The book holds the Klang Valley's file always, and beside it the squares around the town. */
const TOWNS = {
  'Klang Valley': { latitude: 3.0733, longitude: 101.6067 },
  'George Town, one big square': { latitude: 5.4141, longitude: 100.3288 },
  'Taiping, four squares': { latitude: 4.8512, longitude: 100.7411 },
}
const middle = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]
const round = (o) => Object.entries(o).map(([n, l]) => `${n} ${l.includes(null) ? 'never' : Math.round(middle(l))}`).join(' | ')
/** The longest time no frame could be drawn and no tap answered. */
const WATCH = () => {
  window.worst = 0
  let last = performance.now()
  const c = new MessageChannel()
  c.port1.onmessage = () => { const t = performance.now(); window.worst = Math.max(window.worst, t - last); last = t; setTimeout(() => { last = performance.now(); c.port2.postMessage(0) }, 4) }
  c.port2.postMessage(0)
  window.long = []
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.long.push(Math.round(e.duration)))).observe({ type: 'longtask', buffered: true })
}
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const all = {}
  const add = (k, r) => { for (const [n, v] of Object.entries(r)) ((all[k] ??= {})[n] ??= []).push(v) }
  const open = async (port, where) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { ...TOWNS[where], accuracy: 18 }, serviceWorkers: 'block' })
    await require('./roads.cjs')(c)
    // Nothing from outside: only the work on the phone is measured.
    await c.route(/nominatim|photon|openfreemap|wikipedia|facebook|wikimedia/, (r) => r.abort())
    const p = await c.newPage(), cdp = await c.newCDPSession(p)
    await p.addInitScript(WATCH)
    const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6 }
    return { c, p, cdp, heap }
  }
  if (parts) {
    require('child_process').execFileSync('node', [path.join(S, 'many.cjs')])
    const entry = path.join(S, 'out/parts.ts')
    fs.writeFileSync(entry, `export * from '../../../src/data/directory'\nexport * from '../../../src/data/nearby'\n`)
    require('child_process').execFileSync('npx', ['esbuild', entry, '--bundle', '--format=iife', '--global-name=D', `--outfile=${S}out/parts.js`, '--log-level=error'], { cwd: path.join(S, '../..') })
    for (let i = 0; i < TIMES; i++) for (const where of Object.keys(TOWNS)) {
      const { c, p, cdp, heap } = await open(ports[0], where)
      await p.route('**/parts.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>parts</title>' }))
      await p.goto(`http://localhost:${ports[0]}/parts.html`)
      await p.addScriptTag({ path: S + 'out/parts.js' })
      const empty = await heap()
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      const at = { lat: TOWNS[where].latitude, lng: TOWNS[where].longitude }
      const job = (name, code) => p.evaluate(async ([name, code, at]) => {
        await new Promise((k) => setTimeout(k, 60))
        window.worst = 0
        const t = performance.now()
        await new Function('at', `return (async () => { ${code} })()`)(at)
        const took = performance.now() - t
        await new Promise((k) => setTimeout(k, 60))
        return [[name, took], [`${name}, page silent`, window.worst]]
      }, [name, code, at])
      const r = []
      r.push(...await job('read', 'window.book = await D.loadDirectory(at)'))
      r.push(...await job('town', 'await D.townNear(at)'))
      if (await p.evaluate(() => !!D.placesNearby)) r.push(...await job('nearby', "await D.placesNearby('food', at)"))
      // Every letter typed is a search of its own.
      for (const [name, area] of [['search', false], ['search with area', true]]) r.push(...await p.evaluate(async ([name, at, area]) => {
        let worst = 0, took = 0
        for (const q of ['nasi kandar line clear', 'kopi taman', 'roti canai bukit mertajam']) for (let n = 3; n <= q.length; n++) {
          await new Promise((k) => setTimeout(k, 15))
          window.worst = 0
          const t = performance.now()
          await (area ? D.searchWithArea : D.searchDirectory)(q.slice(0, n), at)
          took = Math.max(took, performance.now() - t)
          await new Promise((k) => setTimeout(k, 15))
          worst = Math.max(worst, window.worst)
        }
        return [[name, took], [`${name}, page silent`, worst]]
      }, [name, at, area]))
      r.push(...await job('names', 'await D.indexGently(book)'))
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
      r.push(['lines', await p.evaluate(() => book.rows.length)], ['memory MB', (await heap()) - empty])
      add(where, Object.fromEntries(r))
      await c.close()
    }
    console.log(`milliseconds, the middle one of ${TIMES} runs. Of a search, the slowest letter of three that are typed`)
    for (const [k, v] of Object.entries(all)) console.log(`${k}\n  ${round(v).replace(/ \| (?=\w+(?: with area)? \d)/g, '\n  ')}`)
    return b.close()
  }
  const [head, ...rows] = (require('child_process').execFileSync('node', [S + 'many.cjs']), JSON.parse(fs.readFileSync(S + 'out/many.json')).values)
  const run = async (port, where) => {
    const { c, p, cdp, heap } = await open(port, where)
    await p.addInitScript((v) => { if (!localStorage.getItem('dekat.fromFile')) { localStorage.setItem('dekat.fromFile', '1'); localStorage.setItem('dekat.list', JSON.stringify({ values: v, readAt: null, queue: [] })) } }, [head, ...rows])
    const book = []
    p.on('response', (r) => /\/places\/(klang|my)/.test(r.url()) && book.push(r.url()))
    const fresh = async () => { await p.goto(`http://localhost:${port}/`); await p.locator('nav button', { hasText: 'Discover' }).waitFor(); await p.waitForTimeout(3000); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await p.evaluate(() => { window.worst = 0; window.long = [] }) }
    const calm = async () => cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const r = {}
    // Discover, with nothing read yet.
    await fresh()
    let t = Date.now()
    await p.evaluate(() => [...document.querySelectorAll('nav button')].find((x) => x.textContent.trim().startsWith('Discover')).click())
    r['Discover first place'] = await p.locator('.sheet-body li button').first().waitFor({ timeout: 25000 }).then(() => Date.now() - t, () => null)
    // It is done when nothing has kept the page busy for two seconds.
    await p.evaluate(() => new Promise((done) => { let n = -1, same = 0; const i = setInterval(() => { if (long.length === n) same++; else { same = 0; n = long.length } if (same > 7) { clearInterval(i); done() } }, 250) }))
    r['Discover silent'] = await p.evaluate(() => window.worst)
    await calm()
    r['memory MB'] = await heap()
    // A search, again with nothing read yet, typed the way a thumb does. Discover would be open again, and would have read it.
    await p.evaluate(() => localStorage.setItem('dekat.tab', '"near"'))
    await fresh()
    t = Date.now()
    await p.getByRole('searchbox').focus()
    for (const ch of 'nasi kandar') { await p.keyboard.type(ch); await p.waitForTimeout(90) }
    const typed = Date.now()
    r['search first answer'] = await p.locator('.sheet-body button[aria-label^="Save "]').first().waitFor({ timeout: 25000 }).then(() => Date.now() - typed, () => null)
    await p.waitForTimeout(1500)
    r['search silent'] = await p.evaluate(() => window.worst)
    await p.evaluate(() => { window.worst = 0 })
    for (const ch of ' line clear') { await p.keyboard.type(ch); await p.waitForTimeout(90) }
    await p.waitForTimeout(1500)
    r['typing on silent'] = await p.evaluate(() => window.worst)
    r.files = new Set(book).size
    await c.close()
    return r
  }
  for (let i = 0; i < TIMES; i++) for (const where of Object.keys(TOWNS)) for (const port of ports) add(`${where}, port ${port}`, await run(port, where))
  console.log(`milliseconds, the middle one of ${TIMES} runs. "silent" is the longest time the page did not answer`)
  for (const [k, v] of Object.entries(all)) console.log(`${k}: ${round(v)}`)
  await b.close()
})().catch((e) => { console.log('STOPPED', String(e).slice(0, 600)); process.exit(1) })
