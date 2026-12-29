// NODE_PATH=$(npm root -g) node test/iphone/rehearse.cjs [folder with a build]
// Runs scroll.mjs without a Mac: a stand-in for Appium passes its finger on to Chromium, at the size of an iPhone. It shows mistakes in the check itself
// before a run on GitHub is spent on them. It says nothing about Safari, which scrolls differently: only the real check does.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path')
const { spawn } = require('child_process')
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rehearse-'))
  fs.writeFileSync(path.join(dir, 'xcrun'), '#!/bin/bash\n[ "$2" = openurl ] && curl -s --get --data-urlencode "u=$4" http://127.0.0.1:4723/open > /dev/null\nexit 0\n', { mode: 0o755 })
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  // The app shows an iPhone other steps for its share menu than it shows the rest, so it is told that this is one.
  const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'
  const c = await b.newContext({ userAgent, viewport: { width: 393, height: 660 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', timezoneId: 'Asia/Kuala_Lumpur' })
  const p = await c.newPage(), cdp = await c.newCDPSession(p)
  p.on('pageerror', (e) => console.log('PAGE', String(e).slice(0, 200)))
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
  async function act(steps) {
    let x = 0, y = 0, on = false
    for (const a of steps) {
      if (a.type === 'pause') await wait(a.duration)
      else if (a.type === 'pointerDown') { on = true; await touch('touchStart', x, y) }
      else if (a.type === 'pointerUp') { on = false; await touch('touchEnd') }
      else {
        for (let i = 1; on && i <= 12; i++) { await touch('touchMove', x + ((a.x - x) * i) / 12, y + ((a.y - y) * i) / 12); await wait((a.duration || 0) / 12) }
        x = a.x
        y = a.y
      }
    }
  }
  http.createServer((q, r) => {
    let text = ''
    q.on('data', (d) => (text += d)).on('end', async () => {
      const u = new URL(q.url, 'http://x')
      let value = null
      try {
        if (u.pathname === '/open') await p.goto(u.searchParams.get('u'), { waitUntil: 'commit' })
        else if (u.pathname.endsWith('/actions')) await act(JSON.parse(text).actions[0].actions)
        else if (q.method === 'POST') value = { sessionId: 's', capabilities: { deviceName: 'a stand-in for an', platformVersion: '0' } }
      } catch (e) { console.log('STAND-IN', String(e).slice(0, 200)) }
      r.end(JSON.stringify({ value }))
    })
  }).listen(4723, '127.0.0.1', () => {
    const run = spawn(process.execPath, [path.join(__dirname, 'scroll.mjs'), process.argv[2] ?? 'dist'], { stdio: 'inherit', env: { ...process.env, UDID: 'x', SHOTS: path.join(dir, 'shots'), PATH: `${dir}:${process.env.PATH}` } })
    run.on('exit', async (code) => { await b.close(); process.exit(code) })
  })
})()
