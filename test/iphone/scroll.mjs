/**
 * Drags a finger over every screen in Safari on an iPhone simulator and checks
 * that what is under it moves. Browsers on other systems scroll things an
 * iPhone does not, so this cannot be checked anywhere else.
 *
 *   UDID=<simulator> node test/iphone/scroll.mjs <folder with a build> [another build]
 *
 * To look into one fault without waiting for all of it: ONLY="Discover,Insights" tries just those screens, of the first build, after the steps they need.
 * TIMES=10 with it opens and closes each of them ten times, and says how long the page and a picture of the screen took. Neither is the whole check.
 *
 * Needs Appium with its xcuitest driver on port 4723, for the finger. The pages are
 * served from here with a small script added, which answers questions about where
 * things are: Safari's own debugger crashes on a machine with no graphics card. The
 * map is held back for the same reason. It opens a list somebody sent, and keeps it.
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, writeSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { cpus, loadavg } from 'node:os'
import { extname, join } from 'node:path'

const { UDID, SHOTS = 'iphone-shots', WDA } = process.env
const builds = process.argv.slice(2)

// ---------------------------------------------------------------- a short try

const SCREENS = ['A list from a friend', 'Area', 'Nearby', 'Food', 'Discover', 'Insights', 'Been', 'Place page', 'Settings', 'Settings by its title', 'Behind a pulled form', 'Add', 'Pick for me', 'Send places', 'Day out', 'Nearby after sheets', 'From your links', 'Share steps', 'Discover away']
/** These follow from what was open before them, so they cannot be opened again by themselves. */
const ONCE = ['A list from a friend', 'Settings by its title', 'Behind a pulled form']
/** The screens asked for, or null for all of them, which is the check. */
const only = process.env.ONLY?.trim() ? process.env.ONLY.split(',').map((x) => x.trim()).filter(Boolean).map((x) => SCREENS.find((s) => s.toLowerCase() === x.toLowerCase()) ?? { unknown: x }) : null
const times = process.env.TIMES?.trim() ? Number(process.env.TIMES) : 0
/** The times of a short try in which the page stood still, or did not come back to say so. */
let stills = 0
{
  // On a Mac console.log only hands a line over, and one said while leaving is lost. This writes it at once.
  const sayNow = (line) => { for (let i = 0; i < 1000; i++) try { return writeSync(1, `${line}\n`) } catch (e) { if (e.code !== 'EAGAIN') return } }
  const refuse = (why) => { sayNow(`NOTHING WAS TRIED: ${why}`); process.exit(1) }
  if (times && !only) refuse('TIMES needs ONLY, with the screens to open again and again')
  if (process.env.TIMES?.trim() && !(Number.isInteger(times) && times >= 1 && times <= 100)) refuse('TIMES has to be a whole number from 1 to 100')
  if (only) {
    const unknown = only.filter((x) => x.unknown).map((x) => x.unknown)
    if (!only.length || unknown.length) refuse(`ONLY has ${unknown.length ? `no screen called ${unknown.join(', ')}` : 'no name in it'}. There are: ${SCREENS.join(', ')}`)
    const once = only.filter((x) => ONCE.includes(x))
    if (times && once.length) refuse(`${once.join(', ')} cannot be opened again and again`)
    if (process.env.GITHUB_EVENT_NAME === 'pull_request') refuse('a pull request needs the whole check, so ONLY is not for it')
    builds.splice(1)
    // However it ends, this is the last thing it says.
    process.on('exit', (code) => sayNow(`SHORT TRY, NOT THE WHOLE CHECK: only ${only.join(', ')}${times ? `, ${times} times each` : ''}. ${code ? 'Something went wrong in it' : 'Nothing was stuck in it'}${times ? `, and the page stood still in ${stills} of its times` : ''}. The other screens were not tried.`))
  }
}
const wants = (name) => !only || only.includes(name)
/** The pulls are what puts a list behind a form that was just pulled away. */
const pulls = wants('Settings by its title') || wants('Behind a pulled form')
/** Opened in a short try too, without a finger on them: an area has to be picked before there is a list. */
const needed = (name) => name === 'Area' || name === 'Nearby' || (name === 'Settings' && pulls)
/** Sixteen made-up places around Bandar Sunway, the way one person sends them to another. */
const SENT = '#list=zlZNNa4NAEIb_iux5C7Nr9iu32t7SlhIDPYiHKZFkSdUSlRJ_fYlummyVwMIed57h_ZiMUfJoKyQ0Ix947Kpd9FRXbb0nFGgMQgqgDJjQEoCSBKstHqO0q37wRHKakVWxRRutsSwqb1ByPQxKDmIySMnfY7AEeOB8CTDw3rCx0Wr87fEMG3mMxSG8d9v36JGUWIwk4GxWUtIdd4W_XTM12mC4CdmetgWWnzW2Pk2D80Ytgmhds7d-PFo6VzSf1fJsyyjtSt_KhXEGmGmmd9a_4KH5ZyXjzhajg4RgiyefpFzPDMj5ntXfV-nsbGJ8KZiYxnhn97pufZCBS7NEULYbLPHaeX42FpQzVqpZEa9db2_CGGYUOOEq6E422NiDR1Jx7E5VB11IUn_Zm6sfUMbVivNprnn-Cw'
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
/**
 * Ten links shared from other apps that still need a person, the way the app keeps them once they are read: posts about several places with a tick for each,
 * posts about one place it was not sure of, and one that could not be read. They are made up, and are marked as living on this phone alone, so no sheet is asked.
 */
const LINKS = Array.from({ length: 10 }, (_, i) => {
  const spot = (n) => ({ name: `Warung Contoh ${n}`, address: `Jalan Contoh ${n}, Bandar Sunway`, lat: 3.07 + n / 1000, lng: 101.6 + n / 1000, placeId: '', area: 'Bandar Sunway', city: 'Petaling Jaya', exact: true, category: 'food' })
  const some = (from, n) => Array.from({ length: n }, (_, k) => ({ name: `Warung Contoh ${from + k}`, spot: k % 4 === 3 ? null : spot(from + k) }))
  const link = i % 5 === 4 ? `https://www.instagram.com/reel/contoh${i}/` : i % 5 === 3 ? `https://youtu.be/contoh${i}` : `https://www.tiktok.com/@contoh/video/70000000000000000${10 + i}`
  const several = i % 3 === 0 ? some(i * 10 + 1, 8) : []
  const filled = { name: several.length ? '' : `Warung Contoh ${i * 10}`, others: several.length ? [] : some(i * 10 + 1, 3), spot: several.length ? null : spot(i * 10), hint: 'Bandar Sunway', category: 'food', cuisine: '', price: '', notes: 'Made up for this check', hours: '', sure: false, clear: false, several }
  return { drop: { id: `contoh-${i}`, link, at: '2026-12-29' }, site: i % 5 === 4 ? 'instagram' : i % 5 === 3 ? 'youtube' : 'tiktok', filled: i === 8 ? null : filled, about: `A made-up post, number ${i + 1}`, alone: true, at: Date.now() }
})

// ---------------------------------------------------------------- the page, and a way to ask it things

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
// It listens for touches from the start: an iPhone only passes them to a page that was already listening when it was last drawn.
// It is a file of its own, and so is each question, because the page is opened with its own rules for what may run (its Content-Security-Policy), just as it goes out.
const PROBE = '<script src="/probe.js"></script>'
const PROBE_FILE = `
  window.__refused = [];
  window.__still = [];
  { let last = Date.now(); setInterval(() => { const t = Date.now(); if (t - last > 3000) window.__still.push({ from: last, to: t }); last = t }, 500) }
  addEventListener('visibilitychange', () => window.__still.push({ from: Date.now(), hidden: document.visibilityState }));
  addEventListener('securitypolicyviolation', (e) => window.__refused.push(e.effectiveDirective + ' refused ' + (e.blockedURI || 'something') + ' in ' + (e.sourceFile || 'the page')));
  addEventListener('touchstart', (e) => { const t = e.touches[0]; window.__felt = { x: Math.round(t.clientX), y: Math.round(t.clientY), on: e.target.tagName + '.' + String(e.target.className?.baseVal ?? e.target.className).slice(0, 40) } }, { capture: true, passive: true });
  (async () => {
    delete Navigator.prototype.serviceWorker;
    while (!window.__stop) {
      try {
        const q = await (await fetch('/ask', { cache: 'no-store' })).json();
        if (!q.id) continue;
        let a;
        try {
          await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/question-' + q.id + '.js'; s.onload = ok; s.onerror = () => no(new Error('the question did not load')); document.head.append(s) });
          a = { v: await window.__answer };
        } catch (e) { a = { e: String(e) } }
        await fetch('/told?' + q.id, { method: 'POST', body: JSON.stringify(a) });
      } catch { await new Promise((k) => setTimeout(k, 300)) }
    }
  })()`
let root = ''
let listening = null
let question = null
let n = 0
const server = createServer((req, res) => {
  const path = decodeURIComponent(req.url.split('?')[0])
  if (/^\/(ask|told|question-)/.test(path)) heard = Date.now()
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
  if (path === '/probe.js' || (question && path === `/question-${question.id}.js`)) {
    res.setHeader('content-type', 'text/javascript')
    res.setHeader('cache-control', 'no-store')
    return res.end(path === '/probe.js' ? PROBE_FILE : `window.__answer = (async () => ${question.js})()`)
  }
  if (path === '/worker.js') {
    res.setHeader('content-type', 'text/javascript')
    return res.end('postMessage(1)')
  }
  // Stands in for the script in the owner's sheet: a list with one place, and nothing to do for anything it is sent. The place is far enough to have a distance: one close by is called Nearby, like the button.
  if (path === '/sheet') {
    let text = ''
    return void req.on('data', (d) => (text += d)).on('end', () => {
      const asked = JSON.parse(text || '{}')
      const rows = [['id', 'name', 'category', 'lat', 'lng', 'geo_confidence'], ['fo-c0000001', 'Warung Contoh', 'food', 3.15, 101.71, 'high']]
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ ok: true, data: asked.action === 'sync' ? { rows, fresh: [], tabs: {}, drops: [] } : asked.action === 'list' ? rows : asked.action === 'many' ? { said: asked.ops.map(() => '') } : asked.action === 'dropkey' ? { key: 'y'.repeat(32) } : {} }))
    })
  }
  if (path === '/warm') {
    res.setHeader('content-type', 'text/html')
    return res.end(`<!doctype html><meta name="viewport" content="width=device-width">${PROBE}<body style="margin:0;height:300vh;background:#cde;font:20px sans-serif;-webkit-user-select:none">Getting ready`)
  }
  if (!/^\/(ask|told|question|probe)/.test(path)) asked.push(`${Date.now() - opened} ms ${path}`)
  // Never answered, so the page stays as it is while a map loads. Its stylesheet is let go when the page has no styles without it.
  if (/MapView|maplibre/i.test(path)) {
    if (!path.endsWith('.css')) return
    if (!letGo) return void held.push(() => serve(path, res))
  }
  serve(path, res)
}).listen(4180, '127.0.0.1')
let asked = []
let opened = Date.now()
/** When the page last gave a sign of life. It asks for something to do at least every 20 seconds. 0 while no page is expected to. */
let heard = 0
let held = []
let letGo = false
function serve(path, res) {
  const file = join(root, path.endsWith('/') ? `${path}index.html` : path)
  if (!existsSync(file)) return res.writeHead(404).end()
  res.setHeader('content-type', TYPES[extname(file)] ?? 'text/plain')
  res.setHeader('cache-control', 'no-store')
  const body = readFileSync(file)
  res.end(file.endsWith('index.html') ? body.toString().replace('<head>', `<head>${PROBE}`) : body)
}

function deliver() {
  if (!question || question.sent || !listening) return
  question.sent = true
  listening.end(JSON.stringify({ id: question.id }))
  listening = null
}
/** When this test itself stood still, as it does for every picture it takes. A page that is silent only then is not at fault. */
let stood = []
{ let last = Date.now(); setInterval(() => { const t = Date.now(); if (t - last > 3000) stood.push({ from: last, to: t }); last = t }, 500).unref() }
/**
 * What Safari itself is doing, asked of the Mac when a page has been silent for half a minute: every page, its drawing, Safari and the iPhone's screen
 * are programs of the Mac here, and it can say which work each is in the middle of. The first lines under a program are what it was asked to do, the last
 * what it is stuck on. It goes by the page's own sign of life, so it also looks while this test waits for something else. Once for each silence, three at most.
 */
let looks = 0
let looking = Promise.resolve()
let looked = 0
setInterval(() => {
  if (!heard || Date.now() - heard < 30_000 || looked === heard || looks === 3) return
  const since = (looked = heard)
  looks++
  looking = looking.then(() => lookInside(since)).catch((e) => console.log(`INSIDE: ${String(e).slice(0, 200)}`))
}, 1000).unref()
const ask = (cmd, args) => new Promise((ok) => execFile(cmd, args, { maxBuffer: 1e8, timeout: 90_000 }, (e, out) => ok(String(out ?? ''))))
/** Every program of the Mac, and in one line how busy it is. With hundreds waiting for a processor a page stands still that has nothing wrong with it. */
async function busy() {
  const every = (await ask('ps', ['-axo', 'pid=,stat=,%cpu=,comm='])).split('\n').map((l) => l.trim().match(/^(\d+) +(\S+) +(\S+) +(.*)$/)).filter(Boolean).sort((a, b) => b[3] - a[3])
  return { every, line: `${loadavg()[0].toFixed(1)} programs waiting for ${cpus().length} processors: ${every.slice(0, 8).map((m) => `${m[4].split('/').pop()} ${m[3]}%`).join(', ')}` }
}
async function lookInside(since) {
  const { every, line } = await busy()
  console.log(`INSIDE the Mac, at ${Math.round((Date.now() - opened) / 1000)} s, the page silent since ${Math.round((since - opened) / 1000)} s, ${line}`)
  // In this order, because each takes a while to read: the page, its drawing, what draws the screen, Safari, and the finger.
  const wanted = [/WebKit\.WebContent/, /WebKit\.GPU/, /SimRenderServer|SimMetalHost/, /backboardd$/, /MobileSafari$/, /WebDriverAgentRunner-Runner$/, /simctl$/]
  const all = wanted.flatMap((w) => every.filter((m) => w.test(m[4])))
  mkdirSync(SHOTS, { recursive: true })
  for (const [, pid, stat, cpu, comm] of all) {
    const name = comm.split('/').pop()
    const file = `${SHOTS}/${name}-${pid}-${looks}.txt`
    await ask('sample', [pid, '2', '-mayDie', '-file', file])
    const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
    // Its main thread comes first. The way down is followed as long as it goes deeper, which is where most of the time was spent.
    const lines = (text.split('Call graph:')[1] ?? '').split('\n').slice(1)
    const way = []
    let deep = -1
    for (const l of lines) {
      const m = l.match(/^([ +!:|]*)(\d+) (.*)$/)
      if (!m || m[1].length <= deep) break
      deep = m[1].length
      way.push(`${m[2]} ${m[3].replace(/ {2}\[0x.*$/, '').slice(0, 150)}`)
    }
    console.log(`INSIDE ${name} ${pid}, ${stat}, ${cpu}% of a processor, ${lines.filter((l) => /^ {4}\d+ Thread_/.test(l)).length} threads\n${way.map((l) => `    ${l}`).join('\n') || '    nothing could be read'}`)
  }
  if (!all.length) console.log('INSIDE: no Safari was found')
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
const begin = () => send('POST', '/session', {
  capabilities: {
    alwaysMatch: {
      platformName: 'iOS', 'appium:automationName': 'XCUITest', 'appium:udid': UDID, 'appium:noReset': true,
      // On a busy day a new iPhone takes far longer to start than the two minutes it is given otherwise.
      'appium:simulatorStartupTimeout': 480000,
      'appium:autoAcceptAlerts': true, 'appium:newCommandTimeout': 600, 'appium:wdaLaunchTimeout': 420000, 'appium:wdaConnectionTimeout': 420000,
      // A page that is always moving a little never counts as idle.
      'appium:waitForIdleTimeout': 0, 'appium:skipLogCapture': true,
      ...(WDA ? { 'appium:usePreinstalledWDA': true, 'appium:prebuiltWDAPath': WDA } : {}),
    },
  },
})
// Nothing of the app is open yet, so a second try hides nothing about it.
const { sessionId, capabilities } = await begin().catch((e) => {
  console.log(`the iPhone was not ready, trying once more: ${e.message.slice(0, 160)}`)
  return begin()
})
const at = `/session/${sessionId}`
console.log(`iPhone: ${capabilities.deviceName ?? ''} iOS ${capabilities.platformVersion ?? ''}`)
console.log(`The Mac before the first page, ${(await busy()).line}`)

let folder = SHOTS
/**
 * A picture is only for looking at, so it is taken when something went wrong. On a busy Mac one takes 15 seconds and now and then minutes, and there used to
 * be one or two of every screen. It gets half a minute, and nothing here stands still meanwhile.
 */
const pictures = []
const shot = (name, limit = 30_000) => new Promise((ok) => {
  const from = Date.now()
  execFile('xcrun', ['simctl', 'io', UDID, 'screenshot', `${folder}/${name}.png`], { timeout: limit, killSignal: 'SIGKILL' }, (e) => {
    pictures.push(`${name} at ${Math.round((from - opened) / 1000)} s for ${Math.round((Date.now() - from) / 1000)} s${e ? ', given up' : ''}`)
    ok(!e)
  })
})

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

/** Scrolls the open box until this is in the middle of the screen. Says whether there is such a thing. */
const reach = (find) => js(function (find) {
  const e = [...document.querySelectorAll(find)].find((x) => !x.closest('[inert]') && x.getBoundingClientRect().height)
  const box = e?.closest('.sheet-scroll') ?? [...(e?.closest('dialog')?.querySelectorAll('*') ?? [])].find((x) => /auto|scroll/.test(getComputedStyle(x).overflowY) && x.tagName !== 'TEXTAREA')
  if (!box) return false
  const r = e.getBoundingClientRect()
  box.scrollTop += r.top + Math.min(r.height, 200) / 2 - innerHeight * 0.55
  return true
}, find)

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

/** Now and then a busy simulator does not answer in time. That says nothing about the page, so it is asked again, and the log says so. */
const openUrl = async (path) => {
  for (let i = 1; ; i++) {
    try {
      // Not in one go: the page is served from here, and could not be while this waits.
      await new Promise((ok, no) => execFile('xcrun', ['simctl', 'openurl', UDID, `http://localhost:4180${path}`], (e) => (e ? no(e) : ok())))
      break
    } catch (e) {
      if (i === 3 || !/timed out/i.test(String(e))) throw e
      console.log(`the simulator did not open the page in time, asking again (${i})`)
      await wait(10_000)
    }
  }
  await wait(5000)
}
/** Presses the page until it feels it, and learns where on the glass it lies. */
async function aim(name) {
  shift = 0
  const began = Date.now()
  for (let i = 0; Date.now() - began < 150_000; i++) {
    // An older version may have nothing there that feels a finger, so other heights are tried too.
    const y = [330, 330, 520, 610][i % 4]
    const felt = await finger(200, y, 201, y + 1)
    if (!felt && (i < 2 || i % 5 === 0)) await shot(`${name.replace(/\W+/g, '-')}-${i}`)
    if (felt) {
      shift = y - felt.y
      console.log(`${name}: felt after ${i + 1} tries, ${Math.round((Date.now() - began) / 1000)} s`)
      return felt
    }
    await wait(1500)
  }
  await shot(`${name.replace(/\W+/g, '-')}-never`)
  throw new Error(`${name}: no touch reached the page. ${JSON.stringify(await js(function () { return { shown: document.visibilityState, ready: document.readyState, wide: innerWidth, high: innerHeight, open: !!document.querySelector('dialog[open]'), words: document.body.innerText.slice(0, 80) } }).catch(String))}`)
}

let rows = []
/** What the page said of itself before it was opened anew. */
let still = []
let refused = []
async function drag(screen, on, find, up = true, again = false) {
  if (up) await js(function () { const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (p && !document.querySelector('dialog[open]')) p.scrollTop = Math.min(p.scrollTop, 230); return true })
  let from = find ? await place(find, up) : null
  // What stands further down the page, such as the circle on Insights, is brought to the middle first.
  if (find && !from && (await reach(find))) {
    await wait(500)
    from = await place(find, up)
  }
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
  const could = up ? before.room - before.top : before.top
  const went = (moved) => (up ? moved > Math.min(30, could / 2) : moved < -Math.min(30, could / 2))
  let moved = (await look()).top - before.top
  // Safari scrolls outside the page and tells it afterwards, which can take a while on a busy Mac. What cannot scroll does not move later either.
  const lifted = Date.now()
  while (could >= 8 && !went(moved) && Date.now() - lifted < 8000) { await wait(1000); moved = (await look()).top - before.top }
  const slow = could >= 8 && went(moved) && Date.now() - lifted > 900 ? `. The page heard of it ${Math.round((Date.now() - lifted) / 1000)} s late` : ''
  const ok = could < 8 ? null : went(moved)
  rows.push({ screen, on, ok, moved: Math.round(moved), could: Math.round(could), felt: felt && `${felt.x},${felt.y} ${felt.on}`, meant: `${x},${y}`, note: could < 8 ? 'nothing to scroll' : `${from?.what ?? ''}${slow}` })
}
/** A row that slides sideways inside the panel, which itself only goes up and down. */
async function slide(screen, on, find) {
  const row = () => js(function (find) { const e = document.querySelector(find); const r = e.getBoundingClientRect(); return { left: e.scrollLeft, could: e.scrollWidth - e.clientWidth, y: Math.round(r.top + r.height / 2) } }, find)
  // Safari's address bar lies at the foot of the glass, and a finger that slides sideways there goes to another tab.
  if ((await row()).y > (await look()).high - 200 && (await reach(find))) await wait(500)
  const before = await row()
  if (before.y < 40 || before.y > (await look()).high - 150) throw new Error(`the row cannot be touched, at ${before.y}`)
  const felt = await finger(320, before.y, 90, before.y)
  const moved = (await row()).left - before.left
  rows.push({ screen, on, ok: before.could < 8 ? null : moved > Math.min(30, before.could / 2), moved: Math.round(moved), could: Math.round(before.could), felt: felt && `${felt.x},${felt.y} ${felt.on}`, meant: `320,${before.y}`, note: 'sideways' })
}
/** Pulls a form down by its title. A long pull closes it, a short one lets it come back. It rests before the finger lifts, so only the distance counts. */
async function pull(name, far, closes, again = false) {
  const on = closes ? 'pulled down, closes' : 'pulled a little, stays'
  const head = await js(function () { const r = [...document.querySelectorAll('dialog[open] .form-head')].at(-1)?.getBoundingClientRect(); return r && { x: Math.round(r.left + 90), y: Math.round(r.top + r.height / 2) } })
  // The old version has no such title.
  if (!head) return rows.push({ screen: name, on, ok: null, note: 'no title to pull' })
  const felt = await finger(head.x, head.y, head.x, head.y + far)
  if (!again && (!felt || Math.abs(felt.y - head.y) > 6)) {
    if (felt) shift += head.y - felt.y
    if (await js(function () { return !!document.querySelector('dialog[open]') })) return pull(name, far, closes, true)
  }
  const now = await js(function () { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return { open: !!d, off: d ? Math.round(new DOMMatrix(getComputedStyle(d).transform).m42) : 0, page: Math.round(scrollY) } })
  rows.push({ screen: name, on, ok: now.page === 0 && (closes ? !now.open : now.open && Math.abs(now.off) < 2), moved: now.off, felt: felt && `${felt.x},${felt.y} ${felt.on}`, meant: `${head.x},${head.y}`, note: `${now.open ? 'open' : 'closed'}, the page itself moved ${now.page}` })
}
const press = (find) => js(function (find) { const e = [...document.querySelectorAll(find)].find((x) => !x.closest('[inert]')); e?.click(); return !!e }, find)
const button = (words) => js(function (words) { const e = [...document.querySelectorAll('button,a')].find((x) => !x.closest('[inert]') && (x.getAttribute('aria-label') || x.textContent).trim().startsWith(words)); e?.click(); return !!e }, words)
const reset = () => js(function () { const d = [...document.querySelectorAll('dialog[open]')]; d.forEach((x) => x.close()); const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (p) p.scrollTop = 0; return true })
/** Half way up, so the rows are clear of the tabs. */
const lift = () => js(function () { const p = [...document.querySelectorAll('.sheet-scroll')].findLast((e) => !e.inert); if (p) p.scrollTop = 230; return true })
async function screen(name, open, tries) {
  if (!wants(name)) {
    if (needed(name)) await open().then(() => wait(1200)).catch((e) => rows.push({ screen: name, on: 'opening it, on the way', ok: false, note: String(e).slice(0, 200) }))
    return
  }
  if (times) return again(name, open, tries)
  const from = rows.length
  const began = Math.round((Date.now() - opened) / 1000)
  let step = 'opening it'
  try {
    await open()
    await wait(1200)
    for (const [on, find, up] of tries) {
      step = on
      await drag(name, on, find, up)
    }
  } catch (e) {
    rows.push({ screen: name, on: step, ok: false, note: String(e).slice(0, 200) })
  }
  if (rows.slice(from).some((r) => r.ok === false)) await shot(name.replace(/\W+/g, '-'))
  for (const r of rows.slice(from)) r.at = began
}
/** Opens one screen again and again, drags on it, takes a picture and leaves it. Each time gets a line at once, so a run that is cut off has said what it saw. */
async function again(name, open, tries) {
  const secs = (from) => `${((Date.now() - from) / 1000).toFixed(1)} s`
  /** A page that stands still is waited for, five minutes at most, because how long it takes is the question. */
  const answers = async (fn) => {
    for (const from = Date.now(); ; ) {
      try { return await js(fn) } catch (e) { if (Date.now() - from > 300_000) throw e }
    }
  }
  const list = /^(Nearby|Food)/.test(name)
  for (let i = 1; i <= times; i++) {
    const from = rows.length
    const began = Date.now()
    let step = 'opening it'
    let opening = 'never opened', dragging = 'not dragged', picture = 'no picture', still = 'not known'
    let before = 0
    try {
      before = await answers(function () { return window.__still.length })
      const start = Date.now()
      // These were left for another page of the app, and what opens them expects the list.
      if (list && i > 1) await button('Nearby')
      const slow = await open().then(() => '', (e) => String(e.message))
      await answers(async function () { await new Promise((k) => requestAnimationFrame(() => requestAnimationFrame(k))); return true })
      opening = `open and drawn after ${secs(start)}`
      if (slow) throw new Error(slow)
      await wait(1200)
      const drags = Date.now()
      try {
        for (const [on, find, up] of tries) {
          step = on
          await drag(name, on, find, up)
        }
      } catch (e) {
        rows.push({ screen: name, on: step, ok: false, note: String(e).slice(0, 200) })
      }
      dragging = `dragged for ${secs(drags)}`
      step = 'after it'
      // Also when the page went silent: whether the Mac can still draw the screen then is half of the question.
      const taken = Date.now()
      const there = await shot(`${name.replace(/\W+/g, '-')}-${i}`, 300_000)
      picture = `picture ${there ? 'took' : 'failed after'} ${secs(taken)}`
    } catch (e) {
      rows.push({ screen: name, on: step, ok: false, note: String(e).slice(0, 200) })
    }
    // Asked whatever happened: a form that does not open is not a page that stood still.
    try {
      await answers(function () { return true })
      await wait(600)
      const gaps = await answers(function () { return window.__still })
      still = gaps.slice(before).filter((g) => g.to).map((g) => `${Math.round((g.to - g.from) / 1000)} s`).join(' and ') || 'never'
    } catch { /* it never came back, and that counts as standing still */ }
    if (still !== 'never') stills++
    const bad = rows.slice(from).filter((r) => r.ok === false).length
    console.log(`TIME ${i} of ${times}, ${name}, at ${Math.round((began - opened) / 1000)} s: ${opening}, ${dragging}, ${picture}, page stood still ${still}${bad ? `, ${bad} STUCK` : ''}`)
    for (const r of rows.slice(from)) Object.assign(r, { screen: `${name} ${i}`, at: Math.round((began - opened) / 1000) })
    try {
      await answers(function () { return true })
      await reset()
      await button('Back to the list')
      await button(list ? 'Been' : 'Nearby')
      await wait(700)
    } catch (e) {
      rows.push({ screen: `${name} ${i}`, on: 'leaving it', ok: false, note: String(e).slice(0, 200) })
    }
  }
  // As the next screen expects it: on the list, or with the areas still to choose from.
  await button('Nearby').catch(() => {})
  await wait(700)
  if (name === 'Area') await open().then(() => wait(1200)).catch(() => {})
}

async function run(build) {
  root = build
  rows = []
  still = []
  refused = []
  folder = join(SHOTS, build.replace(/\W+/g, '-'))
  mkdirSync(folder, { recursive: true })
  // A new iPhone shows Safari's start page first, and later a tip that lies over the page. Both are over before the app opens.
  await openUrl('/warm')
  await aim('warm')
  await wait(8000)
  await aim('warm again')
  await js(function () { window.__stop = true; return true })
  heard = 0
  asked = []
  stood = []
  held = []
  letGo = false
  opened = Date.now()
  await openUrl(`/?${Date.now()}${SENT}`)
  for (let i = 0; i < 60 && !(await js(function () { return !!document.querySelector('.sheet-scroll') })); i++) await wait(1000)
  // The page has to look like itself while the map is still on its way. If it does not, the map's stylesheet is let go, to see whether that was what it waited for.
  const styles = () => js(function () {
    const box = document.querySelector('.sheet-scroll')
    return { on: !!box && /auto|scroll/.test(getComputedStyle(box).overflowY), sheets: [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => `${l.href.split('/').pop()} ${l.sheet ? 'is there' : 'is not there'}`) }
  })
  const first = await styles()
  let look1 = first
  for (let i = 0; i < 10 && !look1.on; i++) { await wait(1000); look1 = await styles() }
  let after = ''
  if (!look1.on) {
    await shot('no-styles')
    letGo = true
    held.splice(0).forEach((f) => f())
    let look2 = look1
    for (let i = 0; i < 10 && !look2.on; i++) { await wait(1000); look2 = await styles() }
    after = look2.on ? '. They came as soon as the map’s stylesheet did' : `. They did not come with the map’s stylesheet either: ${look2.sheets.join(', ')}`
  }
  console.log(`${build}: styles ${first.on ? 'from the start' : look1.on ? 'after a while' : 'missing'}; ${look1.sheets.join(', ')}${after}\n  asked for: ${asked.join(' | ')}`)
  rows.push({ screen: 'Before the map', on: 'the page has its styles', ok: look1.on ? null : false, note: `${look1.sheets.join(', ')}${after}` })
  const seen = await aim('start')
  console.log(`\n${build}: the page starts ${shift} points down the glass; first touch ${JSON.stringify(seen)}`)

  const list = [['the red header', '.board-head h1'], ['a place', '.sheet-body li button'], ['the filters', '.board-head [aria-pressed]'], ['back down', '.sheet-body li button', false]]
  const top = '.sheet-scroll:not([inert])'
  await screen('A list from a friend', async () => {}, [['a place', 'dialog[open] li label'], ['back down', 'dialog[open] li label', false]])
  // The first touch may have unticked one, so the number is left out.
  await button('Save ')
  await wait(1500)
  // The simulator does not tell a page where it is, so an area is picked by hand, as anyone without GPS would.
  await screen('Area', async () => { await press('.board-head h1 button') }, [['an area', 'dialog[open] li button'], ['back down', 'dialog[open] li button', false]])
  await screen('Nearby', async () => { await press('dialog[open] li button'); await reset() }, list)
  await screen('Food', async () => { await reset(); await press('.board-head [aria-pressed]:nth-of-type(2)'); await wait(600); await lift() }, [['the kinds of food', '[aria-label="Kind of food"] button']])
  if (wants('Food') && !times) {
    await lift()
    await slide('Food', 'the kinds, sideways', '[aria-label="Kind of food"]').catch((e) => rows.push({ screen: 'Food', on: 'the kinds, sideways', ok: false, note: String(e).slice(0, 200) }))
  }
  if (wants('Nearby') && !times) {
    // This row sits in .sheet-grip, which itself only lets a finger go up and down. It is too wide for the phone only with large text.
    const filters = '.board-head [role="group"]'
    // The swipe before this one may have gone further down the list, with the filters off the screen.
    await lift()
    await js(function (find) { document.documentElement.style.fontSize = '170%'; document.querySelector(find).scrollLeft = 0; return true }, filters)
    await wait(800)
    await slide('Nearby', 'the filters, sideways', filters).catch((e) => rows.push({ screen: 'Nearby', on: 'the filters, sideways', ok: false, note: String(e).slice(0, 200) }))
    await js(function () { document.documentElement.style.fontSize = ''; return true })
    await wait(500)
  }
  await screen('Discover', async () => { await reset(); await button('Discover') }, list)
  await screen('Insights', async () => { await reset(); await button('Insights') }, [
    ['the red header', '.board-head h1'], ['the number', '[aria-label="When to leave"] .figure'], ['the curve', '[data-slides]'], ['the circle', '[aria-label="Around you"] canvas'],
    ['a place', '.sheet-body li button'], ['back down', '[aria-label="Around you"] canvas', false],
  ])
  await screen('Been', async () => { await reset(); await button('Been') }, list)
  await screen('Place page', async () => { await button('Nearby'); await wait(500); await press('.sheet-body [data-place]') }, [['the picture or title', `${top} [data-first]`], ['a button', `${top} article button`], ['back down', `${top} article`, false]])
  await screen('Settings', async () => { await button('Back to the list'); await wait(500); await button('Settings') }, [['the words', 'dialog[open] p'], ['a button', 'dialog[open] .no-bar button'], ['back down', 'dialog[open] p', false]])
  // The same form, by its title. What is dragged inside it was tried just above, and it has to be open still.
  await screen('Settings by its title', async () => { await js(function () { const b = document.querySelector('dialog[open] .sheet-words'); if (b) b.scrollTop = 0; return true }) }, [['inside it, at the top', 'dialog[open] .sheet-words p', false], ['inside it, up', 'dialog[open] .sheet-words p']])
  if (pulls) for (const [far, closes] of [[60, false], [260, true]]) await pull('Settings by its title', far, closes).catch((e) => rows.push({ screen: 'Settings by its title', on: 'pulled', ok: false, note: String(e).slice(0, 200) }))
  // Nothing is reset here: a finger on the list has to work at once.
  if (pulls) await wait(600)
  if (wants('Behind a pulled form')) await drag('Behind a pulled form', 'a place', '.sheet-body [data-place]').catch((e) => rows.push({ screen: 'Behind a pulled form', on: 'a place', ok: false, note: String(e).slice(0, 200) }))
  await screen('Add', async () => { await reset(); await wait(500); await button('Add') }, [['the form', 'dialog[open] label'], ['a field', 'dialog[open] input']])
  await screen('Pick for me', async () => { await reset(); await wait(500); await button('Pick for me') }, [['a card', 'dialog[open] .deck-card']])
  await screen('Send places', async () => { await reset(); await wait(500); await button('Plan and share'); await wait(600); await button('Send places') }, [['a place to tick', 'dialog[open] li label'], ['back down', 'dialog[open] li label', false]])
  await screen('Day out', async () => { await reset(); await wait(500); await button('Plan and share'); await wait(600); await button('Plan a day out') }, [['a place to tick', 'dialog[open] li label']])
  await screen('Nearby after sheets', async () => { await reset(); await lift() }, [['a place', '.sheet-body [data-place]']])

  if (wants('From your links') || wants('Share steps')) await links().catch((e) => rows.push({ screen: 'From your links', on: 'opening the page', ok: false, note: String(e).slice(0, 200) }))
  if (wants('Discover away')) await away().catch((e) => rows.push({ screen: 'Discover away', on: 'opening the page', ok: false, note: String(e).slice(0, 200) }))
  if (only) return report(build)
  // Whether the page's own rules stood in the way of the page.
  const rules = await js(function () { return { set: !!document.querySelector('meta[http-equiv="Content-Security-Policy" i]'), refused: window.__refused } })
  rules.refused = [...new Set([...refused, ...rules.refused])]
  rows.push({ screen: 'The page’s own rules', on: rules.set ? 'nothing is refused' : 'it has none', ok: rules.refused.length ? false : null, note: rules.refused.slice(0, 4).join('; ') })

  // What those rules have to let through: the font of the figures, pictures kept on the phone, and the kinds of worker a map uses.
  const lets = await js(async function () {
    const soon = (p) => Promise.race([p, new Promise((k) => setTimeout(k, 5000, false))])
    const picture = (src) => soon(new Promise((k) => { const i = new Image(); i.onload = () => k(true); i.onerror = () => k(false); i.src = src }))
    const worker = (src) => soon(new Promise((k) => { try { const w = new Worker(src); w.onmessage = () => k(true); w.onerror = () => k(false) } catch { k(false) } }))
    const g = document.createElement('canvas')
    g.width = g.height = 4
    const blob = await new Promise((k) => g.toBlob(k))
    return {
      'the font of the figures': [...document.fonts].some((f) => /Figure|Extra Condensed/i.test(f.family) && f.status === 'loaded'),
      'a picture kept here': await picture(URL.createObjectURL(blob)), 'a picture in the page': await picture(g.toDataURL()),
      'a worker of its own': await worker('/worker.js'), 'a worker made here': await worker(URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' }))),
    }
  }).catch((e) => ({ [String(e).slice(0, 80)]: false }))
  // The old version is only there for its scrolling.
  for (const [on, ok] of Object.entries(lets)) rows.push({ screen: 'What the rules allow', on, ok: ok || !rules.set ? null : false, note: ok ? 'it works' : 'it does not work' })

  return report(build)
}
/** Opens the page once more as another phone: `change` says what that one has kept, and `tries` goes over its screens. What this one had kept is put back afterwards. */
async function asAnother(change, tries) {
  /** Another page in the same tab. It is left a moment later, or the answer to this very question would be lost. */
  const go = async (path) => {
    still.push(...(await js(function () { return window.__still })))
    refused.push(...(await js(function () { return window.__refused })))
    await js(function (path) { window.__stop = true; setTimeout(() => location.assign(path), 300); return true }, path)
    await wait(3000)
    for (let i = 0; i < 60 && !(await js(function (path) { return location.pathname + location.search === path }, path)); i++) await wait(1000)
  }
  const app = async () => {
    await go(`/?${Date.now()}`)
    for (let i = 0; i < 60 && !(await js(function () { return !!document.querySelector('.sheet-scroll') })); i++) await wait(1000)
    await wait(2000)
  }
  // Its things are changed from a page that is not the app, which would write its own over them.
  await go('/warm')
  const kept = await js(function () { return { ...localStorage } })
  try {
    await change()
    await app()
    await tries()
  } finally {
    await go('/warm')
    await js(function (kept) { localStorage.clear(); for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v); return true }, kept)
    await app()
  }
}
/** Links only wait for somebody with a sheet. */
const links = () => asAnother(
  () => js(function (all) {
    localStorage.removeItem('dekat.list')
    localStorage.setItem('dekat.connection', JSON.stringify({ url: `${location.origin}/sheet`, key: 'x'.repeat(64) }))
    localStorage.setItem('dekat.links', JSON.stringify({ of: `${location.origin}/sheet`, all }))
    return true
  }, LINKS),
  async () => {
    /** The old version, which is only there to compare with, knows nothing of links. In the one that has to pass, a form that does not open is a fault. */
    const opens = async (title) => {
      await wait(900)
      if (root === builds[0] && !(await js(function (title) { return document.querySelector('dialog[open] h2')?.textContent === title }, title))) throw new Error(`“${title}” did not open`)
    }
    await screen('From your links', async () => { await reset(); await wait(500); await button('Nearby'); await wait(500); await button('Choose'); await opens('From your links') }, [
      ['a place to tick', 'dialog[open] li label'], ['a place to pick', 'dialog[open] li li button'], ['a link', 'dialog[open] li a'], ['back down', 'dialog[open] li', false],
    ])
    await screen('Share steps', async () => { await reset(); await wait(500); await button('Settings'); await wait(700); await button('Share from other apps'); await opens('Share straight to Dekat') }, [
      ['a step', 'dialog[open] li'], ['the copy button', 'dialog[open] li button'], ['back down', 'dialog[open] li', false],
    ])
  },
)
/** Far from the Klang Valley, Discover shows what the directory has around a town. The simulator tells a page no place, so the town is picked, as in Area. */
const away = () => asAnother(
  () => js(function () {
    localStorage.setItem('dekat.area', JSON.stringify({ name: 'George Town', lat: 5.4141, lng: 100.3288 }))
    localStorage.setItem('dekat.tab', '"near"')
    return true
  }),
  () => screen('Discover away', async () => {
    await reset()
    await wait(500)
    await button('Discover')
    // Its part of the directory is fetched and read first. The old version, which is only there to compare with, has none.
    const there = () => js(function () { const e = [...document.querySelectorAll('.sheet-scroll')].findLast((x) => !x.inert); return { rows: e.querySelectorAll('.sheet-body li button').length, town: /George Town/.test(e.innerText) } })
    let now = await there()
    for (let i = 0; i < 60 && !(now.rows > 2 && now.town); i++) { await wait(1000); now = await there() }
    if (root === builds[0] && !(now.rows > 2 && now.town)) throw new Error(`${now.rows} places${now.town ? '' : ', and not a word of the town'}`)
  }, [['the red header', '.board-head h1'], ['a place', '.sheet-body li button'], ['back down', '.sheet-body li button', false]]),
)
async function report(build) {
  // A page that did not answer was either busy or not running, and this tells which, and whether the Mac was.
  const since = (l) => l.map((x) => `at ${Math.round((x.from - opened) / 1000)} s ${x.hidden ?? `for ${Math.round((x.to - x.from) / 1000)} s`}`).join(', ') || 'never'
  console.log(`${build}: the Mac at the end, ${(await busy()).line}`)
  console.log(`${build}: the page stood still ${since([...still, ...(await js(function () { return window.__still }).catch(() => []))])}\n  this test stood still ${since(stood)}\n  pictures ${pictures.join(', ') || 'none'}\n  screens began ${rows.filter((r, i) => r.screen !== rows[i - 1]?.screen).map((r) => `${r.screen} ${r.at ?? '?'} s`).join(', ')}`)
  for (const r of rows) console.log(`${r.ok === null ? '  -  ' : r.ok ? ' ok  ' : 'STUCK'} ${r.screen.padEnd(20)} ${String(r.on).padEnd(22)} moved ${String(r.moved ?? '').padStart(5)} of ${String(r.could ?? '').padStart(5)}  meant ${r.meant ?? ''}  felt ${r.felt ?? ''}  ${r.note ?? ''}`)
  writeFileSync(`${folder}/results.json`, JSON.stringify(rows, null, 1))
  const stuck = rows.filter((r) => r.ok === false).length
  console.log(`${build}${only ? ', in a short try' : ''}: ${rows.filter((r) => r.ok).length} scroll, ${stuck} stuck, ${rows.filter((r) => r.ok === null).length} with nothing to scroll`)
  return stuck === 0 && rows.some((r) => r.ok)
}

let good = false
try {
  // The first build is the one that has to pass. A second is only there to compare with.
  for (const [i, build] of builds.entries()) {
    const ok = await run(build).catch((e) => (console.log(`${build}: ${e.message}`), shot('stopped')).then(() => report(build)).then(() => false, () => false))
    if (!i) good = ok
  }
} finally {
  await looking
  await Promise.race([send('DELETE', at).catch(() => {}), wait(15_000)])
}
// Leaving with process.exit() threw away what a slow Mac had not written yet, the line with the totals among it. So it says how it went, and what still holds it open is closed.
process.exitCode = good ? 0 : 1
server.close()
server.closeAllConnections()
// Should anything else keep it, such as a finger that never came back, it leaves once all that was said is out.
setTimeout(() => process.stdout.write('', () => process.exit()), 10_000).unref()
