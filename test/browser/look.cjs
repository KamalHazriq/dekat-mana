// look.cjs : what the pins mean, the heart, a picture for every place, and the buttons for TikToks, the menu and photos. All places and shops are made up.
const { chromium } = require('playwright')
const HEAD = ['id', 'name', 'category', 'lat', 'lng', 'geo_confidence', 'visited', 'rating', 'cuisine', 'area']
const n36 = (n) => Math.round(n).toString(36)
const row = (i, name, category, lat, lng, cuisine = '', visited = false) => [`fo-${String(i).padStart(8, '0')}`, name, category, lat, lng, 'high', visited, '', cuisine, 'Kampung Contoh']
const ROWS = [HEAD, row(1, 'Warung Angin', 'food', 3.0755, 101.6055, 'Nasi lemak'), row(2, 'Kedai Hujan', 'cafe', 3.0712, 101.609, 'Coffee'), row(3, 'Studio Kabus', 'activity', 3.078, 101.612), row(4, 'Bukit Berdua', 'date', 3.0701, 101.603), row(5, 'Roti Embun', 'food', 3.079, 101.602, 'Bakery', true)]
const shop = (name, lat, lng, ...rest) => [name, n36((lat - 2.6) * 1e5), n36((lng - 101.2) * 1e5), 'f', ...rest].join('\t')
const SHOPS = (pic) => ['name lat lng kind picture menu', shop('Warung Angin', 3.0755, 101.6055, pic, 'https://angin.example/menu.pdf'), ''].join('\n')
let b, bad = 0
const say = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', what, yes ? '' : more) }

async function open({ w = 390, h = 844, dark = false, shops = '', gone = false, rows = ROWS } = {}) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 700, hasTouch: w < 700, timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block', colorScheme: dark ? 'dark' : 'light' })
  c.setDefaultTimeout(8000)
  await require('./roads.cjs')(c)
  await c.route(/ytimg/, (r) => r.fulfill({ path: `${__dirname}/../../public/examples/ramen.webp`, contentType: 'image/webp' }))
  await c.route(/facebook|wikipedia|wikimedia|openfreemap/, (r) => r.abort())
  await c.route('https://angin.example/**', (r) => gone ? r.fulfill({ status: 404 }) : r.fulfill({ path: `${__dirname}/../../public/examples/dimsum.webp`, contentType: 'image/webp' }))
  if (shops) await c.route('**/places/shops.txt', (r) => r.fulfill({ body: shops }))
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)))
  await p.addInitScript((list) => { if (!localStorage.getItem('dekat.fromFile')) { localStorage.setItem('dekat.fromFile', '1'); localStorage.setItem('dekat.list', list) } }, JSON.stringify({ values: rows, readAt: null, queue: [] }))
  await p.goto('http://localhost:4173/')
  await p.locator('[data-place]').first().waitFor()
  return p
}
const names = (p) => p.locator('[data-place]').evaluateAll((l) => l.map((x) => x.dataset.place.slice(-1)).sort().join(''))
const loaded = (p, sel) => p.locator(sel).evaluateAll((l) => l.length > 0 && l.every((i) => i.complete && i.naturalWidth > 0))

async function guide() {
  let p = await open()
  const card = p.getByRole('region', { name: 'What the pins mean' })
  say('the first time, the list says what the pins mean', await card.isVisible())
  for (const n of ['Food', 'Cafes', 'Activities', 'Date ideas']) say(`it has ${n}`, await card.getByRole('button', { name: new RegExp(`^${n}`) }).isVisible())
  await card.getByRole('button', { name: /^Date ideas/ }).click()
  say('its heart shows only date ideas', (await names(p)) === '4', await names(p))
  say('and it is gone after that', (await card.count()) === 0)
  await p.reload()
  await p.locator('[data-place]').first().waitFor()
  say('also the next time the app opens', (await card.count()) === 0)
  const bar = p.getByRole('group', { name: 'What to show' })
  await bar.getByRole('button', { name: 'Food', exact: true }).click()
  say('the button Food shows food', (await names(p)) === '1', await names(p))
  await bar.getByRole('button', { name: 'Date ideas', exact: true }).click()
  say('the button with the heart shows date ideas', (await names(p)) === '4', await names(p))
  await p.getByRole('button', { name: 'Settings', exact: true }).click()
  await card.getByRole('button', { name: /^Cafes/ }).click()
  await p.waitForTimeout(500)
  say('Settings has it for later, and it works from there', (await names(p)) === '2' && (await p.getByRole('dialog').count()) === 0, await names(p))
  say('nothing broke', !p.errs.length, p.errs.join())
  await p.context().close()

  p = await open({ w: 320, h: 568 })
  say('on the smallest phone the four and All are in one line', (await p.getByRole('group', { name: 'What to show' }).getByRole('button').evaluateAll((l) => new Set(l.map((x) => Math.round(x.getBoundingClientRect().top))).size)) === 1)
  say('and nothing is wider than the screen', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.context().close()
}

async function pictures() {
  const p = await open()
  await p.waitForTimeout(800)
  await p.locator('[data-place] .thumb').last().scrollIntoViewIfNeeded()
  await p.waitForTimeout(500)
  say('every place in the list has a picture', (await p.locator('[data-place]').count()) === (await p.locator('[data-place] .thumb img').count()) && (await loaded(p, '[data-place] .thumb img')))
  say('each says that it is an example', (await p.locator('[data-place] .thumb').filter({ hasText: 'Example photo' }).count()) === 4)
  await p.locator('[data-place$="1"]').click()
  const page = p.locator('article').last()
  await page.getByText('Example: nasi lemak.').waitFor()
  say('the page of a place says what the photo is, and that it is not from there', await page.getByText('Not from this place').isVisible())
  say('with a way to the photo and who took it', /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(await page.getByRole('link', { name: /^Photo of nasi lemak: ./ }).getAttribute('href')))
  const see = page.getByRole('group', { name: 'See it first' })
  const to = async (n) => new URL(await see.getByRole('link', { name: n }).getAttribute('href'))
  say('TikToks looks for the place by name and area', (await to('TikToks')).href.startsWith('https://www.tiktok.com/search?') && (await to('TikToks')).searchParams.get('q') === 'Warung Angin Kampung Contoh')
  say('Menu looks for pictures of its menu', (await to('Menu')).searchParams.get('q') === 'Warung Angin Kampung Contoh menu')
  say('Photos looks for its food', (await to('Photos')).searchParams.get('q') === 'Warung Angin Kampung Contoh food')
  say('the three are in one line', (await see.getByRole('link').evaluateAll((l) => new Set(l.map((x) => Math.round(x.getBoundingClientRect().top))).size)) === 1)
  await p.getByRole('button', { name: 'Back to the list' }).click()
  await p.locator('[data-place$="3"]').click()
  say('an outing has no menu', (await see.last().getByRole('link', { name: 'Menu' }).count()) === 0 && (await see.last().getByRole('link', { name: 'TikToks' }).count()) === 1)
  await p.getByRole('button', { name: 'Back to the list' }).click()
  await p.getByRole('button', { name: 'Been', exact: true }).click()
  await p.waitForTimeout(800)
  say('a place one has been to has a picture too', await loaded(p, 'li .thumb img'))
  say('nothing broke', !p.errs.length, p.errs.join())
  await p.context().close()
}

async function shops() {
  let p = await open({ shops: SHOPS('https://angin.example/dish.png') })
  const first = p.locator('[data-place$="1"]')
  await first.locator('img[src="https://angin.example/dish.png"]').waitFor()
  say('a shop shows the picture of its own website', (await first.getByText('Example photo').count()) === 0)
  await first.click()
  say('and its own menu', (await p.getByRole('link', { name: 'Menu' }).getAttribute('href')) === 'https://angin.example/menu.pdf')
  say('and says whose picture it is', await p.getByText('angin.example').isVisible())
  await p.context().close()
  // The first place, now saved from a video, which has a cover of its own.
  const rows = ROWS.map((r, i) => [...r, ['source_link', 'https://www.youtube.com/watch?v=abcdefghijk'][i] ?? ''])
  p = await open({ shops: SHOPS('https://angin.example/dish.png'), rows })
  await p.locator('[data-place$="1"] img[src*="ytimg.com"]').waitFor()
  await p.locator('[data-place$="1"]').click()
  await p.locator('a[href="https://angin.example/menu.pdf"]').waitFor()
  say('a place with a video has the shop\'s menu too', true)
  say('and keeps the cover of its video', (await p.locator('img[src="https://angin.example/dish.png"]').count()) === 0)
  await p.context().close()
  p = await open({ shops: SHOPS('https://angin.example/dish.png'), gone: true })
  await p.waitForTimeout(1500)
  say('when that picture is gone, the example is back', (await p.locator('[data-place$="1"]').getByText('Example photo').count()) === 1 && (await loaded(p, '[data-place$="1"] .thumb img')))
  await p.context().unroute('https://angin.example/**')
  await p.context().route('https://angin.example/**', (r) => r.fulfill({ path: `${__dirname}/../../public/examples/dimsum.webp`, contentType: 'image/webp' }))
  await p.evaluate(() => window.dispatchEvent(new Event('online')))
  say('and it is tried again once the signal is back', await p.locator('[data-place$="1"] img[src="https://angin.example/dish.png"]').waitFor().then(() => true, () => false))
  say('nothing broke', !p.errs.length, p.errs.join())
  await p.context().close()
}

;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  await Promise.all([guide(), pictures(), shops()].map((x) => x.catch((e) => say('it ran to the end', false, String(e).slice(0, 400)))))
  await b.close()
  process.exit(bad ? 1 : 0)
})()
