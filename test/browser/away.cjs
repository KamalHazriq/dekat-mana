// away.cjs [part] : Discover far from the Klang Valley, and with no position, no signal or nothing around.
// Parts: kuching penang valley kept many unsure nosignal sea sizes. The list is made up. The towns are real and public, and the GPS is set here. PORT, and OUT for pictures, can be set.
const { chromium } = require('playwright'), S = __dirname + '/', PORT = process.env.PORT || 4173, OUT = process.env.OUT || S + 'out/'
let bad = 0, b
const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? '  ok ' : 'FAIL ', `away: ${what}`, good ? '' : String(more).replace(/\s+/g, ' ').slice(0, 300)) }
const KUCHING = [1.5535, 110.3441], PENANG = [5.4141, 100.3288], VALLEY = [3.0733, 101.6067], SEA = [4.2, 105.6]
const HEAD = ['id', 'name', 'category', 'cuisine', 'lat', 'lng', 'geo_confidence', 'visited', 'source_tabs']
const LIST = { dekat: 1, values: [HEAD, ['fo-00000001', 'Warung Satu Contoh', 'food', 'Malay', 4.6, 101.09, 'high', false, 'App']] }

const open = async ({ at = KUCHING, w = 390, h = 844, size = 100, dark = false, kept, block = false, lost = '', starter } = {}) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 900, hasTouch: w < 900, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce', timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: at[0], longitude: at[1], accuracy: 18 }, serviceWorkers: 'block' })
  c.setDefaultTimeout(9000)
  await require(S + 'roads.cjs')(c)
  await c.route(/wikimedia|wikipedia|facebook/, (r) => r.abort())
  if (starter) await c.route(/assets\/starter-.*\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: `export const STARTER = ${JSON.stringify(starter)}` }))
  if (block) await c.route(/places\/my\//, (r) => r.abort())
  await c.addInitScript(([size, kept, lost]) => {
    if (kept && !localStorage.getItem('dekat.looks')) localStorage.setItem('dekat.looks', JSON.stringify(kept))
    if (size !== 100) document.addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = size + '%'))
    if (lost) navigator.geolocation.watchPosition = (_, no) => { if (lost === 'off') setTimeout(() => no({ code: 1, PERMISSION_DENIED: 1 }), 50); return 1 }
  }, [size, kept, lost])
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)))
  await p.goto(`http://localhost:${PORT}/`)
  await p.locator('input[aria-label="List file"]').first().setInputFiles({ name: 'list.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(LIST)) })
  await p.waitForTimeout(1500)
  await p.getByRole('button', { name: 'Discover', exact: true }).click()
  p.head = () => p.locator('.board-head h1').first().innerText()
  p.page = () => p.locator('.sheet-body').first().innerText()
  p.rows = () => p.locator('.sheet-body ul.card > li')
  return p
}
const near = (p) => p.getByRole('heading', { name: /^Near you/, level: 2 }).waitFor({ timeout: 20000 })
const done = async (p, what) => { ok(`${what}: no errors`, !p.errs.length, p.errs[0]); await p.context().close() }
const look = (area, at, name, middle) => ({ food: { topic: 'food', area, at: Date.now() - 864e5, ...(middle ? { middle: { lat: at[0], lng: at[1] } } : {}), places: [{ name, area, city: '', what: 'Malay', why: 'Made up', get: '', price: '', until: '', source: 'https://blog.example/x', title: 'Blog', lat: at[0] + 0.01, lng: at[1], exact: true }] } })
/** What is off the screen, or too small for a finger. */
const faults = () => {
  const out = []
  if (document.documentElement.scrollWidth > innerWidth) out.push('the page is too wide')
  const pane = document.querySelector('.sheet-body').getBoundingClientRect()
  for (const e of document.querySelectorAll('.sheet-body button, .sheet-body a, .sheet-body p, .sheet-body h2')) {
    const r = e.getBoundingClientRect()
    if (r.width < 2 || e.closest('.sr-only, [aria-label=Where], [aria-hidden=true]') || getComputedStyle(e).clipPath !== 'none') continue
    if (r.left < pane.left - 1 || r.right > pane.right + 1) out.push(`${e.innerText.slice(0, 24)} sticks out`)
    if (e.matches('button, a') && (r.width < 43.5 || r.height < 43.5) && !e.matches('[aria-label*="Show more"]')) out.push(`${(e.ariaLabel || e.innerText).slice(0, 24)} is ${Math.round(r.width)} by ${Math.round(r.height)}`)
  }
  return [...new Set(out)]
}

/** 32 areas outside the Klang Valley with made-up sights, and the Klang Valley with a made-up list. Every third area has two sights. */
const TOWNS = { Langkawi: [6.35, 99.8], Kangar: [6.44, 100.2], 'Alor Setar': [6.12, 100.37], 'George Town': PENANG, Taiping: [4.85, 100.74], Ipoh: [4.6, 101.08], 'Cameron Highlands': [4.47, 101.38], Lumut: [4.23, 100.63], 'Teluk Intan': [4.02, 101.02], Bentong: [3.52, 101.91], 'Port Dickson': [2.52, 101.8], Seremban: [2.72, 101.94], Melaka: [2.19, 102.25], Muar: [2.04, 102.57], 'Batu Pahat': [1.85, 102.93], 'Johor Bahru': [1.46, 103.76], Desaru: [1.55, 104.25], Mersing: [2.43, 103.84], Pekan: [3.49, 103.39], Kuantan: [3.81, 103.33], Jerantut: [3.94, 102.36], Dungun: [4.76, 103.42], 'Kuala Terengganu': [5.33, 103.14], 'Kota Bharu': [6.13, 102.24], Kuching: KUCHING, Sibu: [2.29, 111.83], Bintulu: [3.17, 113.04], Miri: [4.4, 113.99], Labuan: [5.28, 115.24], 'Kota Kinabalu': [5.98, 116.07], Sandakan: [5.84, 118.12], Tawau: [4.24, 117.89] }
const sight = (area, [lat, lng], k, source = 'https://en.wikipedia.org/wiki/Contoh') => ({ name: `Zzq ${area} ${k}`, area, city: '', what: 'Museum', why: 'Made up.', get: '', price: '', until: '', source, title: 'Contoh', lat: lat + k / 100, lng, exact: true })
const MANY = [
  ...['food', 'activity', 'date'].map((topic) => ({ topic, area: 'the Klang Valley', middle: { lat: 3.1, lng: 101.62 }, at: Date.now() - 864e5, places: [1, 2, 3].map((k) => sight('Lembah', VALLEY, k)) })),
  ...Object.entries(TOWNS).flatMap(([area, at], n) => ['activity', 'date'].map((topic) => ({ topic, area, sights: true, middle: { lat: at[0], lng: at[1] }, at: Date.now() - 200 * 864e5, places: (n % 3 ? [1, 2, 3, 4, 5] : [1, 2]).map((k) => sight(area, at, k)) }))),
]

const parts = {
  /** Sights for the whole country: they are not trends, and 33 areas do not fit in a row. */
  async many() {
    const kind = (p, name) => p.getByRole('group', { name: 'What to show' }).getByRole('button', { name }).click()
    let p = await open({ at: TOWNS.Ipoh, starter: MANY })
    await near(p)
    ok('food has no list in Ipoh, and is not empty', /Near Ipoh/.test(await p.head()) && await p.rows().count() > 5, await p.head())
    await kind(p, 'Activities')
    await p.getByText('Zzq Ipoh 1').first().waitFor()
    ok('sights are worth a trip, and not trending', /Worth a trip/.test(await p.head()) && /5 things to do around Ipoh/.test(await p.head()) && !/Trending/.test(await p.page()), await p.head())
    await near(p)
    const where = p.getByRole('group', { name: 'Where' })
    const names = async () => (await where.getByRole('button').allInnerTexts()).join()
    ok('the row has the nearest two and More', await names() === 'Here,Cameron Highlands,Taiping,More', await names())
    const more = await where.getByRole('button', { name: 'More' }).boundingBox()
    ok('and More is in sight', more.x + more.width <= 390, JSON.stringify(more))
    await where.getByRole('button', { name: 'More' }).click()
    const d = p.getByRole('dialog', { name: 'Look at another area' })
    ok('every other area is behind More, with how far', await d.locator('li').count() === 32 && /Cameron Highlands\s+\d+ km/.test(await d.locator('li').first().innerText()), `${await d.locator('li').count()} ${await d.locator('li').first().innerText()}`)
    await p.screenshot({ path: OUT + 'away-more.png' })
    await d.getByRole('button', { name: /^Langkawi/ }).click()
    await p.getByText('Zzq Langkawi 1').first().waitFor()
    ok('one tap there shows it', /Langkawi/.test(await p.head()) && /2 things to do, worth a trip/.test(await p.head()) && (await names()).startsWith('Here,Langkawi,'), `${await p.head()} ${await names()}`)
    await p.getByRole('heading', { name: /^Near Langkawi/, level: 2 }).waitFor({ timeout: 20000 })
    ok('a short list is followed by what is around', await p.rows().count() > 4)
    await p.screenshot({ path: OUT + 'away-langkawi.png' })
    await kind(p, 'Food')
    await p.getByRole('heading', { name: /^Near Langkawi/, level: 2 }).waitFor({ timeout: 20000 })
    ok('food there is what is around its middle, and no empty page', await p.rows().count() > 5 && /2\d\d km/.test(await p.rows().first().innerText()), await p.rows().first().innerText())
    await where.getByRole('button', { name: 'Here' }).click()
    await p.getByRole('heading', { name: /^Near Ipoh/, level: 1 }).waitFor()
    ok('and Here is one tap back', await names() === 'Here,Cameron Highlands,Taiping,More', await names())
    await done(p, '33 areas')
    p = await open({ at: VALLEY, starter: MANY })
    await kind(p, 'Activities')
    await p.getByText('Zzq Lembah 1').first().waitFor()
    ok('the Klang Valley still has what is trending', /Trending now/.test(await p.head()), await p.head())
    await done(p, 'the Klang Valley among 33')
    const mine = look('Ipoh', TOWNS.Ipoh, 'Zzq Sendiri', true).food
    p = await open({ at: TOWNS.Ipoh, starter: MANY, kept: { activity: { ...mine, topic: 'activity' } } })
    await kind(p, 'Activities')
    await p.getByRole('heading', { name: /^Worth a trip/, level: 2 }).waitFor()
    ok('a look of their own leads, and the sights stay below it', /Sendiri/.test(await p.rows().first().innerText()) && await p.getByText('Zzq Ipoh 1').count() > 0 && !/Found before/.test(await p.page()))
    await done(p, 'a look and sights')
    for (const [w, size] of [[320, 100], [320, 200], [390, 200]]) {
      p = await open({ at: TOWNS.Ipoh, starter: MANY, w, h: 640, size })
      await kind(p, 'Activities')
      await p.getByText('Zzq Ipoh 1').first().waitFor({ state: 'attached' })
      await near(p)
      const out = await p.evaluate(faults)
      await p.getByRole('group', { name: 'Where' }).getByRole('button', { name: 'More' }).click()
      await p.waitForTimeout(400)
      const wide = await p.locator('dialog[open] li button').evaluateAll((l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height < 43.5).map((e) => e.innerText))
      ok(`33 areas at ${w} wide and ${size}%`, !out.length && !wide.length, [...out, ...wide].join('; '))
      await p.screenshot({ path: `${OUT}away-more-${w}-${size}.png` })
      await done(p, `33 areas, ${w}`)
    }
  },
  async kuching() {
    const p = await open()
    await near(p)
    await p.getByRole('heading', { name: /^Near Kuching/, level: 1 }).waitFor()
    ok('the header says the town', /Near Kuching/.test(await p.head()), await p.head())
    const text = await p.locator('body').innerText()
    ok('nothing is called trending', !/trending/i.test(text.replace('search the web for what is trending where you are', '')), text.match(/.{20}trending.{20}/i))
    ok('Kuala Lumpur is nowhere', !/Kuala Lumpur/.test(text))
    ok('the link to TikTok is about Kuching', /Kuching/.test(await p.locator('a[href*="tiktok.com/search"]').getAttribute('href')))
    ok('there are places', await p.rows().count() > 5, await p.rows().count())
    const save = p.getByRole('button', { name: /^Save .* to your list/ })
    const name = (await save.first().getAttribute('aria-label')).slice(5, -13)
    await save.first().click()
    await p.getByText(`Saved ${name}`).waitFor()
    ok('one is saved', await p.getByRole('button', { name: `${name} is on your list` }).count() > 0)
    // The page of another one: not for me, and back.
    const other = (await save.first().getAttribute('aria-label')).slice(5, -13)
    await p.locator('.sheet-body li button', { hasText: other }).first().click()
    await p.getByRole('button', { name: 'Not for me' }).click()
    await p.waitForTimeout(500)
    ok('one that is not wanted goes', await p.getByRole('button', { name: `Save ${other} to your list` }).count() === 0)
    await p.getByRole('button', { name: /^Bring back the one/ }).click()
    ok('and comes back', await p.getByRole('button', { name: `Save ${other} to your list` }).count() > 0)
    await p.locator('.sheet-body li button', { hasText: other }).first().click()
    await p.getByRole('button', { name: 'I’ve been' }).click()
    await p.locator('dialog[open]').waitFor()
    await p.locator('dialog[open]').getByRole('button', { name: /^Save/ }).last().click()
    await p.getByText(`${other} is in your diary`).waitFor()
    ok('one goes into the diary', true)
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.getByRole('button', { name: 'Swipe' }).click()
    const pile = () => p.locator('dialog[open] h2').first().innerText()
    const before = parseInt(await pile())
    await p.locator('dialog[open]').getByRole('button', { name: 'Not for me' }).click()
    await p.waitForTimeout(700)
    await p.locator('dialog[open]').getByRole('button', { name: 'Save', exact: true }).click()
    await p.waitForTimeout(700)
    ok('the cards go through them', parseInt(await pile()) === before - 2, `${before} ${await pile()}`)
    await p.keyboard.press('Escape')
    // Another area, and back.
    const where = p.getByRole('group', { name: 'Where' })
    await where.getByRole('button', { name: 'Klang Valley' }).click()
    await p.waitForTimeout(1500)
    ok('another area is one tap away', /The Klang Valley/.test(await p.head()) && await p.rows().count() > 5, await p.head())
    ok('across the sea it says how far, and no hours', /\d{3,4}\s*km/.test(await p.rows().first().innerText()) && !/\dh\d/.test(await p.rows().first().innerText()), await p.rows().first().innerText())
    ok('what is around here is not in it', await p.getByRole('heading', { name: /^Near you/, level: 2 }).count() === 0)
    await p.screenshot({ path: OUT + 'away-trip.png' })
    await where.getByRole('button', { name: 'Here' }).click()
    await near(p)
    ok('and here is one tap back', /Near Kuching/.test(await p.head()), await p.head())
    for (const kind of ['Cafes', 'Activities', 'Date']) {
      await p.getByRole('group', { name: 'What to show' }).getByRole('button', { name: kind }).click()
      await near(p)
      ok(`${kind} too`, await p.rows().count() > 3, await p.rows().count())
    }
    await done(p, 'Kuching')
  },
  async penang() {
    const p = await open({ at: PENANG })
    await near(p)
    ok('George Town has places around', await p.rows().count() > 5)
    ok('and no other town in its header', !/Klang|Kuala Lumpur/.test(await p.head()), await p.head())
    await done(p, 'George Town')
  },
  async valley() {
    const p = await open({ at: VALLEY })
    await near(p)
    ok('the picked list comes first', /Trending/.test(await p.head()), await p.head())
    const [first, band] = await Promise.all([p.rows().first().boundingBox(), p.getByRole('heading', { name: /^Near you/, level: 2 }).boundingBox()])
    ok('and what is around below it', first.y < band.y)
    ok('nowhere else to choose, so no row', await p.getByRole('group', { name: 'Where' }).getByRole('button', { name: 'Klang Valley' }).count() === 0)
    await done(p, 'Klang Valley')
  },
  /** A look of their own stays with the area it was made for. */
  async kept() {
    for (const middle of [true, false]) {
      const p = await open({ kept: look('Ipoh', [4.5975, 101.0901], 'Kedai Zzq Jauh', middle) })
      await near(p)
      ok(`a look from Ipoh is not shown in Kuching${middle ? '' : ', nor one without a middle'}`, !/Zzq/.test(await p.page()) && /Kuching/.test(await p.head()), await p.head())
      await p.getByRole('group', { name: 'Where' }).getByRole('button', { name: 'Ipoh' }).click()
      await p.getByText('Kedai Zzq Jauh').first().waitFor()
      ok('it is one tap away', true)
      await done(p, 'kept')
    }
    const p = await open({ kept: look('Kuching', KUCHING, 'Kedai Zzq Dekat', true) })
    await near(p)
    ok('one from here leads the page', /Zzq Dekat/.test(await p.rows().first().innerText()) && /Trending near Kuching/.test(await p.head()), await p.head())
    await done(p, 'kept here')
  },
  async unsure() {
    const p = await open({ lost: 'off' })
    await p.getByText('See what is around you').waitFor()
    ok('with location off it says so', /Location is off/.test(await p.head()), await p.head())
    ok('a list says which area it is for', /The Klang Valley/.test(await p.head()), await p.head())
    await p.getByRole('button', { name: 'Choose an area' }).click()
    ok('an area can be chosen', await p.locator('dialog[open]').count() === 1)
    const d = p.locator('dialog[open]')
    await d.getByRole('searchbox').fill('bukit indah')
    ok('two towns of one name say their state', await d.locator('li', { hasText: 'Johor' }).count() === 1 && await d.locator('li').count() > 1, await d.innerText())
    await d.getByRole('searchbox').fill('zzqq')
    ok('a name nobody knows gets an answer', await d.getByText('No town or area by that name').count() === 1)
    await d.getByRole('searchbox').fill('jb')
    await d.getByRole('button', { name: /^Johor Bahru/ }).click()
    await p.getByRole('heading', { name: /^Near Johor Bahru/, level: 2 }).waitFor({ timeout: 20000 })
    ok('with location off a town typed in has its places', /Near Johor Bahru/.test(await p.head()) && await p.rows().count() > 5, await p.head())
    await done(p, 'location off')
    const q = await open({ lost: 'finding' })
    await q.getByText('as soon as your phone knows').waitFor()
    ok('while it is finding out, no list is a guess', /Finding you/.test(await q.head()) && await q.rows().count() === 0, await q.head())
    await q.getByRole('group', { name: 'Where' }).getByRole('button', { name: 'Klang Valley' }).click()
    await q.waitForTimeout(600)
    ok('and an area can still be looked at', await q.rows().count() > 5)
    await done(q, 'finding')
  },
  async nosignal() {
    const p = await open({ block: true })
    await p.getByText('There is no signal').waitFor({ timeout: 20000 })
    ok('no signal is said', true)
    await p.context().unroute(/places\/my\//)
    await p.getByRole('button', { name: 'Try again' }).click()
    await near(p)
    ok('and trying again brings the places', await p.rows().count() > 5)
    await done(p, 'no signal')
  },
  async sea() {
    const p = await open({ at: SEA })
    await p.getByText('within 25 km of you').waitFor({ timeout: 20000 })
    ok('nothing around is said', /Near you/.test(await p.head()), await p.head())
    await done(p, 'nothing around')
  },
  async sizes() {
    const jobs = []
    for (const [w, h] of [[320, 568], [390, 844], [844, 390], [1440, 900]]) for (const size of [100, 200]) for (const how of [{}, { lost: 'off' }, { block: true }]) jobs.push({ w, h, size, dark: size === 200, ...how })
    await Promise.all([1, 2, 3].map(async () => {
      for (let j = jobs.shift(); j; j = jobs.shift()) {
        const at = `${j.w} x ${j.h}, ${j.size}%${j.dark ? ', dark' : ''}, ${j.lost ? 'location off' : j.block ? 'no signal' : 'Kuching'}`
        const p = await open(j)
        await (j.lost ? p.getByText('See what is around you') : j.block ? p.getByText('There is no signal') : p.getByRole('heading', { name: /^Near you/, level: 2 })).first().waitFor({ state: 'attached', timeout: 25000 })
        await p.waitForTimeout(700)
        const out = await p.evaluate(faults)
        ok(at, !out.length, out.join('; '))
        await p.screenshot({ path: `${OUT}away-${j.w}-${j.size}-${j.lost ? 'off' : j.block ? 'nosignal' : 'kuching'}.png` })
        if (j.lost) {
          await p.getByRole('button', { name: 'Choose an area' }).evaluate((e) => e.click())
          await p.locator('dialog[open]').getByRole('searchbox').fill('ipoh')
          await p.waitForTimeout(300)
          const wrong = await p.evaluate(() => [...document.querySelectorAll('dialog[open] button, dialog[open] p, dialog[open] h3')].filter((e) => { const r = e.getBoundingClientRect(), d = e.closest('dialog').getBoundingClientRect(); return r.left < d.left || r.right > d.right + 1 || (e.matches('button') && r.height < 43.5) }).map((e) => e.innerText.slice(0, 30)))
          ok(`${at}, choosing a town`, !wrong.length && await p.locator('dialog[open] li').count() > 0, wrong.join('; '))
          await p.screenshot({ path: `${OUT}away-${j.w}-${j.size}-town.png` })
        }
        await done(p, at)
      }
    }))
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  for (const part of process.argv[2] ? process.argv.slice(2) : Object.keys(parts)) await parts[part]().catch((e) => ok(`${part}: stopped`, false, e))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
