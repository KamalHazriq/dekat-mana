/**
 * Drags a finger over every screen in Safari on an iPhone simulator and checks
 * that what is under it moves. Browsers on other systems scroll things an
 * iPhone does not, so this cannot be checked anywhere else.
 *
 *   UDID=<simulator> node test/iphone/scroll.mjs <folder with a build> [another build]
 *
 * Needs Appium with its xcuitest driver on port 4723, for the finger. The pages are
 * served from here with a small script added, which answers questions about where
 * things are: Safari's own debugger crashes on a machine with no graphics card. The
 * map is held back for the same reason. It opens a list somebody sent, and keeps it.
 */
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { extname, join } from 'node:path'

const { UDID, SHOTS = 'iphone-shots', WDA } = process.env
const builds = process.argv.slice(2)
/** Sixteen made-up places around Bandar Sunway, the way one person sends them to another. */
const SENT = '#list=zlZNNa4NAEIb_iux5C7Nr9iu32t7SlhIDPYiHKZFkSdUSlRJ_fYlummyVwMIed57h_ZiMUfJoKyQ0Ix947Kpd9FRXbb0nFGgMQgqgDJjQEoCSBKstHqO0q37wRHKakVWxRRutsSwqb1ByPQxKDmIySMnfY7AEeOB8CTDw3rCx0Wr87fEMG3mMxSG8d9v36JGUWIwk4GxWUtIdd4W_XTM12mC4CdmetgWWnzW2Pk2D80Ytgmhds7d-PFo6VzSf1fJsyyjtSt_KhXEGmGmmd9a_4KH5ZyXjzhajg4RgiyefpFzPDMj5ntXfV-nsbGJ8KZiYxnhn97pufZCBS7NEULYbLPHaeX42FpQzVqpZEa9db2_CGGYUOOEq6E422NiDR1Jx7E5VB11IUn_Zm6sfUMbVivNprnn-Cw'
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---------------------------------------------------------------- the page, and a way to ask it things

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
// It listens for touches from the start: an iPhone only passes them to a page that was already listening when it was last drawn.
const PROBE = `<script>addEventListener('touchstart',(e)=>{const t=e.touches[0];window.__felt={x:Math.round(t.clientX),y:Math.round(t.clientY),on:e.target.tagName+'.'+String(e.target.className?.baseVal??e.target.className).slice(0,40)}},{capture:true,passive:true});(async()=>{delete Navigator.prototype.serviceWorker;while(!window.__stop){try{const r=await fetch('/ask',{cache:'no-store'});const q=await r.json();if(!q.id)continue;let a;try{a={v:await (0,eval)(q.js)}}catch(e){a={e:String(e)}}await fetch('/told?'+q.id,{method:'POST',body:JSON.stringify(a)})}catch{await new Promise(k=>setTimeout(k,300))}}})()</script>`
let root = ''
/** Style sheets that were asked for and not answered. */
let held = []
let mode = 'held'
/** A browser opens six connections to one address and no more, so none may be left hanging when a page is done with. */
const letGo = () => { for (const h of held) h.res.destroy(); held = [] }
let listening = null
let question = null
let n = 0
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  if (path === '/ask') {
    listening?.end('{}')
    listening = res
    res.setHeader('content-type', 'application/json')
    setTimeout(() => listening === res && ((listening = null), res.end('{}')), 20_000)
    return deliver()
  }
  if (path === '/told') {
    let text = ''
    req.on('data', (d) => (text += d)).on('end', () => {
      res.end('ok')
      if (question?.id === Number(req.url.split('?')[1])) question.heard(JSON.parse(text))
    })
    return
  }
  if (path === '/warm') {
    res.setHeader('content-type', 'text/html')
    return res.end(`<!doctype html><meta name="viewport" content="width=device-width">${PROBE}<body style="margin:0;height:300vh;background:#cde;font:20px sans-serif;-webkit-user-select:none">Getting ready`)
  }
  // Never answered, so the page stays as it is while a map loads.
  if (/MapView|maplibre/i.test(path) && !(mode === 'given' && path.endsWith('.css'))) return void held.push({ res, css: path.endsWith('.css') })
  const file = join(root, path.endsWith('/') ? `${path}index.html` : path)
  if (!existsSync(file)) return res.writeHead(404).end()
  res.setHeader('content-type', TYPES[extname(file)] ?? 'text/plain')
  res.setHeader('cache-control', 'no-store')
  const body = readFileSync(file)
  res.end(file.endsWith('index.html') ? body.toString().replace(/<meta[^>]*content-security-policy[^>]*>/i, '').replace('<head>', `<head>${PROBE}`) : body)
}).listen(4180, '127.0.0.1')

function deliver() {
  if (!question || question.sent || !listening) return
  question.sent = true
  listening.end(JSON.stringify({ id: question.id, js: question.js }))
  listening = null
}
const js = (fn, ...args) => new Promise((ok, no) => {
  const late = setTimeout(() => ((question = null), no(new Error('the page did not answer'))), 45_000)
  question = { id: ++n, js: `(${fn}).apply(null,${JSON.stringify(args)})`, sent: false, heard: (a) => { clearTimeout(late); question = null; if (a.e) no(new Error(a.e)); else ok(a.v) } }
  deliver()
})

// ---------------------------------------------------------------- the finger

/** One call to Appium. The first one can take minutes, longer than fetch is ready to wait. */
const send = (method, path, body) => new Promise((ok, no) => {
  const text = body && JSON.stringify(body)
  const call = request({ host: '127.0.0.1', port: 4723, path, method, headers: text ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(text) } : {} }, (res) => {
    const parts = []
    res.on('data', (d) => parts.push(d)).on('end', () => {
      const { value } = JSON.parse(Buffer.concat(parts).toString() || '{}')
      if (res.statusCode < 300) ok(value)
      else no(new Error(`${path}: ${value?.message ?? res.statusCode}`.slice(0, 600)))
    })
  })
  call.on('error', no).end(text)
})
const { sessionId, capabilities } = await send('POST', '/session', {
  capabilities: {
    alwaysMatch: {
      platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': UDID, 'appium:noReset': true,
      'appium:autoAcceptAlerts': true, 'appium:newCommandTimeout': 600, 'appium:wdaLaunchTimeout': 420000, 'appium:wdaConnectionTimeout': 420000,
      // A page that is always moving a little never counts as idle.
      'appium:waitForIdleTimeout': 0, 'appium:skipLogCapture': true,
      ...(WDA ? { 'appium:usePreinstalledWDA': true, 'appium:prebuiltWDAPath': WDA } : {}),
    },
  },
})
const at = `/session/${sessionId}`
console.log(`iPhone: ${capabilities.deviceName ?? ''} iOS ${capabilities.platformVersion ?? ''}`)

let folder = SHOTS
const shot = (name) => { try { execFileSync('xcrun', ['simctl', 'io', UDID, 'screenshot', `${folder}/${name}.png`], { stdio: 'ignore' }) } catch { /* a picture is only for looking at */ } }

/** The box that ought to move, and where a finger can land on it. */
const look = () => js(function () {
  const open = [...document.querySelectorAll('dialog[open]')].at(-1)
  const box = open ? [...open.querySelectorAll('*')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.tagName !== 'TEXTAREA') : [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert)
  const r = box.getBoundingClientRect()
  return { top: box.scrollTop, room: box.scrollHeight - box.clientHeight, box: [r.left, r.top, r.width, r.height].map(Math.round), high: innerHeight }
})
const place = (find, up) => js(function (find, up) {
  for (const e of document.querySelectorAll(find)) {
    const r = e.getBoundingClientRect()
    if (e.closest('[inert]') || !r.height) continue
    const x = Math.round(r.left + Math.min(r.width / 2, 150))
    // Low enough to have room to drag up, and not under the tabs or anything else that lies on top.
    for (const y of [r.top + r.height / 2, r.bottom - 8, r.top + 8].map(Math.round)) {
      if (y < (up ? 230 : 90) || y > innerHeight - 40 || !e.contains(document.elementFromPoint(x, y))) continue
      return { x, y, what: (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 34) }
    }
  }
  return null
}, find, up)

// Where the page starts on the glass: press somewhere harmless and ask the page where that was.
let shift = 0
async function finger(x1, y1, x2, y2) {
  await js(function () { window.__felt = null; return true })
  await send('POST', `${at}/actions`, {
    actions: [{
      type: 'pointer', id: 'finger', parameters: { pointerType: 'touch' }, actions: [
        { type: 'pointerMove', duration: 0, x: x1, y: y1 + shift }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 },
        { type: 'pointerMove', duration: 350, x: x2, y: y2 + shift }, { type: 'pause', duration: 120 }, { type: 'pointerUp', button: 0 },
      ],
    }],
  })
  await wait(900)
  return js(function () { return window.__felt })
}

const openUrl = async (path) => {
  // Not in one go: the page is served from here, and could not be while this waits.
  await new Promise((ok, no) => execFile('xcrun', ['simctl', 'openurl', UDID, `http://localhost:4180${path}`], (e) => (e ? no(e) : ok())))
  await wait(5000)
}
/** Presses the page until it feels it, and learns where on the glass it lies. */
async function aim(name, most = 150_000) {
  shift = 0
  const began = Date.now()
  for (let i = 0; Date.now() - began < most; i++) {
    const felt = await finger(200, 330, 201, 331)
    if (i < 4 || i % 5 === 0) shot(`${name.replace(/\W+/g, '-')}-${i}`)
    if (felt) {
      shift = 330 - felt.y
      console.log(`${name}: felt after ${i + 1} tries, ${Math.round((Date.now() - began) / 1000)} s`)
      return felt
    }
    await wait(1500)
  }
  shot(`${name.replace(/\W+/g, '-')}-never`)
  throw new Error(`${name}: no touch reached the page. ${JSON.stringify(await js(function () { return { shown: document.visibilityState, ready: document.readyState, wide: innerWidth, high: innerHeight, open: !!document.querySelector('dialog[open]'), words: document.body.innerText.slice(0, 80) } }).catch(String))}`)
}

let rows = []
async function drag(screen, on, find, up = true, again = false) {
  if (up) await js(function () { const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (p && !document.querySelector('dialog[open]')) p.scrollTop = Math.min(p.scrollTop, 230); return true })
  const from = find ? await place(find, up) : null
  if (find && !from) return rows.push({ screen, on, ok: null, note: 'not on this screen' })
  const before = await look()
  const x = from?.x ?? before.box[0] + 60
  const y = from?.y ?? before.box[1] + before.box[3] - 120
  const far = up ? Math.max(90, y - 200) : Math.min(before.high - 30, y + 200)
  const felt = await finger(x, y, x, far)
  // Safari's own bars come and go, and take the page with them. A drag that landed beside its mark says nothing.
  if (!again && (!felt || Math.abs(felt.y - y) > 6)) {
    if (felt) shift += y - felt.y
    await js(function (top) { const open = [...document.querySelectorAll('dialog[open]')].at(-1); const box = open ? [...open.querySelectorAll('*')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.tagName !== 'TEXTAREA') : [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (box) box.scrollTop = top; return true }, before.top)
    return drag(screen, on, find, up, true)
  }
  const after = await look()
  const moved = after.top - before.top
  const could = up ? before.room - before.top : before.top
  const ok = could < 8 ? null : up ? moved > Math.min(30, could / 2) : moved < -Math.min(30, could / 2)
  rows.push({ screen, on, ok, moved: Math.round(moved), could: Math.round(could), felt: felt && `${felt.x},${felt.y} ${felt.on}`, meant: `${x},${y}`, note: could < 8 ? 'nothing to scroll' : from?.what })
}
/** A row that slides sideways inside the panel, which itself only goes up and down. */
async function slide(screen, on, find) {
  const row = () => js(function (find) { const e = document.querySelector(find); const r = e.getBoundingClientRect(); return { left: e.scrollLeft, could: e.scrollWidth - e.clientWidth, y: Math.round(r.top + r.height / 2) } }, find)
  const before = await row()
  const felt = await finger(320, before.y, 90, before.y)
  const moved = (await row()).left - before.left
  rows.push({ screen, on, ok: before.could < 8 ? null : moved > Math.min(30, before.could / 2), moved: Math.round(moved), could: Math.round(before.could), felt: felt && `${felt.x},${felt.y} ${felt.on}`, meant: `320,${before.y}`, note: 'sideways' })
}
const press = (find) => js(function (find) { const e = [...document.querySelectorAll(find)].find((x) => !x.closest('[inert]')); e?.click(); return !!e }, find)
const button = (words) => js(function (words) { const e = [...document.querySelectorAll('button,a')].find((x) => !x.closest('[inert]') && (x.getAttribute('aria-label') || x.textContent).trim().startsWith(words)); e?.click(); return !!e }, words)
const reset = () => js(function () { const d = [...document.querySelectorAll('dialog[open]')]; d.forEach((x) => x.close()); const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (p) p.scrollTop = 0; return true })
/** Half way up, so the rows are clear of the tabs. */
const lift = () => js(function () { const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (p) p.scrollTop = 230; return true })
async function screen(name, open, tries) {
  try {
    await open()
    await wait(1200)
    shot(name.replace(/\W+/g, '-'))
    for (const [on, find, up] of tries) await drag(name, on, find, up)
    shot(`${name.replace(/\W+/g, '-')}-after`)
  } catch (e) {
    rows.push({ screen: name, on: '', ok: false, note: String(e).slice(0, 200) })
  }
}


// An experiment: the same few drags again and again on several builds, taking turns.
const tally = {}
const note = (build, what, ok) => { const t = ((tally[build] ??= {})[what] ??= [0, 0]); t[ok ? 0 : 1]++ }
const began = Date.now()
folder = join(SHOTS, 'repeat'); mkdirSync(folder, { recursive: true })
await openUrl('/warm'); await aim('warm'); await wait(8000); await aim('warm again')
const painted = () => js(function () { return performance.getEntriesByType('paint').map((p) => p.name + ' ' + Math.round(p.startTime)).join(', ') || 'never drawn' }).catch(String)
const turns = builds.flatMap((b) => [[b, 'held'], [b, 'given']])
for (let n = 0; Date.now() - began < Number(process.env.MINUTES || 19) * 60_000; n++) {
  // Each round starts one further on, so no version is always first.
  const [build, how] = turns[(n + Math.floor(n / turns.length)) % turns.length]
  const tag = `${build}-${how}-${n}`
  const say = (what, ok) => ok !== null && ok !== undefined && note(`${build} ${how}`, what, ok)
  try {
    await js(function () { localStorage.clear(); window.__stop = true; return true })
    root = build; letGo(); mode = how
    await openUrl(`/?${Date.now()}${SENT}`)
    for (let i = 0; i < 40 && !(await js(function () { return !!document.querySelector('dialog[open] li label') })); i++) await wait(500)
    const t = Date.now()
    let seen = await aim(tag, 25_000).catch(() => null)
    const first = await painted()
    say('drawn and touched at once', !!seen)
    if (!seen) {
      shot(`${tag}-blank`)
      const sheets = held.filter((h) => h.css)
      for (const h of sheets) { h.res.setHeader('content-type', 'text/css'); h.res.end('') }
      held = held.filter((h) => !h.css)
      await wait(1500)
      const after = await painted()
      seen = await aim(`${tag}-given`, 20_000).catch(() => null)
      say('was blank, came back with the style sheet', !!seen)
      console.log(`BLANK ${tag}: before "${first}", sheets waiting ${sheets.length}; after giving them "${after}", touched ${!!seen}`)
    }
    if (seen) {
      rows = []
      for (const k of [1, 2, 3]) {
        await drag('friend', `drag ${k}`, 'dialog[open] li label')
        say(`friend's list, drag ${k}`, rows.at(-1).ok)
        await js(function () { const o = document.querySelector('dialog[open]'); const b = [...o.querySelectorAll('*')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)); b.scrollTop = 0; return true })
        await wait(500)
      }
      await button('Save '); await wait(1200)
      await press('.board-head h1 button'); await wait(900); await press('dialog[open] li button'); await wait(600); await reset(); await wait(500)
      await press('.board-head [aria-pressed]:nth-of-type(2)'); await wait(600); await lift(); await wait(600)
      for (const k of [1, 2, 3]) {
        await slide('Food', `slide ${k}`, '[aria-label="Kind of food"]')
        say(`food kinds sideways, slide ${k}`, rows.at(-1).ok)
        await js(function () { document.querySelector('[aria-label="Kind of food"]').scrollLeft = 0; return true }); await wait(500)
      }
      for (const k of [1, 2]) {
        await lift(); await wait(500)
        await drag('list', `list ${k}`, '.sheet-body li button')
        say(`the list, drag ${k}`, rows.at(-1).ok)
        if (rows.at(-1).ok == null) { shot(`${tag}-list-none-${k}`); console.log(`NONE ${tag} ` + JSON.stringify(await js(function () { const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); return { top: p.scrollTop, rows: [...document.querySelectorAll('.sheet-body li button')].slice(0, 6).map((e) => { const r = e.getBoundingClientRect(); const o = document.elementFromPoint(r.left + 100, r.top + r.height / 2); return [Math.round(r.top), Math.round(r.height), !!e.closest('[inert]'), o && o.tagName + '.' + String(o.className).slice(0, 30)] }) } }))) }
      }
      console.log(`${tag} ${Math.round((Date.now() - t) / 1000)} s, drawn: ${first}; ` + rows.map((r) => `${r.on} ${r.ok === false ? 'STUCK' : r.ok ? 'ok' : 'none'} ${r.moved}/${r.could}`).join('; '))
    }
  } catch (e) {
    console.log(`ERROR ${tag} ${String(e).slice(0, 300)}`); note(`${build} ${how}`, 'stopped by an error', false)
  }
  letGo()
  await openUrl('/warm').catch(() => {}); await aim('back', 60_000).catch((e) => console.log(`BACK ${String(e).slice(0, 160)}`))
}
for (const [b, t] of Object.entries(tally)) for (const [k, [y, n]] of Object.entries(t)) console.log(`TALLY ${b.padEnd(12)} ${k.padEnd(44)} worked ${y}, did not ${n}`)
await send('DELETE', at).catch(() => {})
process.exit(0)
