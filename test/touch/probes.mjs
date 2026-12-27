/** Closer looks at single suspicions. node test/touch/probes.mjs [part of a name] */
import { ideas } from './screens.mjs'
import { chromium, fakeSheet, open, OUT, serve, values, wait } from './lib.mjs'
const server = await serve(), browser = await chromium.launch(), only = process.argv[2]
const c = (n) => values[0].indexOf(n), rows = values.slice(1)
const btn = (o, n) => o.page.getByRole('button', { name: n }).first()
const goTo = async (o, n) => { await o.tap(o.page.getByPlaceholder('Search any place')); await o.page.keyboard.insertText(String(n)); await wait(700); await o.page.keyboard.press('Enter'); await o.tap(o.page.locator('.sheet-body li button').first()); await wait(400) }
const box = (o) => o.page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(), s = d.querySelector(d.hasAttribute('data-tight') ? '.sheet-in' : '.sheet-words'), r = d.getBoundingClientRect(); return { sheet: `${Math.round(r.top)}-${Math.round(r.bottom)}`, slid: d.scrollTop, spare: d.scrollHeight - d.clientHeight, at: Math.round(s.scrollTop), max: s.scrollHeight - s.clientHeight, room: s.clientHeight, words: Math.round(d.querySelector('textarea')?.scrollTop ?? -1) } })
const kb = async (o, px) => { await o.page.evaluate((px) => { const v = visualViewport, H = innerHeight; Object.defineProperty(v, 'height', { configurable: true, get: () => H - px }); v.dispatchEvent(new Event('resize')) }, px); await wait(300) }
const long = rows.find((r) => String(r[1]).includes('Panjang') && r[c('visited')] !== true && r[c('lat')] !== '')[1]
const talk = rows.find((r) => r[c('notes')].length > 400 && r[c('visited')] !== true && r[c('lat')] !== '')[1]
const tests = {
  async 'textarea trap'(size) {
    const o = await open(browser, server.url, size); await goTo(o, talk); await o.tap('Edit or remove')
    const t = o.page.locator('dialog[open] textarea'); const s = await o.bring(t); const seen = [await box(o)]
    for (let i = 0; i < 8; i++) { const p = await o.spot(t); if (p.y < 80) break; await o.swipe(p.x, Math.min(p.y, size.h - 110), 0, -120); seen.push(await box(o)) }
    console.log(size.w, size.h, 'finger on Notes, up 120 each time:', seen.map((b) => `sheet ${b.at}/${b.max}, words ${b.words}`).join(' | ')); return o
  },
  async 'keyboard and long title'(size) {
    const o = await open(browser, server.url, size); await goTo(o, long); await o.tap('I’ve been')
    console.log(size.w, size.h, 'before the keyboard', JSON.stringify(await box(o)))
    const t = o.page.locator('dialog[open] textarea'); await o.tap(t); await kb(o, 336); const f = await o.spot(t)
    console.log('   with it (336 high)', JSON.stringify(await box(o)), `field ${Math.round(f.top)}-${Math.round(f.bottom)}, keyboard from ${size.h - 336}, over it: ${f.over || 'nothing'}`)
    await o.page.evaluate((y) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;inset:${y}px 0 0;background:#bbb;pointer-events:none;margin:0;border:0;width:100%;max-width:none;height:auto`; d.popover = 'manual'; d.textContent = 'KEYBOARD'; document.body.append(d); d.showPopover() }, size.h - 336)
    await o.page.screenshot({ path: `${OUT}/kb-long-${size.w}x${size.h}.png` }); return o
  },
  async 'sheet slides inside itself'(size) {
    const o = await open(browser, server.url, size); await o.tap(btn(o, 'Settings')); console.log(size.w, size.h, 'at rest', JSON.stringify(await box(o)))
    const who = await o.page.evaluate(() => { const d = document.querySelector('dialog[open]'), b = d.getBoundingClientRect().bottom; return [...d.querySelectorAll('*')].filter((e) => getComputedStyle(e).position === 'absolute' && e.getBoundingClientRect().bottom > b).map((e) => `${e.tagName} "${e.textContent}" ${getComputedStyle(e).position}, offsetParent ${e.offsetParent?.tagName}`) }); console.log('   sticking out of it:', who)
    const f = o.page.getByLabel('Google Maps key'); await o.tap(f); await kb(o, 336); console.log('   field tapped, keyboard up', JSON.stringify(await box(o)))
    // What VoiceOver or the browser's own "show me this" does to the hidden label.
    await o.page.evaluate(() => document.querySelector('dialog[open] label.sr-only').scrollIntoView()); await wait(200); const b = await box(o); console.log('   after the hidden label is asked into view', JSON.stringify(b))
    if (b.slid) { const [t] = b.sheet.split('-').map(Number); await o.swipe(12, t + 90, 0, 150); await o.swipe(12, t + 90, 0, 150); console.log('   two swipes down later', JSON.stringify(await box(o))); await o.page.screenshot({ path: `${OUT}/slid-${size.w}.png` }) }
    return o
  },
  async 'tiktok player'(size) {
    const o = await open(browser, server.url, size)
    for (const eats of [false, true]) {
      await o.ctx.route('https://www.tiktok.com/player/**', (r) => r.fulfill({ contentType: 'text/html', body: `<style>html,body{margin:0;height:100%;overflow:hidden;background:#123${eats ? ';touch-action:none' : ''}}</style>` }))
      const n = rows.find((r) => /tiktok/.test(r[c('source_link')]) && r[c('lat')] !== '' && r[c('visited')] !== true)[1]
      if (await btn(o, 'Back to the list').count()) { await o.tap('Back to the list'); await wait(300); await o.tap('Clear the search') }
      await goTo(o, n); await o.tap(btn(o, 'Play the TikTok')); await wait(500)
      const r = await o.page.locator('iframe').evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height } })
      const at = () => o.page.evaluate(() => [...document.querySelectorAll('.sheet-scroll')].pop().scrollTop); const a = await at(); await o.swipe(size.w / 2, Math.min(size.h - 30, r.t + 100), 0, -200); console.log(size.w, size.h, `player ${Math.round(r.w)}x${Math.round(r.h)}, margins ${Math.round(r.l)}; player takes touches: ${eats}; page moved ${a} > ${await at()}`)
    }
    return o
  },
  async 'discover sideways and links'(size) {
    const sheet = fakeSheet(); const o = await open(browser, server.url, { ...size, load: 'sheet', sheet }); await o.tap('Close'); await o.tap('Discover'); await wait(700)
    console.log(size.w, size.h, size.font, await o.page.evaluate(() => { const r = document.querySelector('.sheet-scroll'); return { wide: `${r.scrollWidth}/${r.clientWidth}`, who: [...r.querySelectorAll('.sheet-body *')].filter((e) => e.getBoundingClientRect().right > r.getBoundingClientRect().right + 1 && !e.closest('.no-bar.flex')).map((e) => `${e.tagName}.${String(e.className?.baseVal ?? e.className).slice(0, 40)} "${e.textContent.slice(0, 30)}" right ${Math.round(e.getBoundingClientRect().right)}`).slice(0, 5) } })); await o.page.screenshot({ path: `${OUT}/discover-${size.w}-${size.font}.png` }); return o
  },
}
tests['a message over the list'] = async (size) => {
  const o = await open(browser, server.url, { ...size, toast: true }); const r = await o.page.evaluate(() => { const b = document.querySelector('[aria-live=polite].fixed > div').getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height } })
  const at = () => o.page.evaluate(() => Math.round(document.querySelector('.sheet-scroll').scrollTop)); const a = await at(); await o.swipe(r.l + r.w / 2, r.t + r.h / 2, 0, -300); console.log(size.w, size.h, `message ${Math.round(r.w)}x${Math.round(r.h)} at ${Math.round(r.t)}; a swipe starting on it: ${a} > ${await at()}`); return o
}
tests['on its side'] = async (size) => {
  const o = await open(browser, server.url, size)
  console.log(size.w, size.h, 'the "Show where I am" button:', await o.page.evaluate(() => { const b = [...document.querySelectorAll('[aria-label="Show where I am"]')].find((x) => x.offsetWidth), r = b.getBoundingClientRect(); let free = 0, n = 0; for (let x = r.left + 2; x < r.right; x += 4) for (let y = r.top + 2; y < r.bottom; y += 4) { n++; if (b.contains(document.elementFromPoint(x, y))) free++ } return `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}, ${Math.round((free / n) * 100)}% of it can be touched` }))
  await o.tap('Discover'); await wait(600); const l = o.page.locator('.sheet-body a[href*="tiktok.com/search"]').last(); let s = await o.bring(l, 40); const at = () => o.page.evaluate(() => Math.round(document.querySelector('.sheet-scroll').scrollTop))
  for (const d of [-60, 60]) { s = await o.spot(l); const a = await at(); await o.swipe(s.x, s.y, 0, d, { end: false }); await wait(60); const m = await at(); await o.send('touchEnd'); await o.settle(); console.log(`   TikTok link at ${Math.round(s.y)} (${s.ok}), finger ${d}: ${a} > ${m} > ${await at()}`) }
  await o.page.screenshot({ path: `${OUT}/side-${size.w}.png` }); return o
}
tests['two taps on a row'] = async (size) => {
  const o = await open(browser, server.url, size); const row = o.page.locator('.sheet-body li button').first(); const s = await o.bring(row); await o.page.evaluate(() => (window.__clicks = [])); await o.doubleTapAt(s.x, s.y); await wait(800)
  console.log(size.w, size.h, `tapped twice at ${Math.round(s.x)},${Math.round(s.y)}; pressed`, JSON.stringify(await o.page.evaluate(() => window.__clicks)), 'now', await o.page.locator('article h2').count() ? 'a place' : 'the list')
  return o
}
tests['filter row'] = async (size) => {
  // With large text the last filter is off the edge, so the row has to slide.
  const o = await open(browser, server.url, size); await wait(300)
  const look = () => o.page.evaluate(() => { const r = document.querySelector('header [role=group]'), g = r.closest('.sheet-grip'), b = r.lastElementChild.getBoundingClientRect(); return { row: Math.round(r.scrollLeft), room: r.scrollWidth - r.clientWidth, header: g && Math.round(g.scrollLeft), last: `${Math.round(b.left)}-${Math.round(b.right)}`, y: b.top + b.height / 2 } })
  const a = await look(); await o.swipe(size.w - 60, a.y, -220, 3, { hold: 60 }); const b = await look(); await o.swipe(80, b.y, 220, 3, { hold: 60 }); const c2 = await look()
  console.log(size.w, size.h, size.font, 'iPhone rules', Boolean(process.env.GRIP), JSON.stringify([a, b, c2])); const p = () => o.page.evaluate(() => Math.round(document.querySelector('.sheet-scroll').scrollTop)); const q = await p(); await o.swipe(size.w / 2, c2.y, 0, -120, { hold: 60 }); console.log('   finger up from the row:', q, '>', await p()); return o
}
tests['two taps on Close'] = async (size) => {
  const o = await open(browser, server.url, size)
  for (const [n, b] of [['Settings', 'Settings'], ['Add', /^Add$/], ['Pick', /^Pick/]]) {
    await o.tap(btn(o, b)); await wait(400); const s = await o.spot(btn(o, /^Close$/)); await o.page.evaluate(() => (window.__clicks = [])); await o.doubleTapAt(s.x, s.y); await wait(900)
    const place = await o.page.locator('article h2').count() ? await o.page.locator('article h2').textContent() : ''
    console.log(size.w, size.h, `Close on ${n} at ${Math.round(s.x)},${Math.round(s.y)}: pressed`, JSON.stringify(await o.page.evaluate(() => window.__clicks)), place ? `opened ${place}` : 'nothing opened', '| sheets', await o.page.locator('dialog[open]').count())
    if (await o.page.locator('dialog[open]').count()) await o.tap('Close'); if (place) await o.tap('Back to the list'); await wait(400)
  }
  return o
}
tests['two taps in the run of places'] = async (size) => {
  const o = await open(browser, server.url, size); await ideas({ ...o, ideas: 'Food' })
  const n = () => o.page.evaluate(() => JSON.parse(localStorage.getItem('dekat.list')).queue.map((q) => `${q.ids?.[0]} ${JSON.stringify(q.patch).slice(0, 60)}`))
  for (const b of ['Anywhere', 'Skip']) { const at = () => o.page.locator('dialog[open] .tnum').first().textContent(); const s = await o.spot(o.page.locator('dialog[open]').getByRole('button', { name: b, exact: true })); const a = [await at(), (await n()).length]; await o.doubleTapAt(s.x, s.y); await wait(700); console.log(size.w, size.h, `two quick taps on ${b}: ${a[0]} > ${await at().catch(() => 'done')}, changes ${a[1]} > ${(await n()).length}`) }
  return o
}
tests['a finger on the words'] = async (size) => {
  const o = await open(browser, server.url, size); const at = () => o.page.evaluate(() => Math.round([...document.querySelectorAll('.sheet-scroll')].filter((e) => !e.inert).pop().scrollTop))
  await o.tap('Been'); await wait(500); let s = await o.bring(o.page.locator('.sheet-body section h2').first()); let a = await at(); await o.swipe(s.x, s.y, 0, -100, { hold: 60 }); console.log(size.w, size.h, size.font, `heading at ${Math.round(s.y)} (${s.ok}): ${a} > ${await at()}`)
  await o.tap('Nearby'); await goTo(o, talk); const p = o.page.locator('article p.whitespace-pre-wrap').first(); s = await o.bring(p); a = await at(); await o.swipe(s.x, Math.min(size.h - 60, Math.max(s.y, 220)), 0, -100, { hold: 60 }); console.log(`   notes at ${Math.round(s.y)} (${s.ok}): ${a} > ${await at()}`); return o
}
const S = (w, h, font) => ({ w, h, font, seed: { swiped: true, reach: 'any' } })
const runs = { 'a finger on the words': [S(667, 375), S(844, 390), S(390, 844, 150)], 'two taps in the run of places': [S(390, 844)], 'two taps on Close': [S(390, 844), S(320, 568), S(375, 667)], 'filter row': [S(390, 844, 150), S(320, 568, 125)], 'on its side': [S(844, 390), S(667, 375)], 'two taps on a row': [S(320, 568), S(375, 667), S(390, 844)], 'a message over the list': [S(390, 844), S(320, 568)], 'textarea trap': [S(375, 667), S(390, 844, 125)], 'keyboard and long title': [S(390, 844), S(390, 664), S(375, 667), S(320, 568)], 'sheet slides inside itself': [S(390, 844)], 'tiktok player': [S(390, 844), S(375, 667)], 'discover sideways and links': [S(390, 844, 150), S(390, 844, 125), S(320, 568)] }
for (const [n, go] of Object.entries(tests)) if (!only || n.includes(only)) { console.log('--', n); for (const s of runs[n]) { try { await (await go(s)).ctx.close() } catch (e) { console.log('broke', s.w, s.h, e.message.slice(0, 300)) } } }
await browser.close(); server.close()
