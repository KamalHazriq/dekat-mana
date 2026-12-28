// spots.cjs [part] : several places on one spot of the map can each be opened. Parts: open full look large beside way stand. Uses the real map, so it needs a way to tiles.openfreemap.org.
const { chromium } = require('playwright')
const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'geo_confidence', 'visited', 'rating']
const row = (i, name, category, lat, lng, visited = false, rating = '') => [`fo-${String(i).padStart(8, '0')}`, name, category, lat, lng, 'high', visited, rating]
const TWO = [3.0755, 101.6055], THREE = [3.0712, 101.609], MANY = [3.078, 101.612], BEEN = [3.09, 101.62], ONE = [3.0761, 101.6095]
const NAMES = { two: ['Warung Satu', 'Kedai Dua'], three: ['Studio Tiga', 'Galeri Empat', 'Rumah Makan Lima Yang Namanya Panjang Sekali'], many: Array.from({ length: 9 }, (_, i) => `Kopi Tingkat ${i + 1}`), been: ['Roti Tujuh', 'Nasi Lapan'] }
const ROWS = [HEAD, row(1, NAMES.two[0], 'food', ...TWO), row(2, NAMES.two[1], 'cafe', ...TWO), ...['date', 'activity', 'food'].map((c, i) => row(3 + i, NAMES.three[i], c, ...THREE)), ...NAMES.many.map((n, i) => row(20 + i, n, 'cafe', ...MANY)), row(6, 'Kopi Enam', 'cafe', ...ONE), row(7, NAMES.been[0], 'cafe', ...BEEN, true, 4), row(8, NAMES.been[1], 'food', ...BEEN, true, 5)]
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, LAPTOP = { viewport: { width: 1440, height: 860 } }
let b, bad = 0
const say = (part) => (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `${part}: ${what}`, more) }

async function open(shape, { dark = false, colour = 'red', letters = '' } = {}) {
  const c = await b.newContext({ timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block', colorScheme: dark ? 'dark' : 'light', ...shape })
  c.setDefaultTimeout(8000)
  await require('./roads.cjs')(c)
  await c.route(/facebook|wikipedia|wikimedia/, (r) => r.abort())
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)))
  await p.addInitScript(([list, colour]) => {
    if (localStorage.getItem('dekat.fromFile')) return
    localStorage.setItem('dekat.fromFile', '1')
    localStorage.setItem('dekat.colour', JSON.stringify(colour))
    localStorage.setItem('dekat.list', list)
  }, [JSON.stringify({ values: ROWS, readAt: null, queue: [] }), colour])
  await p.goto('http://localhost:4173/')
  if (letters) await p.addStyleTag({ content: `html{font-size:${letters}!important}` })
  await p.waitForFunction(() => window.dekatMap?.getLayer('tag') && window.dekatMap.loaded(), null, { timeout: 20000 })
  await p.waitForTimeout(800)
  p.touch = Boolean(shape.hasTouch)
  return p
}
const press = (p, l) => (p.touch ? l.tap() : l.click())
/** Brings a spot into the free part of the map and taps it. */
async function tapSpot(p, [lat, lng], move = true) {
  const at = await p.evaluate(async ([lat, lng, move]) => {
    const m = window.dekatMap, bar = document.querySelector('.top-bar').getBoundingClientRect()
    const beside = matchMedia('(min-width: 860px), (min-width: 560px) and (max-height: 500px)').matches
    const boards = [...document.querySelectorAll('.sheet-scroll')].filter((e) => !e.inert).map((e) => e.querySelector('.sheet-body').getBoundingClientRect().top)
    const free = beside ? [bar.right, 0, innerWidth, innerHeight] : [0, bar.bottom, innerWidth, Math.min(...boards)]
    if (move) {
      m.jumpTo({ center: [lng, lat], zoom: 16 })
      const q = m.project([lng, lat])
      m.panBy([q.x - (free[0] + free[2]) / 2, q.y - (free[1] + free[3]) / 2], { duration: 0 })
      await new Promise((ok) => setTimeout(ok, 500))
    }
    const q = m.project([lng, lat])
    // With very large letters the map's credits may lie on the pin. Then its tag is what a finger goes for, over or under it.
    return [[q.x, q.y], [q.x, q.y + 34], [q.x, q.y - 34]].find(([x, y]) => document.elementFromPoint(x, y)?.closest('.maplibregl-canvas-container')) ?? [q.x, q.y]
  }, [lat, lng, move])
  await (p.touch ? p.touchscreen.tap(...at) : p.mouse.click(...at))
  await p.waitForTimeout(500)
  return at
}
/** The card on the map, or the form that takes its place where the map has no room. */
const list = (p) => p.locator('[role=group][aria-label$="places here"], dialog[open][aria-label$="places here"]')
const title = (p) => p.locator('article h2').innerText({ timeout: 3000 }).catch(() => '')
const back = async (p) => { await p.goBack(); await p.waitForTimeout(900) }
async function each(p, ok, what, spot, names) {
  const got = []
  for (const n of names) {
    await tapSpot(p, spot)
    await press(p, list(p).getByRole('button', { name: n })).catch(() => {})
    await p.waitForTimeout(500)
    got.push(await title(p))
    if (got.at(-1)) await back(p)
  }
  ok(what, names.every((n, i) => got[i] === n), got.join(', '))
}

const parts = {
  async open(ok) {
    for (const [shape, name] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
      const p = await open(shape)
      await each(p, ok, `${name}: both of two`, TWO, NAMES.two)
      await each(p, ok, `${name}: all of three`, THREE, NAMES.three)
      await tapSpot(p, ONE)
      ok(`${name}: one by itself opens at once`, await title(p) === 'Kopi Enam')
      await back(p)
      await tapSpot(p, TWO)
      const shown = await list(p).count()
      await p.keyboard.press('Escape')
      await p.waitForTimeout(300)
      const gone = await list(p).count()
      await tapSpot(p, TWO)
      await p.evaluate(() => window.dekatMap.panBy([60, 0], { duration: 0 }))
      await p.waitForTimeout(300)
      ok(`${name}: Escape and moving the map close it`, shown === 1 && gone === 0 && await list(p).count() === 0)
      await press(p, p.getByRole('button', { name: 'Been', exact: true }))
      await p.waitForTimeout(1500)
      await each(p, ok, `${name}: both on Been`, BEEN, NAMES.been)
      ok(`${name}: no errors`, !p.errs.length, p.errs[0])
      await p.context().close()
    }
  },
  /** Nine on one spot: the card scrolls, and the map under it stays where it is. */
  async full(ok) {
    for (const [shape, name] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
      const p = await open(shape)
      await tapSpot(p, MANY)
      const card = list(p), box = await card.boundingBox()
      const view = () => p.evaluate(() => JSON.stringify([window.dekatMap.getCenter(), window.dekatMap.getZoom()]))
      const top = () => card.evaluate((e) => [...e.querySelectorAll('div')].find((x) => x.scrollHeight > x.clientHeight + 4)?.scrollTop ?? -1)
      const before = await view(), x = box.x + box.width / 2, y = box.y + box.height - 30
      if (p.touch) {
        const d = await p.context().newCDPSession(p)
        await d.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        for (let i = 1; i <= 10; i++) { await d.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 12 }] }); await p.waitForTimeout(16) }
        await d.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else { await p.mouse.move(x, y); await p.mouse.wheel(0, 150) }
      await p.waitForTimeout(700)
      ok(`${name}: nine places scroll in the card`, await top() > 40, `${await top()} px, card ${Math.round(box.height)} px tall`)
      ok(`${name}: and the map stays where it was`, await view() === before && await card.count() === 1)
      await press(p, card.getByRole('button', { name: 'Kopi Tingkat 9' }))
      await p.waitForTimeout(500)
      ok(`${name}: the last one opens`, await title(p) === 'Kopi Tingkat 9', await title(p))
      ok(`${name}: no errors`, !p.errs.length, p.errs[0])
      await p.context().close()
    }
  },
  /** While one is open, the others on its spot can be reached. */
  async beside(ok) {
    for (const [shape, name] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
      const p = await open(shape)
      await tapSpot(p, TWO)
      await press(p, list(p).getByRole('button', { name: 'Kedai Dua' }))
      await p.waitForTimeout(1600)
      await tapSpot(p, TWO, false)
      ok(`${name}: with one of two open, a tap there opens the other`, await title(p) === 'Warung Satu', await title(p))
      await back(p)
      await tapSpot(p, THREE)
      await press(p, list(p).getByRole('button', { name: 'Galeri Empat' }))
      await p.waitForTimeout(1600)
      await tapSpot(p, THREE, false)
      const lines = await list(p).getByRole('button').allInnerTexts()
      ok(`${name}: with one of three open, a tap there lists the other two`, lines.filter((l) => /Studio Tiga|Rumah Makan Lima/.test(l)).length === 2 && !lines.some((l) => /Galeri Empat/.test(l)), lines.length)
      await press(p, list(p).getByRole('button', { name: 'Studio Tiga' })).catch(() => {})
      await p.waitForTimeout(700)
      ok(`${name}: and one of them opens`, await title(p) === 'Studio Tiga', await title(p))
      ok(`${name}: no errors`, !p.errs.length, p.errs[0])
      await p.context().close()
    }
  },
  /** Every colour, light and dark. The card is one plain colour, so its own colours are what is seen. */
  async look(ok) {
    for (const dark of [false, true]) for (const colour of ['red', 'blue', 'green', 'pink', 'black']) {
      const p = await open(PHONE, { dark, colour })
      await tapSpot(p, THREE)
      await p.waitForTimeout(300)
      const low = await list(p).evaluate((card) => {
        const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        const rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data] }
        const light = (c) => { const [r, v, b] = c.slice(0, 3).map((x) => (x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * v + 0.0722 * b }
        const ground = rgb(getComputedStyle(card).backgroundColor)
        if (ground[3] !== 255) return [0, 'the card is not solid']
        const all = [...card.querySelectorAll('b, span')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => {
          const [a, z] = [light(rgb(getComputedStyle(e).color)), light(ground)].sort((x, y) => y - x)
          return [(a + 0.05) / (z + 0.05), e.textContent.trim().slice(0, 20)]
        })
        return all.sort((a, z) => a[0] - z[0])[0]
      })
      ok(`${colour} ${dark ? 'dark' : 'light'}: every word is at least 4.5 to 1`, low[0] >= 4.5, `${low[0].toFixed(1)} "${low[1]}"`)
      if (colour === 'blue') await p.screenshot({ path: `${__dirname}/out/spots-blue-${dark ? 'dark' : 'light'}.png` })
      await p.context().close()
    }
  },
  /** Letters twice the size. */
  async large(ok) {
    for (const [w, h] of [[320, 568], [390, 844], [844, 390]]) {
      const p = await open({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }, { letters: '200%' })
      await tapSpot(p, THREE)
      await p.screenshot({ path: `${__dirname}/out/spots-${w}.png` })
      const seen = await list(p).evaluateAll((l) => l.map((e) => {
        const r = e.getBoundingClientRect(), b = [...e.querySelectorAll('li button')].filter((x) => { const q = x.getBoundingClientRect(), y = q.top + Math.min(q.height / 2, 30), hit = document.elementFromPoint(q.left + 20, y); return x.contains(hit) })
        return { in: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, whole: [...e.querySelectorAll('li button, p')].every((x) => x.scrollWidth <= x.clientWidth + 1), free: b.length, how: e.tagName }
      })[0])
      ok(`${w} x ${h}: the list is on the screen, and nothing is cut at its side`, seen?.in && seen.whole, JSON.stringify(seen))
      ok(`${w} x ${h}: at least one place can be tapped at once`, seen?.free >= 1, seen?.free)
      await each(p, ok, `${w} x ${h}: all three open`, THREE, NAMES.three)
      ok(`${w} x ${h}: no errors`, !p.errs.length, p.errs[0])
      await p.context().close()
    }
  },
  /** Back closes the list first. */
  async way(ok) {
    const p = await open(PHONE)
    const url = p.url(), home = () => p.evaluate(() => Boolean(window.dekatMap))
    await tapSpot(p, TWO)
    const shown = await list(p).count()
    await back(p)
    ok('Back closes the list and stays in Dekat', shown === 1 && p.url() === url && await home() && await list(p).count() === 0, p.url())
    if (p.url() !== url) return
    await tapSpot(p, THREE)
    await press(p, list(p).getByRole('button', { name: 'Galeri Empat' }))
    await p.waitForTimeout(1600)
    await tapSpot(p, THREE, false)
    const both = await list(p).count()
    await back(p)
    ok('with a place open, Back closes the list and leaves the place', both === 1 && await list(p).count() === 0 && await title(p) === 'Galeri Empat', await title(p))
    await back(p)
    ok('and once more closes the place', await title(p) === '' && p.url() === url, await title(p))
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
  },
  /** The list stands clear of the panel, whatever happened before it opened and whatever happens to the screen. */
  async stand(ok) {
    const p = await open(PHONE)
    // Pulled up or down, the panel never lies on half of the list.
    for (const to of [0, 9999]) {
      await tapSpot(p, TWO)
      const was = await list(p).count()
      await p.evaluate((to) => [...document.querySelectorAll('.sheet-scroll')].find((e) => !e.inert).scrollTo({ top: to, behavior: 'smooth' }), to)
      await p.waitForTimeout(900)
      const lies = await p.evaluate(() => {
        const c = document.querySelector('[role=group][aria-label$="places here"]')?.getBoundingClientRect()
        const s = [...document.querySelectorAll('.sheet-scroll')].find((e) => !e.inert).querySelector('.sheet-body').getBoundingClientRect()
        return c ? Math.round(c.bottom - s.top) : null
      })
      ok(`the panel pulled ${to ? 'up' : 'down'} does not lie on the list`, was === 1 && (lies === null || lies <= 0), lies)
      await p.evaluate(() => window.dekatMap.panBy([1, 0], { duration: 0 }))
      await p.evaluate(() => [...document.querySelectorAll('.sheet-scroll')].find((e) => !e.inert).scrollTo({ top: 200, behavior: 'instant' }))
      await p.waitForTimeout(300)
    }
    // With a place open the list of all places waits unseen behind it, and measures itself again when its minutes change.
    await tapSpot(p, THREE)
    await press(p, list(p).getByRole('button', { name: 'Galeri Empat' }))
    await p.waitForTimeout(1600)
    await tapSpot(p, THREE, false)
    const opened = await list(p).count()
    const unseen = await p.evaluate(() => { const e = [...document.querySelectorAll('.sheet-scroll')].find((e) => e.inert); e?.scrollTo({ top: 9999, behavior: 'instant' }); return e ? Math.round(e.scrollTop) : -1 })
    await p.waitForTimeout(400)
    ok('a panel that is not seen does not close it', opened === 1 && unseen > 0 && await list(p).count() === 1, `${opened} open, scrolled to ${unseen}, ${await list(p).count()} left`)
    await back(p)
    await back(p)
    await tapSpot(p, TWO)
    await p.setViewportSize({ width: 844, height: 390 })
    await p.waitForTimeout(900)
    ok('a phone that is turned closes it', await list(p).count() === 0, await list(p).count())
    ok('no errors', !p.errs.length, p.errs[0])
    await p.context().close()
    // Opened as a form where there was no room, and then again where there is.
    const q = await open({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true }, { letters: '200%' })
    await tapSpot(q, MANY)
    const form = await q.locator('dialog[open]').count()
    await back(q)
    await q.setViewportSize({ width: 390, height: 844 })
    await q.addStyleTag({ content: 'html{font-size:16px!important}' })
    await q.waitForTimeout(1200)
    const where = async () => { await tapSpot(q, MANY); const r = await list(q).boundingBox(); await q.keyboard.press('Escape'); await q.waitForTimeout(400); return r && [r.x, r.y, r.width, r.height].map(Math.round).join() }
    const [first, second] = [await where(), await where()]
    ok('after a form, the list on the map stands where it should at once', form === 1 && first && first === second, `${form} form, ${first} and then ${second}`)
    // The same letters again on a phone held sideways: the layout for very large ones comes and goes with them.
    await q.setViewportSize({ width: 667, height: 375 })
    const low = async (size) => { await q.addStyleTag({ content: `html{font-size:${size}!important}` }); await q.waitForTimeout(400); return q.evaluate(() => document.documentElement.hasAttribute('data-low')) }
    const came = [await low('100%'), await low('200%'), await low('100%')]
    ok('sideways, the room for very large letters comes and goes with them', came.join() === 'false,true,false', came.join())
    ok('no errors after that', !q.errs.length, q.errs[0])
    await q.context().close()
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const asked = process.argv.slice(2).filter((a) => a in parts), line = asked.length ? asked : Object.keys(parts)
  // Two at a time: each draws a map.
  await Promise.all([0, 1].map(async () => { for (let n; (n = line.shift());) await parts[n](say(n)).catch((e) => say(n)('stopped', false, String(e).slice(0, 300))) }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
