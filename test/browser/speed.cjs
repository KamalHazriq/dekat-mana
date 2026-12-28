// speed.cjs [port ...] : opening, scrolling the list and panning the map with the processor slowed four times, with 150 and 500 made-up places.
// Give the ports of two builds to compare them, for example `4173 4183` with the live version served on the second. They take turns, so a busy moment hits both.
const { chromium } = require('playwright'), fs = require('fs'), S = __dirname + '/'
const ports = process.argv[2] ? process.argv.slice(2) : ['4173']
require('child_process').execFileSync('node', [S + 'many.cjs'])
const [head, ...rows] = JSON.parse(fs.readFileSync(S + 'out/many.json')).values
const at = (n) => head.indexOf(n)
const big = [...rows]
for (let k = 1; big.length < 500; k++) for (const r of rows) {
  if (big.length >= 500) break
  const c = [...r]
  c[at('id')] = `yz-${String(big.length).padStart(8, '0')}`
  c[at('name')] = `${r[at('name')]} ${k + 1}`
  if (typeof c[at('lat')] === 'number') { c[at('lat')] += Math.sin(big.length * 7) * 0.02; c[at('lng')] += Math.cos(big.length * 5) * 0.02 }
  big.push(c)
}
const LISTS = { 150: rows, 500: big }
const middle = (l) => [...l].sort((a, b) => a - b)[l.length >> 1]
const TIMES = 3
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const all = {}
  const run = async (port, size) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block' })
    await require('./roads.cjs')(c)
    const p = await c.newPage(), cdp = await c.newCDPSession(p)
    await p.addInitScript(([k, v]) => {
      if (!localStorage.getItem('dekat.fromFile')) { localStorage.setItem('dekat.fromFile', '1'); localStorage.setItem('dekat.list', JSON.stringify({ values: v, readAt: null, queue: [] })) }
      window.long = []
      new PerformanceObserver((l) => l.getEntries().forEach((e) => window.long.push(e.duration))).observe({ type: 'longtask', buffered: true })
    }, [size, [head, ...LISTS[size]]])
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const work = async () => (await cdp.send('Performance.getMetrics')).metrics.filter((m) => /^(ScriptDuration|LayoutDuration|RecalcStyleDuration)$/.test(m.name)).reduce((n, m) => n + m.value * 1000, 0)
    await cdp.send('Performance.enable')
    const began = Date.now()
    await p.goto(`http://localhost:${port}/`)
    await p.locator('.sheet-body li [data-place]').first().waitFor()
    const first = Date.now() - began
    await p.waitForTimeout(4500)
    const opening = await work()
    const slowest = async (job) => { const w = await work(); await p.evaluate(() => { window.long = [] }); await job(); return [await work() - w, await p.evaluate(() => Math.max(0, ...window.long))] }
    const scroll = await slowest(async () => { for (let i = 0; i < 24; i++) { await p.evaluate(() => { [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert).scrollTop += 260 }); await p.waitForTimeout(60) } await p.waitForTimeout(400) })
    const pan = await slowest(async () => { await p.evaluate(() => { const m = window.dekatMap; m.jumpTo({ zoom: 11 }); let n = 0; return new Promise((done) => { const step = () => (n++ > 40 ? done() : (m.panBy([n % 2 ? 9 : 6, 4], { duration: 0 }), requestAnimationFrame(step))); step() }) }); await p.waitForTimeout(1500) })
    await c.close()
    return { first, opening, scroll: scroll[0], 'scroll worst': scroll[1], pan: pan[0], 'pan worst': pan[1] }
  }
  for (let i = 0; i < TIMES; i++) for (const size of [150, 500]) for (const port of ports) {
    const r = await run(port, size)
    for (const [k, v] of Object.entries(r)) ((all[`${size} places, port ${port}`] ??= {})[k] ??= []).push(v)
  }
  console.log(`milliseconds, the middle one of ${TIMES} runs. "first" is until a place shows, the others are work done, and "worst" the longest time the page did not answer`)
  for (const k of Object.keys(all).sort()) console.log(k, Object.entries(all[k]).map(([n, l]) => `${n} ${Math.round(middle(l))}`).join(' | '))
  await b.close()
})().catch((e) => { console.log('STOPPED', String(e).slice(0, 400)); process.exit(1) })
