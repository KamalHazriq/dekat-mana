// drops.cjs [part...] : a link shared from another app, from the script's address to the row in the sheet, on a phone and on a laptop.
// Parts: clear unclear several before instagram silent youtube maps offline closing thrown. The posts are in sheet.ts, all made up. SCHEME=dark COLOUR=<name>, and OUT for pictures, can be set.
const { chromium } = require('playwright'), S = __dirname + '/', PORT = process.env.PORT || 4173, OUT = process.env.OUT
const T = 'https://www.tiktok.com/@contoh/video/710000000000000000'
let bad = 0, b
const post = (at, m) => fetch(at, { method: 'POST', body: JSON.stringify(m) }).then((r) => r.json())

async function open(name, shape) {
  const at = `http://localhost:4174/s/${name}`
  await fetch(at + '/reset')
  const { data: { key } } = await post(at, { action: 'dropkey' })
  const c = await b.newContext({ ...shape, timezoneId: 'Asia/Kuala_Lumpur', colorScheme: process.env.SCHEME || 'light', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
  c.setDefaultTimeout(9000)
  await require(S + 'roads.cjs')(c)
  const net = { on: true }
  await c.route('https://script.google.com/**', async (r) => {
    if (!net.on) return r.abort()
    const a = await fetch(at, { method: 'POST', body: r.request().postData() }).then((x) => x.text())
    await r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: a }).catch(() => {})
  })
  await c.addInitScript(({ colour }) => {
    localStorage.setItem('dekat.connection', JSON.stringify({ url: 'https://script.google.com/macros/s/ONE/exec', key: 'k'.repeat(64) }))
    if (colour) localStorage.setItem('dekat.colour', JSON.stringify(colour))
  }, { colour: process.env.COLOUR })
  const p = await c.newPage(), errs = []
  p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
  return Object.assign(p, {
    net, errs,
    /** As the Shortcut on the phone does it: the link as it is, right behind the address. */
    share: (link) => fetch(`${at}/exec?drop=${key}&link=${link}`).then((r) => r.text()),
    start: async () => { await p.goto(`http://localhost:${PORT}/`); await p.locator('.sheet-body li [data-place]').first().waitFor({ state: 'attached' }) },
    /** The places on the sheet, by heading. One in the stand-in's own tab comes on the list by itself and is left out. */
    rows: async () => { const [head, ...all] = await fetch(at + '/rows').then((r) => r.json()); return all.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))).filter((r) => r.id && String(r.hidden) !== 'true' && r.source_tabs !== 'Foodies') },
    left: async () => (await post(at, { action: 'sync' })).data.drops.length,
    /** Waits until something is so, and says whether it came to that. */
    until: async (so) => { for (let i = 0; i < 45; i++) { if (await so()) return true; await p.waitForTimeout(200) } return false },
    form: p.getByRole('dialog', { name: 'From your links' }),
    choose: async () => { await p.until(async () => !/Reading \d/.test(await p.locator('.sheet-body').first().innerText())); await p.getByRole('button', { name: /^(Choose|Look)$/ }).click(); await p.form.waitFor(); await p.waitForTimeout(400) },
  })
}
const of = (rows, name) => rows.filter((r) => r.name === name)

const parts = {
  async clear(p, ok, shot) {
    const n = (await p.rows()).length
    ok('the phone is told that it was saved', /^Saved/.test(await p.share(T + '1?_r=1')))
    ok('and that it waits already, the second time', /already waiting/.test(await p.share(T + '1')))
    await p.start()
    ok('a clear place goes on the sheet by itself', await p.until(async () => of(await p.rows(), 'Kedai Uji Satu').length === 1))
    const [r] = of(await p.rows(), 'Kedai Uji Satu')
    ok('with its link and where it is', r?.source_link === T + '1' && Math.abs(r.lat - 3.0757) < 0.01, `${r?.source_link} ${r?.lat}`)
    ok('and nothing waits any more', await p.until(async () => await p.left() === 0))
    ok('the app says so', await p.until(async () => /Added Kedai Uji Satu/.test(await p.locator('body').innerText())))
    await shot('clear')
    await p.getByRole('button', { name: 'Undo', exact: true }).first().click()
    ok('Undo takes it off the sheet', await p.until(async () => (await p.rows()).length === n))
    await p.choose()
    ok('and the link is asked about', /These need you/.test(await p.form.innerText()))
    await p.form.getByRole('button', { name: /^Save Kedai Uji Satu/ }).click()
    ok('and can still be saved, once', await p.until(async () => of(await p.rows(), 'Kedai Uji Satu').length === 1))
  },
  async unclear(p, ok, shot) {
    const n = (await p.rows()).length
    await p.share(T + '2')
    await p.start()
    await p.choose()
    await shot('unclear')
    ok('an unclear post is asked about, and not saved', (await p.rows()).length === n && /These need you/.test(await p.form.innerText()))
    await p.form.getByRole('button', { name: /^Save kedai teka/i }).click()
    ok('a tap on the right name saves it', await p.until(async () => of(await p.rows(), 'kedai teka').length === 1))
    ok('and only that one', (await p.rows()).length === n + 1 && await p.until(async () => await p.left() === 0))
  },
  async several(p, ok, shot) {
    const n = (await p.rows()).length
    await p.share(T + '3')
    await p.start()
    await p.choose()
    await shot('several')
    ok('five places are shown with ticks', await p.form.locator('input[type=checkbox]:checked').count() === 5)
    await p.form.locator('label', { hasText: 'Kedai Lima Dua' }).click()
    await p.form.getByRole('button', { name: 'Save 4 places' }).click()
    ok('the four that are ticked are saved together', await p.until(async () => (await p.rows()).length === n + 4))
    ok('and the other one is not', !of(await p.rows(), 'Kedai Lima Dua').length && await p.until(async () => await p.left() === 0))
  },
  async before(p, ok) {
    const n = (await p.rows()).length
    await p.share(T + '4')
    await p.start()
    ok('a place that is on the list is not added again', await p.until(async () => await p.left() === 0) && (await p.rows()).length === n)
    ok('and the app says so', await p.until(async () => /already on your list/i.test(await p.locator('body').innerText())))
  },
  async instagram(p, ok, shot) {
    await p.share('https://www.instagram.com/reel/CoNtOh12345/?igsh=x')
    await p.start()
    await p.choose()
    await shot('instagram')
    ok('Instagram is asked about', /does not let other apps read/.test(await p.form.innerText()))
    await p.form.getByRole('button', { name: 'Type the name' }).click()
    const f = p.getByRole('dialog', { name: 'Add a place' })
    await f.waitFor()
    await p.waitForTimeout(500)
    const field = f.locator('input').first()
    ok('the form does not take the link for a name', !/http/.test(await field.inputValue()))
    await field.fill('Kedai Insta Uji')
    await f.locator('.form-foot button').click()
    const link = async () => String(of(await p.rows(), 'Kedai Insta Uji')[0]?.source_link)
    ok('the typed place keeps its link', await p.until(async () => /instagram\.com\/reel\/CoNtOh12345/.test(await link())), await link())
    ok('and the link is dealt with', await p.until(async () => await p.left() === 0))
  },
  async silent(p, ok) {
    await p.share(T + '5')
    await p.start()
    await p.waitForTimeout(3500)
    // It is tried again a minute later, and asked about after three times.
    ok('a post that says nothing goes on waiting, and is not lost', /Reading 1 link/.test(await p.locator('body').innerText()) && await p.left() === 1)
  },
  async youtube(p, ok, shot) {
    await p.share('https://youtu.be/contohVid01?si=x')
    await p.start()
    const saved = async () => of(await p.rows(), 'Kedai Tiub Uji').length === 1
    if (!await p.until(async () => await saved() || await p.getByRole('button', { name: 'Choose' }).count() > 0)) return ok('a YouTube video is read', false)
    if (!await saved()) { await p.choose(); await shot('youtube'); await p.form.getByRole('button', { name: /^Save Kedai Tiub Uji/ }).click() }
    ok('a YouTube video is read, and its place reaches the sheet', await p.until(saved) && /contohVid01/.test(of(await p.rows(), 'Kedai Tiub Uji')[0].source_link))
  },
  async maps(p, ok) {
    await p.share('https://maps.app.goo.gl/ContohPeta1?g_st=ic')
    await p.start()
    ok('a place shared from Google Maps goes on the sheet by itself', await p.until(async () => of(await p.rows(), 'Kedai Peta Uji').length === 1))
    ok('where Google has it', Math.abs((of(await p.rows(), 'Kedai Peta Uji')[0]?.lat ?? 0) - 3.0449) < 0.001)
  },
  async offline(p, ok) {
    const n = (await p.rows()).length
    await p.share(T + '2')
    await p.start()
    await p.choose()
    p.net.on = false
    await p.form.getByRole('button', { name: /^Save kedai teka/i }).click()
    await p.waitForTimeout(900)
    ok('an answer with no signal waits on the phone', (await p.rows()).length === n && await p.left() === 1)
    await p.reload()
    await p.waitForTimeout(1200)
    p.net.on = true
    await p.evaluate(() => dispatchEvent(new Event('online')))
    ok('and reaches the sheet later, once, though the app was closed', await p.until(async () => await p.left() === 0) && of(await p.rows(), 'kedai teka').length === 1 && (await p.rows()).length === n + 1)
  },
  async closing(p, ok) {
    const n = (await p.rows()).length
    await p.share(T + '3')
    await p.share(T + '2')
    await p.start()
    ok('nothing is lost when the app is closed while it reads', (await p.waitForTimeout(250), await p.left()) === 2)
    await p.reload()
    ok('it asks about both the next time', await p.until(async () => /2 links need you/.test(await p.locator('body').innerText())) && (await p.rows()).length === n)
  },
  async thrown(p, ok) {
    const n = (await p.rows()).length
    await p.share(T + '2')
    await p.start()
    await p.choose()
    await p.form.getByRole('button', { name: /^Throw away/ }).click()
    ok('a link that is thrown away can be taken back at once', await p.form.getByRole('button', { name: 'Undo' }).count() === 1 && await p.left() === 1)
    await p.form.getByRole('button', { name: 'Close' }).click()
    ok('and is gone when the sheet is closed', await p.until(async () => await p.left() === 0) && (await p.rows()).length === n)
  },
}
const SHAPES = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, laptop: { viewport: { width: 1280, height: 800 } } }
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const want = process.argv[2] ? process.argv.slice(2) : Object.keys(parts)
  const jobs = Object.keys(SHAPES).flatMap((s) => want.map((k) => [s, k]))
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const [s, k] = j, say = `${s} ${k}`
      const ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `${say}: ${what}`, more) }
      let p
      try {
        p = await open(`${s}${k}`, SHAPES[s])
        await parts[k](p, ok, async (n) => { if (OUT) await p.screenshot({ path: `${OUT}/drops-${s}-${n}.png` }) })
        ok('no errors', !p.errs.length, p.errs[0])
      } catch (e) { bad++; console.log('FAIL ', `${say}: stopped`, String(e).replace(/\s+/g, ' ').slice(0, 260)) }
      await p?.context().close()
    }
  }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
