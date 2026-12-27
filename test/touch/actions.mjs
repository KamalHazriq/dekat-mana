/** Scrolling after other things have happened. node test/touch/actions.mjs [w x h] */
import { audit, chromium, open, serve, values, wait } from './lib.mjs'
const [w, h] = (process.argv[2] ?? '390x844').split('x').map(Number)
const only = process.argv[3]
const server = await serve(), browser = await chromium.launch()
const c = (n) => values[0].indexOf(n), rows = values.slice(1)
const plain = String(rows.find((r, i) => i % 3 === 1 && r[c('lat')] !== '' && r[c('visited')] !== true)[1])
const say = (n, ok, more = '') => console.log(`${w}x${h} ${ok ? 'ok  ' : 'FAIL'} ${n}${more ? ` (${more})` : ''}`)
const pos = (p) => p.evaluate(() => { const r = [...document.querySelectorAll('.sheet-scroll')].filter((e) => !e.inert).pop(); return Math.round(r.scrollTop) })
const dpos = (p) => p.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const s = d?.querySelector(d.hasAttribute('data-tight') ? '.sheet-in' : '.sheet-words'); return d ? { at: Math.round(s.scrollTop), max: s.scrollHeight - s.clientHeight, dialog: d.scrollTop, top: Math.round(d.getBoundingClientRect().top), bottom: Math.round(d.getBoundingClientRect().bottom) } : null })
const moves = async (o) => { const a = await pos(o.page); await o.swipe(w * 0.3, h - 110, 0, -Math.min(260, h - 200)); const b = await pos(o.page); await o.swipe(w * 0.3, h - 200 > 150 ? 330 : 200, 0, 150); return [b - a > 20, `${a}>${b}>${await pos(o.page)}`] }
const btn = (o, n) => o.page.getByRole('button', { name: n }).first()
const tests = {
  async 'list still scrolls after each sheet is opened and closed'(o) {
    await o.swipe(w * 0.3, h - 110, 0, -Math.min(400, h - 180))
    const deep = await pos(o.page)
    for (const [n, b] of [['Settings', 'Settings'], ['Add', /^Add$/], ['Pick', /^Pick/]]) {
      const l = btn(o, b); if (!(await o.spot(l)).ok) { say(`  ${n}`, true, 'button not in view when scrolled'); continue }
      await o.tap(l); await wait(300)
      const before = await pos(o.page)
      const box = await dpos(o.page)
      // A finger on the dark part above the sheet, then on its title: the list behind must not move.
      if (box.top > 40) await o.swipe(w / 2, box.top - 15, 0, -Math.min(box.top - 20, 100), { hold: 60 })
      await o.swipe(60, box.top + 35, 0, 120, { hold: 60 })
      say(`  list behind ${n} stays put`, before === (await pos(o.page)), `${before}>${await pos(o.page)}`)
      if (await o.page.locator('dialog[open]').count()) await o.tap('Close')
      const [ok, how] = await moves(o); say(`  list scrolls after ${n}`, ok, how)
    }
    say('  kept its place', deep > 100, String(deep))
  },
  async 'place page and Back'(o) {
    await o.swipe(w * 0.3, h - 110, 0, -Math.min(400, h - 180)); await o.swipe(w * 0.3, h - 110, 0, -Math.min(400, h - 180))
    const was = await pos(o.page)
    const row = o.page.locator('.sheet-body li button')
    const n = await row.evaluateAll((es) => es.findIndex((e) => { const r = e.getBoundingClientRect(); const x = r.left + 60, y = r.top + r.height / 2; return y > innerHeight * 0.5 && y < innerHeight - 90 && e.contains(document.elementFromPoint(x, y)) }))
    await o.tap(row.nth(n)); await wait(500)
    say('  place opened', await o.page.locator('article h2').count() > 0)
    let [ok, how] = await moves(o); say('  place page scrolls', ok || (await o.page.evaluate(() => { const r = [...document.querySelectorAll('.sheet-scroll')].pop(); return r.scrollHeight - r.clientHeight < 2 })), how)
    await o.page.goBack(); await wait(500)
    say('  Back returns to the same spot', Math.abs((await pos(o.page)) - was) < 2, `${was}>${await pos(o.page)}`)
    ;[ok, how] = await moves(o); say('  list scrolls after Back', ok, how)
  },
  async 'Back with a sheet open'(o) {
    await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText(plain); await wait(600); await o.page.keyboard.press('Enter')
    await o.tap(o.page.locator('.sheet-body li button').first()); await wait(400)
    await o.tap('Edit or remove'); await wait(300)
    const step = async (n) => { await o.page.goBack(); await wait(500); return `${n}: ${await o.page.locator('dialog[open]').count()} forms, ${await o.page.locator('article h2').count()} places` }
    const one = await step('Back once'); say('  Back closes Edit and keeps the place', /0 forms, 1 places/.test(one), one)
    const two = await step('Back twice'); say('  Back again closes the place', /0 forms, 0 places/.test(two), two)
    await o.tap('Clear the search'); let [ok, how] = await moves(o); say('  list scrolls', ok, how)
    await o.tap(btn(o, 'Settings')); await wait(300); await o.tap('Connect my Google Sheet'); await wait(300)
    const three = await step('Back in the connect form'); say('  Back closes the form and stays in the app', o.page.url().includes('dekat') && /0 forms/.test(three), three)
    ;[ok, how] = await moves(o); say('  list scrolls after that', ok, how)
    // Closing by hand must leave nothing behind for Back to use up.
    const before = await o.page.evaluate(() => history.state?.dekat ?? 0); await o.tap(btn(o, 'Settings')).catch(() => o.tap(btn(o, /^Add$/))); await o.tap('Close'); await wait(300); say('  closed by hand, history is level', (await o.page.evaluate(() => history.state?.dekat ?? 0)) === before)
  },
  async 'keyboard up and down in every form'(o) {
    const kb = async (on) => { await o.page.evaluate((on) => {
      const v = window.visualViewport, H = innerHeight
      Object.defineProperty(v, 'height', { configurable: true, get: () => (on ? H - Math.min(336, H * 0.55) : H) })
      v.dispatchEvent(new Event('resize'))
    }, on); await wait(350) }
    for (const [n, go, last] of [
      ['Add', async () => { await o.tap(btn(o, /^Add$/)); await o.tap(o.page.getByLabel('Or type its name')); await o.page.keyboard.insertText('Kedai Baru Sekali'); await wait(700) }, 'Notes'],
      ['Settings', async () => { await o.tap(btn(o, 'Settings')) }, 'Google Maps key'],
      ['Connect', async () => { await o.tap(btn(o, 'Settings')); await o.tap('Connect my Google Sheet') }, 'Connect code'],
      ['Area', async () => { await o.tap(o.page.locator('h1 button')) }, 'Find an area'],
      ['Send places', async () => { await o.tap('Plan and share'); await o.tap(btn(o, /Send places/)) }, 'Your name'],
    ]) {
      await go()
      if (n === 'Add') await kb(true)
      const f = o.page.getByLabel(last, { exact: true })
      await o.tap(f, last); await kb(true)
      const top = h - Math.min(336, h * 0.55)
      let s = await o.spot(f)
      say(`  ${n}: "${last}" is above the keyboard`, s.bottom <= top + 1 && s.top >= 0, `${Math.round(s.top)}-${Math.round(s.bottom)} of ${Math.round(top)}`)
      const d1 = await dpos(o.page)
      // Drag inside the sheet with the keyboard up, near its left edge.
      const y = await o.page.evaluate(() => ((d) => d.querySelector(d.hasAttribute('data-tight') ? '.sheet-in' : '.sheet-words').getBoundingClientRect())([...document.querySelectorAll('dialog[open]')].pop()).bottom - 6)
      await o.swipe(12, d1.top + 80, 0, Math.min(100, y - d1.top - 80), { hold: 60 }); const d2 = await dpos(o.page)
      await o.swipe(12, y, 0, -Math.min(120, y - d1.top - 70), { hold: 60 }); const d3 = await dpos(o.page)
      say(`  ${n}: scrolls with the keyboard up`, d1.max < 2 || d2.at !== d1.at || d3.at !== d2.at, `${d1.at}>${d2.at}>${d3.at} of ${d1.max}; room ${Math.round(top - d1.top)}`)
      // The end can be reached with the keyboard up.
      for (let i = 0; i < 12; i++) await o.swipe(12, y, 0, -Math.min(140, y - d1.top - 60))
      const e = await dpos(o.page); say(`  ${n}: end reached with the keyboard up`, e.at >= e.max - 2, `${e.at} of ${e.max}`)
      // iOS nudges the view while a finger drags: the field must not be pulled back then.
      await o.page.evaluate(() => window.visualViewport.dispatchEvent(new Event('scroll'))); await wait(100)
      const g = await dpos(o.page); say(`  ${n}: stays where the finger left it when the view nudges`, Math.abs(g.at - e.at) < 2, `${e.at}>${g.at}`)
      say(`  ${n}: the sheet itself has not slid under its own edge`, g.dialog === 0, `dialog.scrollTop ${g.dialog}`)
      await kb(false)
      const z = await dpos(o.page); say(`  ${n}: back at the bottom after the keyboard`, Math.abs(z.bottom - h) < 2 || w >= 640, JSON.stringify(z))
      for (let i = 0; i < 8; i++) await o.swipe(12, z.top + 90, 0, Math.min(200, h - z.top - 110))
      say(`  ${n}: back to the top`, (await dpos(o.page)).at === 0)
      await o.tap('Close'); await wait(200)
      const [ok, how] = await moves(o); say(`  ${n}: list scrolls afterwards`, ok, how)
    }
  },
  async 'turning the phone with a sheet open'(o) {
    await o.tap(btn(o, 'Settings'))
    await o.page.setViewportSize({ width: h, height: w }); await wait(700)
    let r = await audit(o, 'settings turned'); say('  Settings, on its side', !r.dead.length, r.dead.join('; ') || `scrolls ${r.max}`)
    await o.page.setViewportSize({ width: w, height: h }); await wait(700)
    r = await audit(o, 'settings back'); say('  Settings, upright again', !r.dead.length, r.dead.join('; ') || `scrolls ${r.max}`)
    await o.tap('Close')
    r = await audit(o, 'list after turning'); say('  the list, after turning', !r.dead.filter((d) => !/40 flicks/.test(d)).length, r.dead.join('; ') || `scrolls ${r.max}`)
    await o.page.setViewportSize({ width: h, height: w }); await wait(700)
    r = await audit(o, 'list on its side'); say('  the list, on its side', !r.dead.length, r.dead.join('; ') || `scrolls ${r.max}`)
  },
}
const jobs = Object.entries(tests).filter(([n]) => !only || n.includes(only))
for (const [n, go] of jobs) {
  const o = await open(browser, server.url, { w, h, seed: { swiped: true, reach: 'any' } })
  console.log(`${w}x${h} -- ${n}`)
  try { await go(o) } catch (e) { say(n, false, `broke: ${e.message.slice(0, 300)}`) }
  if (o.errors.length) console.log('   errors', o.errors)
  await o.ctx.close()
}
await browser.close(); server.close()
