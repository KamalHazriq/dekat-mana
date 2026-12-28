// letters2.cjs [part] : what is read from the sheet's inbox, the ideas that have no place yet, and the plans, with letters of the normal size and twice that.
// Parts: inbox ideas plans. Nothing may be cut off, broken in two, off the screen or covered. All places are made up. PORT, and OUT for the pictures, can be set.
const { chromium } = require('playwright'), S = __dirname + '/', OUT = process.env.OUT || S + 'out/', PORT = process.env.PORT || 4173
let bad = 0, b
const HEAD = ['id', 'name', 'category', 'cuisine', 'lat', 'lng', 'geo_confidence', 'visited', 'plan_at', 'source_tabs']
const day = (n) => new Date(Date.now() + 8 * 3600e3 + n * 864e5).toISOString().slice(0, 10)
const food = { category: 'food', cuisine: 'Malay', lat: 3.0755, lng: 101.6067, geo_confidence: 'high', visited: false, source_tabs: 'App' }
const LIST = [
  { ...food, id: 'fo-00000001', name: 'Restoran Sambal Belacan Kampung Contoh', plan_at: day(1) },
  { ...food, id: 'fo-00000002', name: 'Warung Dua', lat: 3.08, plan_at: day(1) },
  { ...food, id: 'fo-00000003', name: 'Kedai Tiga Beradik Contoh', lat: 3.09, plan_at: day(-1) },
  { ...food, id: 'fo-00000004', name: 'Kedai Empat', lat: 3.12 },
  { id: 'ac-00000005', name: 'Bowling', category: 'activity', geo_confidence: 'skipped', visited: false, source_tabs: 'App' },
  { id: 'ac-00000006', name: 'Beach trip', category: 'activity', geo_confidence: 'skipped', visited: false, source_tabs: 'App' },
]
const ROWS = [HEAD, ...LIST.map((r) => HEAD.map((h) => r[h] ?? ''))]
const fresh = (name, area, what, price, i) => ({ tab: 'Foodies', key: `k${i}`, name, area, what, price, link: '', done: false, category: 'food' })
const FRESH = [
  fresh('Kedai Empat', 'Petaling Jaya', 'Malay', 'RM10', 0), fresh('Restoran Sambal Belacan Kampung Contoh', 'Bandar Sunway', 'Malay', '', 1),
  fresh('Restoran Perkampungan Nelayan Contoh', 'Kampung Contoh, Kuala Selangor', 'Seafood', 'RM40-60', 2), fresh('Sup Zzq', '', '', '', 3),
  ...Array.from({ length: 7 }, (_, i) => fresh(`Gerai Zzq Contoh ${i + 1}`, 'Shah Alam', 'Noodles', 'RM8', i + 4)),
]

/** Everything that is wrong with the top form, or with one part of the page. */
const faults = (scope) => {
  const out = [], W = innerWidth, root = scope ? document.querySelector(scope) : [...document.querySelectorAll('dialog[open]')].pop()
  if (!root) return { out: ['nothing to look at'], lost: [] }
  const name = (e) => `“${(e.getAttribute('aria-label') || e.closest('label')?.innerText || e.innerText || '').replace(/\s+/g, ' ').slice(0, 32)}”`
  const shown = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && +s.opacity > 0 && !e.closest('[aria-hidden=true],.sr-only') }
  for (const e of root.querySelectorAll('button, a[href], input, select')) {
    if (!shown(e)) continue
    e.scrollIntoView({ block: 'center', behavior: 'instant' })
    const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), box = (e.closest('label') ?? e).getBoundingClientRect()
    if (!t || !(e.contains(t) || t.contains(e))) out.push(`${name(e)} is covered`)
    if (r.left < -1 || r.right > W + 1) out.push(`${name(e)} is off the screen, ${Math.round(r.left)} to ${Math.round(r.right)}`)
    const home = root.getBoundingClientRect()
    if (r.left < home.left - 1 || r.right > home.right + 1) out.push(`${name(e)} sticks out, ${Math.round(r.left)} to ${Math.round(r.right)} in ${Math.round(home.left)} to ${Math.round(home.right)}`)
    if (box.width < 43.5 || box.height < 43.5) out.push(`${name(e)} is ${Math.round(box.width)} by ${Math.round(box.height)}`)
    if (e.matches('input:not([type=checkbox])')) { const s = getComputedStyle(e), w = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); if (w < 80) out.push(`${name(e)} has ${Math.round(w)} pixels for the words`) }
  }
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange()
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const e = n.parentElement
    if (!n.textContent.trim() || !shown(e) || e.closest('option, svg')) continue
    // Words after the three dots of a shortened line are not drawn.
    let clamp = e
    while (clamp !== root && getComputedStyle(clamp).webkitLineClamp === 'none') clamp = clamp.parentElement
    const foot = clamp === root ? Infinity : clamp.getBoundingClientRect().bottom
    for (const m of n.textContent.matchAll(/[^\s\-–/,]+/g)) {
      range.setStart(n, m.index)
      range.setEnd(n, m.index + m[0].length)
      const lines = [...range.getClientRects()].filter((q) => q.width > 0)
      if (!lines.length || lines[0].top >= foot - 2) continue
      if (new Set(lines.map((q) => Math.round(q.top))).size > 1 && lines.at(-1).top < foot - 2) out.push(`${m[0]} is broken in two`)
      const left = Math.min(...lines.map((q) => q.left)), right = Math.max(...lines.map((q) => q.right))
      for (let a = e; a; a = a === root ? null : a.parentElement) {
        const q = a.getBoundingClientRect(), hides = getComputedStyle(a).overflowX !== 'visible' || a.matches('button, a')
        if (hides && (right > q.right + 1.5 || left < q.left - 1.5)) { out.push(`${m[0]} is cut, ${Math.round(left)} to ${Math.round(right)} in ${Math.round(q.left)} to ${Math.round(q.right)}`); break }
      }
      if (left < -1.5 || right > W + 1.5) out.push(`${m[0]} is off the screen`)
    }
  }
  const lost = [...root.querySelectorAll('*')].filter((e) => shown(e) && getComputedStyle(e).webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 6).map((e) => `${name(e)} shows ${e.clientHeight} of ${e.scrollHeight}`)
  root.querySelectorAll('.sheet-words, .sheet-in').forEach((e) => (e.scrollTop = 0))
  return { out: [...new Set(out)], lost }
}

const open = async (w, h, size, dark) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce', timezoneId: 'Asia/Kuala_Lumpur', permissions: ['geolocation'], geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 18 }, serviceWorkers: 'block' })
  c.setDefaultTimeout(9000)
  await require(S + 'roads.cjs')(c)
  // The sheet answers with what is new in it. Anything else it is asked never gets an answer, so "Finding where they are" stays.
  await c.route('https://script.google.com/**', (r) => { if (r.request().postDataJSON().action === 'sync') return r.fulfill({ json: { ok: true, data: { rows: ROWS, fresh: FRESH, tabs: {}, who: '', owner: '' } }, headers: { 'access-control-allow-origin': '*' } }) })
  await c.addInitScript((z) => { if (z !== 100) document.addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = z + '%')) }, size)
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push(String(e).slice(0, 200)))
  await p.goto(`http://localhost:${PORT}/#connect=dekat:` + Buffer.from(JSON.stringify({ u: 'https://script.google.com/macros/s/ONE/exec', k: 'a'.repeat(64) })).toString('base64url'))
  await p.locator('.sheet-body li [data-place="fo-00000001"]').first().waitFor({ state: 'attached' })
  await p.waitForTimeout(900)
  for (let i = 0; i < 4 && await p.locator('dialog[open]').count(); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(400) }
  await p.waitForTimeout(500)
  return p
}

const parts = {
  async inbox(p, look) {
    await p.getByRole('button', { name: 'Review' }).evaluate((e) => e.click())
    await p.getByRole('dialog', { name: 'New in your sheet' }).waitFor()
    await look('inbox')
    await p.getByRole('button', { name: 'Untick all' }).first().click()
    await look('inbox, unticked')
    await p.getByRole('button', { name: 'Tick all', exact: true }).first().click()
    await p.locator('dialog[open] .form-foot button').click()
    await p.getByRole('button', { name: /^Finding where they are/ }).waitFor()
    await look('inbox, while it looks')
  },
  async ideas(p, look) {
    await p.getByRole('button', { name: 'Choose places' }).evaluate((e) => e.click())
    await p.locator('dialog[open] ul[aria-label^="Places for"] li').first().waitFor()
    await look('ideas')
    await p.getByRole('button', { name: 'Skip' }).click()
    await p.locator('dialog[open] ul[aria-label^="Places for"] li').first().waitFor()
    await look('ideas, the second')
    await p.getByRole('button', { name: 'Somewhere else' }).click()
    await look('ideas, somewhere else')
  },
  async plans(p, look) {
    await p.getByRole('region', { name: 'Your plans' }).waitFor()
    // The message about the connection lies over the list for a few seconds.
    await p.getByText('Connected to your sheet').waitFor({ state: 'hidden', timeout: 15000 })
    await look('plans', 'section[aria-label="Your plans"]')
  },
}
;(async () => {
  b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const jobs = []
  for (const part of process.argv[2] ? process.argv.slice(2) : Object.keys(parts)) for (const [w, h] of [[320, 568], [390, 844], [844, 390]]) for (const size of [100, 200]) for (const dark of [false, true]) jobs.push([part, w, h, size, dark])
  // Three pages at a time is what a small machine can draw.
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const [part, w, h, size, dark] = j, at = `${w} x ${h}, ${size}%${dark ? ', dark' : ''}`
      let p
      try {
        p = await open(w, h, size, dark)
        await parts[part](p, async (what, scope) => {
          await p.waitForTimeout(500)
          const file = `${OUT}letters2-${what.replace(/\W+/g, '-')}-${w}-${size}${dark ? '-d' : ''}`
          if (scope) await p.locator(scope).evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
          await p.screenshot({ path: file + '.png' })
          const { out, lost } = await p.evaluate(faults, scope)
          await p.evaluate(() => document.querySelectorAll('dialog[open] .sheet-words, dialog[open] .sheet-in').forEach((e) => (e.scrollTop = 1e6)))
          await p.screenshot({ path: file + '-end.png' })
          await p.evaluate(() => document.querySelectorAll('dialog[open] .sheet-words, dialog[open] .sheet-in').forEach((e) => (e.scrollTop = 0)))
          // Who it is about has to be there to the last word. An address may be shortened, and so may anything at the normal size, where a line is a line.
          if (size > 100 && w < 600 && part !== 'ideas') out.push(...lost)
          if (out.length) bad++
          console.log(out.length ? 'FAIL ' : '  ok ', `letters: ${what}, ${at}`, out.slice(0, 6).join('; '))
          if (process.env.LOST && lost.length) console.log('       shortened:', lost.join('; '))
        })
        if (p.errs.length) { bad++; console.log('FAIL ', `letters: ${part}, ${at}: no errors`, p.errs[0]) }
      } catch (e) { bad++; console.log('FAIL ', `letters: ${part}, ${at}: stopped`, String(e).replace(/\s+/g, ' ').slice(0, 260)) }
      await p?.context().close()
    }
  }))
  console.log(bad ? `${bad} FAILED` : 'all ok')
  await b.close()
  process.exit(bad ? 1 : 0)
})()
