// links.cjs [part] : what the form for adding a place does with a link from TikTok, YouTube, Instagram and Google Maps, on a phone and on a laptop.
// Parts: closed caption field youtube tiktok known maps other several draft page. All places and posts are made up. PORT, and OUT for pictures, can be set.
const { chromium } = require('playwright'), S = __dirname + '/', PORT = process.env.PORT || 4173, OUT = process.env.OUT || S + 'out/'
let bad = 0, b
const HEAD = ['id', 'name', 'category', 'cuisine', 'lat', 'lng', 'geo_confidence', 'visited', 'source_link', 'source_tabs']
const food = { category: 'food', cuisine: 'Malay', lat: 3.0755, lng: 101.6067, geo_confidence: 'high', visited: false, source_tabs: 'App' }
const TT = 'https://www.tiktok.com/@contoh/video/7000000000000000', IG = 'https://www.instagram.com/reel/CoNtOh12345/', YT = 'https://youtu.be/coNtoh_1234'
const LIST = [
  { ...food, id: 'fo-00000001', name: 'Warung Satu Contoh' },
  { ...food, id: 'fo-00000002', name: 'Kedai Dua Contoh', lat: 3.08, source_link: 'https://www.youtube.com/watch?v=otherVid_01' },
  { ...food, id: 'fo-00000003', name: 'Kedai Tiga Contoh', lat: 3.09, source_link: TT + '009' },
  { ...food, id: 'fo-00000004', name: 'Kedai Empat Contoh', lat: 3.1, source_link: 'https://blog.example/kedai-empat' },
]
const CAPTION = 'Nasi lemak sedap gila, wajib cuba!\n📍 Warung Pinggir Zzq, Bandar Sunway\nRM12 sepinggan #nasilemak #sunway'
const MANY = '3 tempat makan wajib cuba di Sunway!\n1. Warung Zzq Satu, Bandar Sunway\n2. Warung Satu Contoh, Bandar Sunway\n3. Kedai Zzq Tiga, Subang Jaya\n#sunway #makan'
const post = (id, caption) => ({ id, kind: 'video', author: 'Contoh', caption, place: null, onScreen: [], handles: [], spoken: '', cover: '' })

const open = async (shape) => {
  const c = await b.newContext({ ...shape, timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block', reducedMotion: 'reduce' })
  c.setDefaultTimeout(7000)
  await require(S + 'roads.cjs')(c)
  const added = []
  await c.route('https://script.google.com/**', (r) => {
    const m = r.request().postDataJSON(), ops = m.action === 'many' ? m.ops : [m]
    added.push(...ops.filter((o) => o.action === 'add').map((o) => o.row))
    const data = m.action === 'sync' ? { rows: [HEAD, ...LIST.map((x) => HEAD.map((h) => x[h] ?? '')), ...added.map((x) => HEAD.map((h) => x[h] ?? ''))], fresh: [], tabs: {}, who: '', owner: '' }
      : m.action === 'many' ? { said: m.ops.map(() => '') }
      : m.action === 'tiktok' ? (/7000000000000000111/.test(m.url) ? post('7000000000000000111', MANY) : /vt\.tiktok/.test(m.url) ? post('7000000000000000009', '') : post('7000000000000000010', CAPTION))
      : m.action === 'youtube' ? post('coNtoh_1234', CAPTION) : m.action === 'lookup' ? [] : {}
    return r.fulfill({ json: { ok: true, data }, headers: { 'access-control-allow-origin': '*' } })
  })
  // Pages side by side share one clipboard, so each gets one of its own.
  await c.addInitScript(() => { let kept = ''; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { kept = t }, readText: async () => kept } }) })
  const p = await c.newPage()
  p.errs = []
  p.added = added
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)))
  await p.goto(`http://localhost:${PORT}/#connect=dekat:` + Buffer.from(JSON.stringify({ u: 'https://script.google.com/macros/s/ONE/exec', k: 'a'.repeat(64) })).toString('base64url'))
  await p.locator('.sheet-body li [data-place="fo-00000001"]').first().waitFor({ state: 'attached' })
  await p.waitForTimeout(900)
  for (let i = 0; i < 4 && await p.locator('dialog[open]').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
  await p.waitForTimeout(500)
  p.form = p.getByRole('dialog', { name: 'Add a place' })
  p.field = p.form.locator('input').first()
  p.copy = (t) => p.evaluate((x) => navigator.clipboard.writeText(x), t)
  p.press = (n) => p.form.getByRole('button', { name: n }).click()
  p.settle = async () => { await p.waitForTimeout(300); await p.form.locator('[role=status]').waitFor({ state: 'detached' }); await p.waitForTimeout(200) }
  p.add = async (t) => {
    await p.locator('nav[aria-label=Pages]').getByRole('button', { name: 'Add', exact: true }).click()
    await p.form.waitFor()
    if (t) { await p.copy(t); await p.press('Paste a link'); await p.settle() }
  }
  p.save = async () => { await p.form.locator('.form-foot button').click(); await p.waitForTimeout(900) }
  return p
}
const nameless = async (p) => !/https?:/.test(await p.field.inputValue())

const parts = {
  /** Instagram does not let itself be read. */
  async closed(p, ok, shot) {
    await p.add(IG)
    ok('an Instagram link is not the name', await nameless(p), await p.field.inputValue())
    ok('it says the link is kept', /Link kept/.test(await p.form.innerText()))
    await shot('closed')
    await p.field.fill('Kedai Taip Sendiri')
    await p.save()
    ok('it is kept as the link of the place', p.added[0]?.name === 'Kedai Taip Sendiri' && p.added[0].source_link === IG, JSON.stringify(p.added[0] ?? null)?.slice(0, 160))
  },
  async caption(p, ok, shot) {
    await p.add(IG)
    const paste = p.form.getByRole('button', { name: 'Paste the caption' })
    ok('there is a button for the caption', await paste.count() === 1)
    await paste.click()
    await p.waitForTimeout(400)
    ok('the link again is not taken for a caption', await nameless(p) && /still the link/.test(await p.form.innerText()))
    await p.copy(CAPTION + '\nMore on https://youtube.com/shorts/anotherOne1')
    await paste.click()
    await p.settle()
    ok('the caption fills in the name', /Warung Pinggir Zzq/.test(await p.field.inputValue()), await p.field.inputValue())
    await shot('caption')
    await p.save()
    ok('and the first link stays', p.added[0]?.source_link === IG && /Pinggir/.test(p.added[0].name), p.added[0]?.source_link)
  },
  /** Not with the button, but into the field, which is what happens when the phone does not allow the button. */
  async field(p, ok) {
    await p.add()
    await p.field.fill('Look at this! ' + IG)
    await p.settle()
    ok('a link in the field is not the name', await nameless(p), await p.field.inputValue())
    await p.field.fill(CAPTION)
    await p.settle()
    ok('nor is a caption after it', /Warung Pinggir Zzq/.test(await p.field.inputValue()), await p.field.inputValue())
    await p.save()
    ok('and the link is kept', p.added[0]?.source_link === IG, p.added[0]?.source_link)
  },
  async youtube(p, ok, shot) {
    await p.add(YT)
    ok('a YouTube link is not the name', await nameless(p), await p.field.inputValue())
    ok('another video is not this one', !/You already have/.test(await p.form.innerText()))
    await shot('youtube')
    await p.field.fill('Kedai Video')
    await p.save()
    ok('it is kept as the link of the place', p.added[0]?.source_link === YT, p.added[0]?.source_link)
  },
  async tiktok(p, ok) {
    await p.add('Tengok ni ' + TT + '010?is_from_webapp=1')
    ok('a TikTok still fills in the name', /Warung Pinggir Zzq/.test(await p.field.inputValue()), await p.field.inputValue())
    await p.save()
    ok('and is kept', /7000000000000000010/.test(p.added[0]?.source_link ?? ''))
    ok('and its number is known, to play it', await p.evaluate((id) => JSON.parse(localStorage.getItem('dekat.videos') ?? '{}')[id] === '7000000000000000010', p.added[0]?.id))
  },
  async known(p, ok) {
    await p.add('https://vt.tiktok.com/ZSzzq123/')
    ok('a short link to a video that is on the list says so', /You already have Kedai Tiga Contoh/.test((await p.form.innerText()).replace(/\s+/g, ' ')))
    await p.press('Close')
    await p.waitForTimeout(700)
    await p.add('https://youtu.be/otherVid_01?si=abc')
    ok('and so does the short link to a YouTube video', /You already have Kedai Dua Contoh/.test((await p.form.innerText()).replace(/\s+/g, ' ')))
  },
  async maps(p, ok) {
    await p.add('https://www.google.com/maps/place/Kedai+Peta+Zzq,+Jalan+Contoh/@3.08,101.61,17z/data=!3d3.0812!4d101.6123')
    ok('a Maps link gives the name', await p.field.inputValue() === 'Kedai Peta Zzq', await p.field.inputValue())
    await p.save()
    ok('and the spot', Math.abs((p.added[0]?.lat ?? 0) - 3.0812) < 1e-6, `${p.added[0]?.lat}`)
  },
  async other(p, ok) {
    await p.add('https://blog.example/tempat-makan-sunway')
    ok('any other link is not the name either', await nameless(p), await p.field.inputValue())
    await p.field.fill('Kedai Blog')
    await p.save()
    ok('and is kept', p.added[0]?.source_link === 'https://blog.example/tempat-makan-sunway', p.added[0]?.source_link)
  },
  async several(p, ok, shot) {
    await p.add(TT + '111')
    const boxes = p.form.getByRole('checkbox')
    ok('a post with three places shows three', await boxes.count() === 3, `${await boxes.count()}`)
    const on = await boxes.evaluateAll((x) => x.map((e) => e.checked ?? e.getAttribute('aria-checked') === 'true'))
    ok('the one that is on the list is not ticked', on.filter(Boolean).length === 2 && !on[1], on.join())
    ok('and it says so', /Warung Satu Contoh[^]*on your list|on your list[^]*Warung Satu Contoh/i.test(await p.form.innerText()))
    await shot('several')
    await p.press('Save 2 places')
    await p.waitForTimeout(1200)
    ok('both are saved, each with the link and an id of its own', p.added.length === 2 && p.added.every((r) => r.source_link === TT + '111') && p.added[0].id !== p.added[1].id, p.added.map((r) => r.name).join(', '))
    ok('and the form is closed', await p.form.count() === 0)
  },
  /** An iPhone closes the app while another one is open. */
  async draft(p, ok) {
    await p.add(IG)
    await p.field.fill('Kedai Separuh')
    await p.waitForTimeout(300)
    await p.reload()
    await p.form.waitFor()
    ok('the name typed after a link is still there', await p.field.inputValue() === 'Kedai Separuh', await p.field.inputValue())
    await p.save()
    ok('and the link', p.added.at(-1)?.source_link === IG)
  },
  async page(p, ok) {
    const see = async (n) => { await p.locator('.sheet-body li button', { hasText: n }).first().evaluate((e) => e.click()); await p.waitForTimeout(700); const t = await p.locator('article').innerText(); await p.getByRole('button', { name: 'Back to the list' }).click(); await p.waitForTimeout(600); return t }
    const two = await see('Kedai Dua Contoh')
    ok('a YouTube link says YouTube', /on YouTube/.test(two) && !/on TikTok/.test(two))
    ok('a TikTok link says TikTok', /Play the TikTok/.test(await see('Kedai Tiga Contoh')))
    ok('any other link says where it goes', /blog\.example/.test(await see('Kedai Empat Contoh')))
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const jobs = []
  for (const part of process.argv[2] ? process.argv.slice(2) : Object.keys(parts)) for (const at of ['phone', 'laptop']) jobs.push([part, at])
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const [part, at] = j, ok = (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `${part}, ${at}: ${what}`, yes ? '' : more) }
      let p
      try {
        p = await open(at === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 860 } })
        await parts[part](p, ok, (n) => p.screenshot({ path: `${OUT}links-${n}-${at}.png` }))
        ok('no errors', !p.errs.length, p.errs[0])
      } catch (e) { bad++; console.log('FAIL ', `${part}, ${at}: stopped`, String(e).replace(/\s+/g, ' ').slice(0, 240)) }
      await p?.context().close()
    }
  }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
