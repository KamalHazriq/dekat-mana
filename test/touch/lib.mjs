/**
 * A finger, for testing. Everything goes through Chrome's own touch input, so touch-action, pointer capture and
 * touch listeners all count. Nothing here sets scrollTop, uses the wheel or calls scrollIntoView.
 * Run with NODE_PATH=$(npm root -g) after `npm run build`.
 */
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadBridge } from '../fakeGoogle.ts'
import { values } from './makeList.mjs'
const { chromium, devices } = createRequire(import.meta.url)('playwright')

export const OUT = process.env.OUT ?? join(tmpdir(), 'dekat-touch')
mkdirSync(OUT, { recursive: true })
export const LIST = join(OUT, `list-${process.pid}.json`)
const base = JSON.parse(readFileSync(new URL('./list.json', import.meta.url), 'utf8'))
writeFileSync(LIST, JSON.stringify({ ...base, values }))
export const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' }
export async function serve() {
  const dist = fileURLToPath(new URL('../../dist', import.meta.url))
  const s = createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/^\/dekat-mana/, '')
    if (p === '/' || p === '') p = '/index.html'
    const f = join(dist, p)
    if (!existsSync(f)) return r.writeHead(404).end()
    r.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f))
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  return { url: `http://localhost:${s.address().port}/dekat-mana/`, close: () => s.close() }
}

/** A sheet with the made-up list, some names typed by hand, and a trending search that is on. */
export function fakeSheet({ typed = 40, trends = true } = {}) {
  const foodies = [['No', 'Name', 'Area', 'Food', 'Done', 'Link', 'Rating', 'Date'], ...Array.from({ length: typed }, (_, i) => [i + 1, i % 8 === 0 ? String(values[i + 1][1]) + ' kedai' : `Gerai Baharu Nombor ${i}`, 'Klang', 'Nasi', false, '', '', ''])]
  const claude = () => ({ code: 200, body: JSON.stringify({ stop_reason: 'end_turn', content: [
    { type: 'web_search_tool_result', tool_use_id: 'x', content: [{ type: 'web_search_result', url: 'https://guide.example/1', title: 'Guide 1' }] },
    { type: 'text', text: JSON.stringify({ places: Array.from({ length: 6 }, (_, i) => ({ name: `Tempat Viral ${i}`, area: 'Bangsar', city: 'Kuala Lumpur', what: 'Ramen', why: 'New this month.', get: 'Shio ramen', price: 'RM20', until: '', source: 'https://guide.example/1' })) }) }] }) })
  const b = loadBridge(values.map((r) => [...r]), { tabs: { Foodies: foodies }, claude, geo: { status: 'OK', results: [] } })
  if (trends) b.mine.set('CLAUDE_KEY', 'sk-ant-made-up')
  const url = 'https://script.google.com/macros/s/MADEUP/exec'
  const code = `dekat:${Buffer.from(JSON.stringify({ u: url, k: b.key })).toString('base64url')}`
  return { b, url, code }
}

export async function open(browser, url, { w = 390, h = 844, font = 100, load = 'file', geo = true, sw = 'block', sheet, standalone = false, toast = false, seed = {} } = {}) {
  const ctx = await browser.newContext({
    ...devices['iPhone 14'], defaultBrowserType: undefined, viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1, serviceWorkers: sw,
    ...(geo ? { geolocation: { latitude: 3.0733, longitude: 101.6067, accuracy: 20 }, permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] } : { permissions: ['clipboard-read', 'clipboard-write'] }),
  })
  // Nothing leaves this computer.
  await ctx.route((u) => u.hostname !== 'localhost' && u.protocol.startsWith('http'), (r) => {
    if (r.request().url().startsWith('https://script.google.com/') && sheet) {
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(sheet.b.raw(r.request().postData())) })
    }
    return r.abort()
  })
  await ctx.addInitScript(({ font, seed, standalone }) => {
    if (location.hostname !== 'localhost') return
    if (font !== 100) {
      const go = () => document.documentElement && (document.documentElement.style.fontSize = `${font}%`)
      go(); document.addEventListener('DOMContentLoaded', go)
    }
    if (standalone) Object.defineProperty(navigator, 'standalone', { value: true })
    for (const [k, v] of Object.entries(seed)) if (localStorage.getItem(`dekat.${k}`) === null) localStorage.setItem(`dekat.${k}`, JSON.stringify(v))
    window.__opened = []
    document.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (a) { e.preventDefault(); window.__opened.push(a.href) } })
    window.__clicks = []
    window.addEventListener('click', (e) => { const b = e.target.closest?.('button,a,label,input'); window.__clicks.push(b ? (b.getAttribute('aria-label') || b.textContent || b.tagName).trim().slice(0, 50) : e.target.tagName) })
  }, { font, seed, standalone })
  const page = await ctx.newPage()
  // The notch and the bar at the bottom of an iPhone, as on the Home Screen.
  if (process.env.NOTCH) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(`page: ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_FAILED|AJAXError|Failed to fetch/.test(m.text()) && errors.push(`console: ${m.text().slice(0, 200)}`))
  await page.goto(url + (load === 'sheet' ? `#connect=${sheet.code}` : ''))
  await page.locator('nav.tabs').waitFor()
  // GRIP=1 turns on the rules meant for iPhones only (.sheet-grip), read from the app's own stylesheet.
  if (process.env.GRIP) {
    const n = await page.evaluate(() => {
      const css = [...document.styleSheets].flatMap((x) => { try { return [...x.cssRules] } catch { return [] } })
      const dig = (rs) => rs.flatMap((r) => (r instanceof CSSSupportsRule && r.cssText.includes('sheet-grip') ? [...r.cssRules].map((q) => q.cssText) : r.cssRules ? dig([...r.cssRules]) : []))
      const got = dig(css); const e = document.createElement('style'); e.textContent = got.join('\n'); document.head.append(e); return got.length
    })
    if (!n) throw new Error('no iPhone-only rules found')
  }
  if (load === 'file') {
    await page.locator('input[aria-label="List file"]').first().setInputFiles(LIST)
    await page.getByText('200 places opened').waitFor()
    // The message lies over the list for four seconds. What it does to a finger is looked at in probes.mjs.
    if (!toast) await page.getByText('200 places opened').waitFor({ state: 'detached', timeout: 9000 })
  }
  const f = await finger(page)
  if (load === 'sheet' && !toast) await page.getByText('Connected to your sheet').waitFor({ state: 'detached', timeout: 9000 }).catch(() => {})
  await wait(500)
  return { ctx, page, f, errors, ...f }
}

export async function finger(page) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y, id: 1 }] })
  const tops = () => page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.scrollTop || e.scrollLeft).map((e) => `${e.scrollTop}:${e.scrollLeft}`).join())
  async function settle(max = 2500) {
    let old = await tops(), same = 0
    for (let t = 0; t < max && same < 3; t += 60) { await wait(60); const now = await tops(); same = now === old ? same + 1 : 0; old = now }
  }
  /** From (x, y), move by (dx, dy). `hold` rests before letting go, so nothing glides on. */
  async function swipe(x, y, dx, dy, { steps = 10, hold = 0, end = true } = {}) {
    await send('touchStart', x, y)
    for (let i = 1; i <= steps; i++) { await wait(16); await send('touchMove', x + (dx * i) / steps, y + (dy * i) / steps) }
    if (hold) { for (let t = 0; t < hold; t += 30) { await wait(30); await send('touchMove', x + dx, y + dy + (t % 60 ? 0.5 : 0)) } }
    if (end) { await send('touchEnd'); await settle() }
  }
  async function tapAt(x, y) { await send('touchStart', x, y); await wait(40); await send('touchEnd'); await wait(60) }
  async function doubleTapAt(x, y) { await send('touchStart', x, y); await wait(30); await send('touchEnd'); await wait(70); await send('touchStart', x, y); await wait(30); await send('touchEnd'); await wait(60) }
  /** Where the middle of it is, and whether a finger there would reach it. */
  const spot = (loc) => loc.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2, y = r.top + r.height / 2
    const hit = x > 0 && y > 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null
    const over = hit && hit !== el && !el.contains(hit) && !(hit.closest('label') && hit.closest('label').contains(el)) ? `${hit.tagName.toLowerCase()}.${String(hit.className?.baseVal ?? hit.className).slice(0, 60)}` : ''
    return { x, y, w: r.width, h: r.height, top: r.top, bottom: r.bottom, ok: Boolean(hit) && !over, over }
  })
  /** Swipes like a person until it can be touched. Says so when a finger cannot bring it into view. */
  async function bring(loc, tries = 14) {
    let s = await spot(loc)
    for (let i = 0; i < tries && !s.ok; i++) {
      const box = await page.evaluate(() => {
        const ds = [...document.querySelectorAll('dialog[open]')]
        const root = ds.length ? ds[ds.length - 1].querySelector(ds[ds.length - 1].hasAttribute('data-tight') ? '.sheet-in' : '.sheet-words') : [...document.querySelectorAll('.sheet-scroll')].filter((e) => !e.inert).pop()
        const r = root.getBoundingClientRect(), gap = root.querySelector('.sheet-body')?.getBoundingClientRect().top ?? 0
        return { x: r.left + 8, top: Math.max(r.top, gap), bottom: Math.min(r.bottom, innerHeight), }
      })
      const room = box.bottom - box.top
      const up = s.y > (box.top + box.bottom) / 2
      const from = up ? box.bottom - Math.min(20, room * 0.2) : box.top + Math.min(20, room * 0.2)
      const far = Math.min(Math.abs(s.y - (box.top + box.bottom) / 2), up ? from - 30 : innerH() - from - 10)
      await swipe(box.x + 20, from, 0, up ? -far : far, { hold: 90 })
      const now = await spot(loc)
      if (Math.abs(now.y - s.y) < 1) { s = now; break }
      s = now
    }
    return s
  }
  const innerH = () => page.viewportSize().height
  async function tap(loc, what = '') {
    loc = typeof loc === 'string' ? page.getByRole('button', { name: loc, exact: loc === 'Close' }).first() : loc
    await loc.waitFor({ state: 'attached', timeout: 4000 })
    const s = await bring(loc)
    if (!s.ok) throw new Error(`a finger cannot reach ${what || loc}: at ${Math.round(s.x)},${Math.round(s.y)} covered by "${s.over}"`)
    await tapAt(s.x, s.y); await wait(300); await settle(1200)
    return s
  }
  return { cdp, send, swipe, tapAt, doubleTapAt, tap, bring, spot, settle }
}

/** Checks everything about scrolling on the screen that is showing. */
export async function audit(o, name) {
  const { page, swipe } = o
  const { width: W, height: H } = page.viewportSize()
  const out = { name, size: `${W}x${H}`, dead: [], notes: [], small: [], covered: [], cut: [], starts: {} }
  // Marks the box that ought to scroll: the top dialog's, or the panel's.
  const look = () => page.evaluate(() => {
    const ds = [...document.querySelectorAll('dialog[open]')]
    const root = ds.length ? ds[ds.length - 1].querySelector(ds[ds.length - 1].hasAttribute('data-tight') ? '.sheet-in' : '.sheet-words') : [...document.querySelectorAll('.sheet-scroll')].filter((e) => !e.inert).pop()
    window.__root = root; window.__top = ds.length ? ds[ds.length - 1] : root
    const r = root.getBoundingClientRect(), b = root.querySelector('.sheet-body')?.getBoundingClientRect()
    return { at: root.scrollTop, max: root.scrollHeight - root.clientHeight, view: root.clientHeight, left: r.left, right: r.right, top: Math.max(r.top, b?.top ?? 0), bottom: Math.min(r.bottom, innerHeight), dialog: ds.length > 0 }
  })
  const at = () => page.evaluate(() => window.__root.scrollTop)
  let s = await look()
  out.scrolls = s.max > 1; out.max = Math.round(s.max)
  const fail = (t) => out.dead.push(t)
  // One of each kind of thing in view, as places to put the finger down.
  const kinds = () => page.evaluate(() => {
    const top = window.__top, root = window.__root, got = {}
    const add = (k, x, y, what) => { if (x > 2 && y > 2 && x < innerWidth - 2 && y < innerHeight - 2) (got[k] ??= []).length < 2 && got[k].push({ x, y, what }) }
    const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 40)
    const all = [...top.querySelectorAll('h1,h2,h3,p,button,a,img,input,textarea,select,label,header,li,.deck-card,.sheet-gap')]
    for (const e of all) {
      const r = e.getBoundingClientRect()
      if (r.width < 3 || r.height < 3) continue
      const x = r.left + r.width / 2, y = r.top + r.height / 2
      const hit = document.elementFromPoint(x, y)
      if (!hit || !(hit === e || e.contains(hit))) continue
      const t = e.tagName.toLowerCase()
      const inBox = root.contains(e)
      const k = e.matches('.deck-card') ? 'card' : t === 'input' ? `input-${e.type}` : e.getAttribute('role') === 'radio' ? 'star' : e.closest('[role=group]') && t === 'button' && e.closest('header') ? 'filter' : e.getAttribute('aria-label')?.startsWith('Show more or less') ? 'grab-handle' : t === 'button' && e.closest('li') ? 'row' : /^h[123]$/.test(t) ? 'heading' : t
      add((inBox ? '' : 'OUTSIDE ') + k, x, y, name(e))
    }
    const r = root.getBoundingClientRect(), b = root.querySelector('.sheet-body')?.getBoundingClientRect()
    const mid = (Math.max(r.top, b?.top ?? 0) + Math.min(r.bottom, innerHeight)) / 2
    add('left-margin', r.left + 5, mid, 'margin'); add('right-margin', r.right - 5, mid, 'margin')
    return got
  })
  const tried = {}
  async function tryFrom(k, p) {
    s = await look()
    // Whichever way there is room, a little first and then back.
    const up = s.max - s.at > s.at
    const far = up ? Math.min(140, p.y - 6) : Math.min(140, H - 6 - p.y)
    if (far < 25) return
    const before = s.at
    // Read while the finger is still down: where it settles afterwards is another matter (see trace.mjs).
    const inner = () => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('textarea')?.scrollTop ?? 0, [p.x, p.y])
    const own = await inner()
    await swipe(p.x, p.y, 0, up ? -far : far, { end: false }); await wait(50)
    const moved = Math.abs((await at()) - before)
    const inside = k === 'textarea' && (await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('textarea')].map((t) => t.scrollTop)))) !== own
    await o.send('touchEnd'); await o.settle()
    if (moved < 1 && inside) out.notes.push('a swipe on the textarea moves its own words first')
    tried[k] = Math.max(tried[k] ?? 0, moved)
    const stillThere = await page.evaluate(() => window.__root.isConnected && (window.__top.tagName !== 'DIALOG' || window.__top.open))
    if (!stillThere) { out.notes.push(`a swipe from ${k} "${p.what}" closed or changed the screen`); return 'gone' }
  }
  async function starts() {
    for (const [k, ps] of Object.entries(await kinds())) for (const p of ps) {
      if (tried[k] > 1) continue
      // The page may have moved since, so the finger looks again.
      const now = (await kinds())[k]?.[ps.indexOf(p)]
      if (now && (await tryFrom(k, now)) === 'gone') return false
    }
    return true
  }
  // Reads what can be pressed as it goes by.
  const seen = new Set()
  const press = async () => {
    for (const c of await page.evaluate(() => {
      const root = window.__root, r = root.getBoundingClientRect(), out = []
      for (const e of window.__top.querySelectorAll('button,a[href],input:not([type=file]),textarea,select')) {
        const b = DOMRect.fromRect(e.getBoundingClientRect())
        if (e.disabled || b.width < 1 || e.closest('[inert]') || getComputedStyle(e).visibility === 'hidden') continue
        const inside = root.contains(e), x = b.left + b.width / 2, y = b.top + b.height / 2
        if (inside && (b.top < Math.max(0, r.top) || b.bottom > Math.min(innerHeight, r.bottom))) continue
        const hit = document.elementFromPoint(x, y)
        const mine = (q) => q && (q === e || e.contains(q) || q.closest('label')?.contains(e))
        const ok = mine(hit)
        // Slides under the red header on its way out: not a fault.
        if (!ok && hit?.closest('.board-head') && !e.closest('.board-head')) continue
        // What a finger can really hit, which may be more than the box, or less.
        const reach = (dx, dy) => { let n = 0; while (n < 60 && mine(document.elementFromPoint(x + dx * (n + 1), y + dy * (n + 1)))) n++; return n }
        if (ok && b.height < 44) b.height = Math.max(b.height, reach(0, 1) + reach(0, -1) + 1)
        if (ok && b.width < 44) b.width = Math.max(b.width, reach(1, 0) + reach(-1, 0) + 1)
        out.push({ n: (e.getAttribute('aria-label') || e.textContent || e.placeholder || e.tagName).trim().slice(0, 40), w: Math.round(b.width), h: Math.round(b.height), ok: Boolean(ok), x, y, over: ok ? '' : hit ? `${hit.tagName}.${String(hit.className?.baseVal ?? hit.className).slice(0, 50)} "${hit.textContent.slice(0, 20)}"` : 'off screen', lab: Boolean(e.closest('label')) })
      }
      return out
    })) {
      if ((c.h < 43.5 || c.w < 43.5) && !c.lab && !seen.has(`s${c.n}`)) { seen.add(`s${c.n}`); out.small.push(`${c.n} ${c.w}x${c.h}`) }
      const k = `c${c.n}`
      if (!c.ok) (out.maybe ??= {})[k] = c; else { seen.add(k); }
    }
  }
  await press()
  if (out.scrolls) {
    if (!(await starts())) { out.starts = tried; return out }
    // To the very end, with flicks, then all the way back.
    const go = async (dir) => {
      let last = -1
      for (let i = 0; i < 40; i++) {
        s = await look()
        if (dir > 0 ? s.at >= s.max - 1.5 : s.at <= 1.5) return true
        if (Math.abs(s.at - last) < 1) return false
        last = s.at
        const room = s.bottom - s.top, x = s.left + 8 // the margin: a box of long words in the middle keeps the finger to itself
        const y = dir > 0 ? s.bottom - Math.min(24, room * 0.25) : s.top + Math.min(24, room * 0.25)
        const far = dir > 0 ? Math.min(y - 8, Math.max(120, room * 0.7)) : Math.min(H - 8 - y, Math.max(120, room * 0.7))
        await swipe(x, y, 0, -dir * far, room > 500 ? {} : { hold: 0 })
        await press()
      }
      return 'long'
    }
    const end = await go(1)
    if (end === false) fail(`stuck at ${Math.round(s.at)} of ${Math.round(s.max)} going down`)
    if (end === 'long') out.notes.push(`40 flicks reached ${Math.round(s.at)} of ${Math.round(s.max)}`)
    if (end === true) {
      const lastOne = await page.evaluate(() => {
        const root = window.__root, r = root.getBoundingClientRect()
        const leaves = [...root.querySelectorAll('*')].filter((e) => !e.children.length && e.textContent.trim() && e.getBoundingClientRect().height > 1 && !e.closest('.sr-only,select,[inert]')).map((e) => ({ e, b: e.getBoundingClientRect() }))
        const m = leaves.sort((a, b) => b.b.bottom - a.b.bottom)[0]
        const hit = document.elementFromPoint(m.b.left + m.b.width / 2, m.b.bottom - 3)
        return { t: m.e.textContent.trim().slice(0, 40), bottom: m.b.bottom, box: Math.min(r.bottom, innerHeight), ok: Boolean(hit) && (hit === m.e || hit.contains(m.e) || m.e.contains(hit)) , over: hit && `${hit.tagName} "${hit.textContent.slice(0, 30)}"` }
      })
      if (lastOne.bottom > lastOne.box + 1 || !lastOne.ok) fail(`last thing "${lastOne.t}" ends at ${Math.round(lastOne.bottom)}, box ends at ${Math.round(lastOne.box)}, over it: ${lastOne.over}`)
      out.last = lastOne.t
      await starts()
    }
    if (end !== 'long') { if ((await go(-1)) === false) fail(`stuck at ${Math.round(s.at)} going back up`) }
  } else {
    // Nothing to scroll: then nothing may be cut off either.
    const low = await page.evaluate(() => { const r = window.__top.getBoundingClientRect(); return { bottom: r.bottom, top: r.top } })
    if (s.dialog && (low.bottom > H + 1 || low.top < -1)) fail(`sheet runs off the screen: ${Math.round(low.top)} to ${Math.round(low.bottom)} of ${H}`)
  }
  for (const [k, v] of Object.entries(tried)) out.starts[k] = Math.round(v)
  for (const [k, v] of Object.entries(tried)) if (v < 1 && !k.startsWith('OUTSIDE') && !(k === 'textarea' && out.notes.some((n) => n.includes('textarea')))) fail(`a swipe that starts on ${k} does nothing`)
  for (const [k, c] of Object.entries(out.maybe ?? {})) if (!seen.has(k)) out.covered.push(`${c.n} at ${Math.round(c.x)},${Math.round(c.y)}: ${c.over}`)
  delete out.maybe
  // Cut off by overflow: hidden, other than words that are shortened on purpose.
  out.cut = await page.evaluate(() => [...window.__top.querySelectorAll('*'), window.__top].filter((e) => {
    const c = getComputedStyle(e)
    return /hidden|clip/.test(c.overflowY) && c.webkitLineClamp === 'none' && c.textOverflow !== 'ellipsis' && !e.closest('.sr-only,[inert],.waiting,svg') && e.scrollHeight > e.clientHeight + 2 && e.clientHeight > 2
  }).map((e) => `${e.tagName}.${String(e.className).slice(0, 50)} ${e.scrollHeight}>${e.clientHeight}`))
  const side = await page.evaluate(() => [document.scrollingElement.scrollWidth, innerWidth, scrollX, scrollY, ...[window.__root.scrollWidth, window.__root.clientWidth, window.__root.scrollLeft]])
  if (side[0] > side[1] + 1 || side[2] || side[3]) out.notes.push(`page itself is wider or moved: ${side}`)
  if (side[4] > side[5] + 1) {
    s = await look()
    await swipe((s.left + s.right) / 2 + 60, (s.top + s.bottom) / 2, -150, 0, { hold: 60 })
    const l = await page.evaluate(() => window.__root.scrollLeft)
    out.notes.push(`content ${side[4]} wider than ${side[5]}, a sideways swipe moves it ${l}`)
  }
  return out
}
export { chromium, values }
