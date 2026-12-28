// stress.cjs [part] [seed] : things that ought never to happen, and do. Broken data, random tapping, the clock, a bad connection, access rules and large text.
// Parts: broken tap-phone tap-laptop clock abroad roads offline access policy large. The tapping is the same for the same seed, 1 unless another is given.
const { chromium } = require('playwright'), fs = require('fs')
const S = __dirname + '/'
require('child_process').execFileSync('node', [S + 'many.cjs'])
const AXE = require('path').join(S, '../../node_modules/axe-core/axe.min.js')
const SEED = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 1)
let bad = 0, b
const say = (part) => (what, yes, more = '') => { if (!yes) bad++; console.log(yes ? '  ok ' : 'FAIL ', `${part}: ${what}`, more) }
const HEAD = ['id', 'name', 'category', 'area', 'cuisine', 'price_raw', 'lat', 'lng', 'geo_confidence', 'google_name', 'place_id', 'google_rating', 'google_reviews', 'visited', 'visited_at', 'rating', 'review', 'earlier_visits', 'plan_at', 'notes', 'source_link', 'source_tabs', 'hours', 'people', 'hidden']
const good = { category: 'food', lat: 3.0755, lng: 101.6067, geo_confidence: 'high', visited: false }
const table = (rows) => [HEAD, ...rows.map((r) => HEAD.map((h) => r[h] ?? ''))]
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, LAPTOP = { viewport: { width: 1440, height: 860 } }
const HERE = { permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 } }

const open = async (shape, values, { when, roads = true, more = {}, before } = {}) => {
  const c = await b.newContext({ timezoneId: 'Asia/Kuala_Lumpur', ...HERE, serviceWorkers: 'block', ...shape, ...more })
  c.setDefaultTimeout(20000)
  if (roads) await require('./roads.cjs')(c)
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(`${e.name} ${e.message} ${e.stack ?? ''}`.slice(0, 600)))
  p.on('console', async (m) => {
    if (m.type() !== 'error' || /Failed to load|net::|CORS/.test(m.text())) return
    // The map writes down a part it could not fetch as an object, so what is in it is read. With no signal that is as it should be.
    const said = await m.args()[0]?.evaluate((e) => String(e?.message ?? e)).catch(() => m.text())
    if (!/Failed to fetch.*tiles\.openfreemap\.org/.test(said) || !p.unplugged) p.errs.push(`console: ${said}`.slice(0, 600))
  })
  if (when) await p.clock.install({ time: new Date(when) })
  if (before) await before(p, c)
  await p.addInitScript((v) => { if (localStorage.getItem('dekat.fromFile')) return; localStorage.setItem('dekat.fromFile', '1'); localStorage.setItem('dekat.list', JSON.stringify({ values: v, readAt: null, queue: [] })) }, values)
  await p.goto('http://localhost:4173/')
  await p.locator('nav[aria-label="Pages"]').waitFor()
  await p.waitForTimeout(1500)
  return p
}
const many = () => JSON.parse(fs.readFileSync(S + 'out/many.json')).values
const go = async (p, tab) => { await p.getByRole('button', { name: tab, exact: true }).click(); await p.waitForTimeout(900) }
const TABS = ['Nearby', 'Discover', 'Insights', 'Been']
/** Words that only a mistake puts on a screen. */
const odd = (p) => p.evaluate(() => {
  const text = [...document.querySelectorAll('.shell, dialog[open]')].map((e) => e.textContent).join(' ')
  const attrs = [...document.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')).join(' ')
  return `${text} ${attrs}`.match(/.{0,30}(?:undefined|NaN|\[object|Invalid Date|Infinity).{0,20}/)?.[0] ?? ''
})
const alive = (p) => p.evaluate(() => !!document.querySelector('nav[aria-label="Pages"], .sheet-scroll') && document.body.innerText.trim().length > 20)

const LONG = 'Restoran Yang Namanya Tidak Berkesudahan '.repeat(8).slice(0, 300)
const BROKEN = [
  { id: 'fo-00000001', name: '<img src=x onerror="window.hurt=1"><b>Tebal</b>', notes: '<script>window.hurt=1</script>', cuisine: '"><svg onload=window.hurt=1>', source_link: 'javascript:window.hurt=1' },
  { id: 'fo-00000002', name: 'مطعم الليل' }, { id: 'fo-00000003', name: '月光小馆' }, { id: 'fo-00000004', name: '🍜🔥 Mi 👨‍👩‍👧‍👦' }, { id: 'fo-00000005', name: LONG, notes: 'x'.repeat(3000) },
  { id: 'fo-00000006', name: 'Pin Kosong', lat: 0, lng: 0 }, { id: 'fo-00000007', name: 'Pin Jauh', lat: 999, lng: 999 }, { id: 'fo-00000008', name: 'Pin Kata', lat: 'abc', lng: '' }, { id: 'fo-00000009', name: 'Tiada Pin', lat: '', lng: '', geo_confidence: 'skipped' },
  { id: 'zz-0000000a', name: 'Jenis Pelik', category: 'spaceship' }, { id: 'fo-0000000b', name: 'Tarikh Rosak', visited: true, visited_at: '2026-13-45', earlier_visits: 'semalam, 99/99/9999', rating: 'lima' },
  { id: 'fo-0000000c', name: 'Rancangan Rosak', plan_at: 'esok lusa' }, { id: 'fo-0000000d', name: 'Waktu Rosak', hours: 'Mo-Xx 99:99-??' }, { id: 'fo-0000000e', name: 'Orang Rosak', people: '{"Aina":' }, { id: 'fo-0000000f', name: 'Orang Pelik', people: '{"Aina":null,"Budi":[1],"Cik":{"visited":true,"rating":{"a":1},"visited_at":7}}' },
  { id: 'fo-00000010', name: 'Kembar Satu' }, { id: 'fo-00000010', name: 'Kembar Dua' }, { id: 'fo-00000011', name: 'Bintang Banyak', visited: true, rating: 99, google_rating: 'bagus', google_reviews: -5 }, { id: '', name: 'Tiada Id' }, { id: 'fo-00000012', name: '' },
]

/** Presses, drags, types and turns without a plan, but the same way each time. */
async function tapping(ok, shape, seconds) {
  let n = SEED * 7919
  const random = () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648)
  const p = await open(shape, many())
  const last = []
  let dead = ''
  // Nothing may leave the app: links to other sites open nowhere.
  await p.context().route((u) => !/localhost|openfreemap|routing\.openstreetmap/.test(u.hostname), (r) => r.abort())
  p.context().on('page', (x) => x !== p && void x.close().catch(() => {}))
  const WORDS = ['ramen', '🍜', "'; --", '<b>', '   ', 'ﷺ', 'sushi sunway', '0', 'a'.repeat(200)]
  for (const end = Date.now() + seconds * 1000; Date.now() < end; ) {
    const size = p.viewportSize(), what = random(), x = Math.floor(random() * size.width), y = Math.floor(random() * size.height)
    const step = what < 0.62 ? 'press' : what < 0.76 ? 'drag' : what < 0.86 ? 'type' : what < 0.94 ? 'Escape' : what < 0.97 ? 'back' : 'turn'
    last.push(`${step} ${x},${y}`)
    try {
      if (step === 'press') await p.mouse.click(x, y)
      else if (step === 'drag') { await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(Math.floor(random() * size.width), Math.floor(random() * size.height), { steps: 5 }); await p.mouse.up() }
      else if (step === 'type') { const f = p.locator('input:visible:not([type=file]):not([type=date]):not([type=time]):not([type=range]):not([type=checkbox]), textarea:visible'); const c = await f.count(); if (c) await f.nth(Math.floor(random() * c)).fill(WORDS[Math.floor(random() * WORDS.length)], { timeout: 800 }).catch(() => {}) }
      else if (step === 'Escape') await p.keyboard.press('Escape')
      else if (step === 'back') await p.evaluate(() => { if (history.state?.dekat) history.back() })
      else await p.setViewportSize({ width: size.height, height: size.width })
      await p.waitForTimeout(60)
      if (!(await alive(p))) dead = 'an empty screen'
      else { const o = await odd(p); if (o) dead = `“${o}”` }
    } catch (e) { dead = String(e).slice(0, 160) }
    if (dead || p.errs.length) break
  }
  ok(`${last.length} random steps in ${seconds} s, seed ${SEED}`, !dead && !p.errs.length && last.length > 60, dead || p.errs[0] ? `${dead || p.errs[0]} after ${last.slice(-6).join('; ')}` : '')
  await p.context().close()
}

const parts = {
  async broken(ok) {
    for (const [what, rows] of [['broken rows', BROKEN.map((r) => ({ ...good, ...r }))], ['an empty list', []], ['one place', [{ ...good, id: 'fo-00000001', name: 'Satu Saja' }]], ['all visited', [1, 2, 3].map((n) => ({ ...good, id: `fo-0000000${n}`, name: `Sudah ${n}`, visited: true, visited_at: '2026-12-0' + n, rating: n }))]]) {
      const p = await open(PHONE, table(rows))
      const seen = []
      const check = async (where) => { const o = await odd(p); if (o) seen.push(`${where}: ${o}`); if (!(await alive(p))) seen.push(`${where}: empty`); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) seen.push(`${where}: wider by ${wide}`) }
      for (const t of TABS) { await go(p, t); await check(t) }
      if (what === 'broken rows') {
        for (const name of ['Tebal', 'مطعم', '月光', 'Restoran Yang', 'Pin Kosong', 'Pin Jauh', 'Tiada Pin', 'Jenis', 'Waktu', 'Orang Pelik', 'Kembar']) {
          await p.getByRole('searchbox').fill(name)
          await p.waitForTimeout(500)
          const row = p.locator('.sheet-body li [data-place]').first()
          if (!(await row.count())) { seen.push(`${name}: not found by searching`); continue }
          await row.click()
          await p.locator('article h2').waitFor()
          await p.waitForTimeout(250)
          await check(name)
          if (await p.locator('a[href^="javascript"]').count()) seen.push(`${name}: a link that runs a script`)
          await p.getByRole('button', { name: 'Back to the list' }).click()
          await p.waitForTimeout(350)
        }
        ok('nothing in the words is run or drawn as a page', await p.evaluate(() => !window.hurt && ![...document.querySelectorAll('.shell b')].some((e) => e.textContent === 'Tebal')))
      }
      ok(`${what}: every page holds`, !seen.length, seen.slice(0, 4).join(' | '))
      ok(`${what}: no errors`, !p.errs.length, p.errs[0])
      await p.context().close()
    }
  },
  'tap-phone': (ok) => tapping(ok, PHONE, 40),
  'tap-laptop': (ok) => tapping(ok, LAPTOP, 40),
  async clock(ok) {
    for (const [when, what] of [['2026-12-29T23:20:00+08:00', 'late in the evening'], ['2026-12-29T01:20:00+08:00', 'after midnight'], ['2026-12-29T04:50:00+08:00', 'before dawn'], ['2026-12-31T23:40:00+08:00', 'New Year’s Eve']]) {
      const p = await open(PHONE, many(), { when })
      const seen = []
      for (const t of TABS) { await go(p, t); const o = await odd(p); if (o) seen.push(`${t}: ${o}`) }
      await go(p, 'Insights')
      const board = p.locator('section[aria-label="When to leave"]')
      const words = await board.locator('h2').innerText(), now = Number(await board.locator('.figure').innerText())
      // "Best at 9 pm, with 65 in reach" may not be less than what is in reach now.
      const best = words.match(/^Best at .*?with (\d+)/)
      ok(`${what}: the advice is not worse than leaving now`, !best || Number(best[1]) >= now || /later|today|tomorrow/i.test(words), `${now} now. ${words}`)
      ok(`${what}: every page holds`, !seen.length && !p.errs.length, seen[0] ?? p.errs[0])
      if (/New Year/.test(what)) {
        await p.clock.runFor(2 * 3600_000)
        await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
        await p.waitForTimeout(1200)
        const later = await board.innerText().catch(() => '')
        ok('two hours later, in the new year, it still holds', (await alive(p)) && !(await odd(p)) && !p.errs.length && later.length > 0, later.split('\n')[0])
      }
      await p.context().close()
    }
  },
  // The same moment on a phone at home and on one that is set to London: doors, traffic and plans go by the clock in Malaysia.
  async abroad(ok) {
    const seen = []
    for (const timezoneId of ['Asia/Kuala_Lumpur', 'Europe/London']) {
      const p = await open(PHONE, many(), { when: '2026-12-29T18:30:00+08:00', more: { timezoneId } })
      const rows = await p.locator('.sheet-body li').allInnerTexts()
      await go(p, 'Insights')
      const board = await p.locator('section[aria-label="When to leave"]').innerText()
      seen.push({ rows: rows.slice(0, 12).join('|').replace(/\s+/g, ' '), board: board.replace(/\s+/g, ' ') })
      ok(`abroad: no errors with the phone set to ${timezoneId}`, !p.errs.length, p.errs[0])
      await p.context().close()
    }
    ok('abroad: the same minutes and doors in the list', seen[0].rows.length > 100 && seen[0].rows === seen[1].rows, seen.map((s) => s.rows.slice(0, 130)).join(' <> '))
    ok('abroad: the same advice on Insights', seen[0].board === seen[1].board, seen.map((s) => s.board.slice(0, 90)).join(' <> '))
  },
  async roads(ok) {
    for (const [what, answer] of [['never answers', () => {}], ['answers without a table', (r) => r.fulfill({ json: { code: 'Ok' }, headers: { 'access-control-allow-origin': '*' } })], ['answers with nonsense', (r) => r.fulfill({ body: '<html>busy</html>', headers: { 'access-control-allow-origin': '*' } })], ['is too busy', (r) => r.fulfill({ status: 429, body: '', headers: { 'access-control-allow-origin': '*' } })]]) {
      let asked = 0
      const p = await open(PHONE, many(), { roads: false, before: (_, c) => c.route('https://routing.openstreetmap.de/**', (r) => { asked++; return answer(r) }) })
      await p.locator('.sheet-body li [data-place]').nth(3).click()
      await p.waitForTimeout(700)
      await p.getByRole('button', { name: 'Back to the list' }).click()
      await go(p, 'Insights')
      await go(p, 'Nearby')
      const said = await p.locator('.sheet-body li [data-place]').evaluateAll((r) => r.map((x) => x.textContent).filter((t) => /minute drive/.test(t)).length)
      ok(`a road service that ${what}: the list is there, with no drive made up`, (await p.locator('.sheet-body li [data-place]').count()) > 5 && !said && !(await odd(p)) && !p.errs.length, p.errs[0] ?? (said ? `${said} drives` : ''))
      const before = asked
      await p.waitForTimeout(4000)
      ok(`a road service that ${what}: it is not asked over and over`, asked - before <= 2 && asked < 12, `${asked} questions`)
      await p.context().close()
    }
    const p = await open(PHONE, many(), { more: { permissions: [], geolocation: undefined } })
    ok('with no position it offers an area', (await p.getByRole('button', { name: 'Choose an area' }).count()) > 0 && !p.errs.length, p.errs[0])
    await p.context().close()
  },
  async offline(ok) {
    const p = await open(PHONE, many(), { more: { serviceWorkers: 'allow' } })
    await p.evaluate(() => navigator.serviceWorker.ready)
    await p.waitForTimeout(1500)
    await p.reload()
    await p.waitForTimeout(3000)
    p.unplugged = true
    await p.context().setOffline(true)
    await p.reload()
    await p.waitForTimeout(2500)
    const seen = []
    for (const t of TABS) { await go(p, t); if (!(await alive(p)) || (await odd(p))) seen.push(t) }
    ok('every page opens with no signal', !seen.length && !p.errs.length, seen.join() || p.errs[0])
    await p.context().close()
  },
  async access(ok) {
    for (const [shape, what] of [[PHONE, 'phone'], [LAPTOP, 'laptop']]) {
      // The page's own rules refuse a script from outside, as they should. This one is only for looking.
      const p = await open(shape, many(), { more: { bypassCSP: true } })
      await p.addScriptTag({ path: AXE })
      const look = async () => (await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: false } } })).violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}, ${v.nodes[0].html.slice(0, 110)}`)))
      const found = []
      const at = async (where) => { for (const v of await look()) found.push(`${where}: ${v}`) }
      for (const t of TABS) { await go(p, t); await at(t) }
      await go(p, 'Nearby')
      await p.locator('.sheet-body li [data-place]').first().click()
      await p.waitForTimeout(700)
      await at('a place')
      await p.getByRole('button', { name: 'Back to the list' }).click()
      await p.waitForTimeout(400)
      for (const n of ['Settings', 'Plan and share', 'Add', 'Pick for me']) { await p.getByRole('button', { name: n }).first().click(); await p.waitForTimeout(900); await at(n); await p.keyboard.press('Escape'); await p.waitForTimeout(500) }
      ok(`${what}: no access rule is broken`, !found.length, [...new Set(found)].slice(0, 8).join('\n        '))
      // Contrast is measured by contrast.cjs, against the real pixels. This shows that the rules would notice a fault at all.
      await p.evaluate(() => { const x = document.createElement('button'); document.querySelector('nav[aria-label="Pages"]').append(x) })
      ok(`${what}: a button without a name would be noticed`, (await look()).some((v) => v.startsWith('button-name')))
      await p.context().close()
    }
  },
  /** The page's own rules for what may run and load: nothing of the app is refused, and what somebody slips in is. */
  async policy(ok) {
    const c = await b.newContext({ timezoneId: 'Asia/Kuala_Lumpur', ...HERE, ...LAPTOP })
    c.setDefaultTimeout(20000)
    await require('./roads.cjs')(c)
    const rows = table([{ ...good, id: 'fo-00000001', name: 'Dari Helaian' }, { ...good, id: 'fo-00000002', name: 'Dua', lat: 3.08, source_link: 'https://www.tiktok.com/@x/video/7000000000000000001' }])
    const heard = []
    // Google really answers by sending the page on to script.googleusercontent.com. Playwright cannot stand in for that, and connect-src allows any https address.
    await c.route('https://script.google.com/**', (r) => { const m = r.request().postDataJSON(); heard.push(m.action); return r.fulfill({ json: { ok: true, data: m.action === 'sync' ? { rows, fresh: [], tabs: {}, who: '', owner: '' } : m.action === 'lookup' ? [] : {} }, headers: { 'access-control-allow-origin': '*' } }) })
    await c.route('https://nominatim.openstreetmap.org/**', (r) => r.fulfill({ json: [{ lat: '3.1', lon: '101.6', name: 'Zzq Jauh', display_name: 'Zzq Jauh', category: 'amenity' }], headers: { 'access-control-allow-origin': '*' } }))
    await c.route('https://www.tiktok.com/**', (r) => r.fulfill({ contentType: 'text/html', body: 'player' }))
    const p = await c.newPage(), errs = []
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
    await p.addInitScript(() => { window.refused = []; addEventListener('securitypolicyviolation', (e) => window.refused.push(`${e.effectiveDirective}: ${e.blockedURI}`)) })
    const all = []
    const note = async () => all.push(...(await p.evaluate(() => window.refused.splice(0))))
    await p.goto('http://localhost:4173/#connect=dekat:' + Buffer.from(JSON.stringify({ u: 'https://script.google.com/macros/s/ONE/exec', k: 'a'.repeat(64) })).toString('base64url'))
    await p.waitForTimeout(3000)
    await p.keyboard.press('Escape')
    ok('the page has rules', await p.locator('meta[http-equiv="Content-Security-Policy"]').count() === 1)
    ok('the sheet connects and is read', (await p.locator('.sheet-body li [data-place]').count()) === 2, heard.join())
    ok('the figures have their own font', await p.evaluate(() => [...document.fonts].some((f) => /Figure|Extra Condensed/i.test(f.family) && f.status === 'loaded')))
    ok('the map is drawn, with its tags', await p.evaluate(() => window.dekatMap?.isStyleLoaded() && window.dekatMap.queryRenderedFeatures({ layers: ['tag'] }).length > 0 && window.dekatMap.queryRenderedFeatures().length > 50))
    await p.locator('.sheet-body li button', { hasText: 'Dua' }).first().click()
    await p.waitForTimeout(700)
    await p.getByRole('button', { name: 'Play the TikTok' }).click()
    await p.waitForTimeout(700)
    ok('a TikTok plays in the page', (await p.frames().find((f) => /tiktok/.test(f.url()))?.locator('body').innerText().catch(() => '')) === 'player')
    await p.locator('article input[type=file]').first().setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
    await p.waitForTimeout(900)
    ok('a photo of one’s own shows', await p.locator('article img[src^="blob:"]').first().evaluate((i) => i.naturalWidth > 0).catch(() => false))
    await p.getByRole('button', { name: 'I’ve been' }).click()
    await p.waitForTimeout(500)
    await p.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click()
    await p.waitForTimeout(900)
    ok('a change reaches the sheet', heard.includes('update'), heard.join())
    await p.getByRole('button', { name: 'Back to the list' }).click()
    await p.getByRole('searchbox').fill('zzqjauh')
    await p.waitForTimeout(700)
    await p.getByRole('searchbox').press('Enter')
    await p.getByText('Zzq Jauh').first().waitFor().catch(() => {})
    ok('searching further finds a place', (await p.getByText('Zzq Jauh').count()) > 0)
    await p.getByRole('button', { name: 'Clear the search' }).click()
    for (const t of TABS) { await go(p, t); await note() }
    await p.evaluate(() => navigator.serviceWorker.ready)
    await p.waitForTimeout(1000)
    await p.reload()
    await p.waitForTimeout(2500)
    ok('the service worker has the page', await p.evaluate(() => !!navigator.serviceWorker.controller))
    await note()
    ok('nothing of the app is refused', !all.length && !errs.length, all.slice(0, 5).join('; ') || errs[0])
    // Everything somebody might slip in.
    const slip = await p.evaluate(async () => {
      window.hurt = []
      window.refused.length = 0
      const s = document.createElement('script'); s.textContent = 'window.hurt.push("inline")'; document.body.append(s)
      const o = document.createElement('script'); o.src = 'https://example.com/x.js'; document.body.append(o)
      const d = document.createElement('div'); d.innerHTML = '<img src="data:x" onerror="window.hurt.push(\'handler\')">'; document.body.append(d)
      // A moment later, because what a check runs directly is let through.
      setTimeout(() => { try { (0, eval)('window.hurt.push("eval")') } catch { window.evalRefused = true } }, 50)
      const f = document.createElement('iframe'); f.src = 'https://example.com/'; document.body.append(f)
      const base = document.createElement('base'); base.href = 'https://example.com/'; document.head.append(base)
      await new Promise((k) => setTimeout(k, 800))
      return { evalRefused: window.evalRefused, hurt: window.hurt, refused: [...new Set(window.refused.map((r) => r.split(':')[0]))].sort(), base: document.baseURI }
    })
    ok('code that somebody slips in does not run', !slip.hurt.length && slip.evalRefused && /localhost/.test(slip.base) && ['script-src-elem', 'script-src-attr', 'frame-src', 'base-uri'].every((d) => slip.refused.includes(d)), `${slip.hurt.join()} refused: ${slip.refused.join(', ')}`)
    await c.close()
  },
  /** With letters twice their size the list still needs room to be read. */
  async large(ok) {
    for (const [w, h] of [[320, 568], [390, 844]]) {
      const p = await open({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }, many())
      await p.addStyleTag({ content: 'html{font-size:200%!important}' })
      await p.waitForTimeout(800)
      for (const t of ['Nearby', 'Insights', 'Been']) {
        await go(p, t)
        const free = await p.evaluate(() => {
          const s = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert)
          s.scrollTo({ top: s.querySelector('.sheet-gap').offsetHeight + 700, behavior: 'instant' })
          return new Promise((done) => setTimeout(() => {
            // How much of the height, down the middle of the screen, belongs to the list and not to what lies over it.
            let n = 0
            for (let y = 0; y < innerHeight; y += 4) { const e = document.elementFromPoint(innerWidth / 2, y); if (e?.closest('.sheet-body') && !e.closest('.board-head')) n += 4 }
            return done(Math.round((n / innerHeight) * 100))
          }, 500))
        })
        ok(`${w} x ${h}, ${t}: the list keeps at least half the screen`, free >= 50, `${free}%`)
      }
      await p.screenshot({ path: `${S}out/large-${w}.png` })
      await p.context().close()
    }
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const asked = process.argv.slice(2).filter((a) => a in parts), line = asked.length ? asked : Object.keys(parts)
  await Promise.all([0, 1].map(async () => { for (let k = line.shift(); k; k = line.shift()) await parts[k](say(k)).catch((e) => { bad++; console.log('FAIL ', `${k}: stopped`, String(e).replace(/\s+/g, ' ').slice(0, 300)) }) }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
