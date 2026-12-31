// steps.cjs : the screen that tells an iPhone owner how to share straight to Dekat, on four sizes. OUT for pictures can be set.
const { chromium, devices } = require('playwright'), S = __dirname + '/', OUT = process.env.OUT
let bad = 0
const ok = (n, x) => { if (!x) bad++; console.log(x ? '  ok ' : 'FAIL ', n) }
async function look(b, name, shape, scheme) {
  const at = `http://localhost:4174/s/steps${name}`
  await fetch(at + '/reset')
  const { defaultBrowserType, ...phone } = devices['iPhone 14']
  const c = await b.newContext({ ...phone, deviceScaleFactor: 1, ...shape, colorScheme: scheme, serviceWorkers: 'block', reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] })
  c.setDefaultTimeout(9000)
  await require(S + 'roads.cjs')(c)
  await c.route('https://script.google.com/**', async (r) => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: await fetch(at, { method: 'POST', body: r.request().postData() }).then((x) => x.text()) }).catch(() => {}))
  await c.addInitScript(() => localStorage.setItem('dekat.connection', JSON.stringify({ url: 'https://script.google.com/macros/s/ONE/exec', key: 'k'.repeat(64) })))
  const p = await c.newPage(), errs = []
  p.on('pageerror', (e) => errs.push(String(e)))
  await p.goto('http://localhost:4173/')
  await p.getByRole('button', { name: 'Settings' }).click()
  await p.getByRole('button', { name: 'Share from other apps to Dekat' }).click()
  const sheet = p.getByRole('dialog', { name: 'Share straight to Dekat' })
  await sheet.getByRole('button', { name: 'Copy my address' }).click()
  ok(`${name}: the address is copied, and ends where the link goes`, /\/exec\?drop=\w+&link=$/.test(await p.evaluate(() => navigator.clipboard.readText())))
  ok(`${name}: six steps, and one action`, (await sheet.locator('ol > li').count()) === 6 && !(await sheet.getByText('URL Encode', { exact: true }).isVisible()))
  if (OUT) await p.screenshot({ path: `${OUT}/steps-${name}.png` })
  const more = sheet.getByText('If a link does not arrive, or you want a message')
  await more.click()
  ok(`${name}: the longer way opens`, await sheet.getByText('URL Encode', { exact: true }).isVisible())
  ok(`${name}: easy to hit`, (await more.boundingBox()).height >= 44)
  ok(`${name}: nothing sticks out`, await sheet.evaluate((d) => [d, ...d.querySelectorAll('*')].every((e) => getComputedStyle(e).overflowY !== 'auto' || e.scrollWidth <= e.clientWidth + 1)))
  if (OUT) { await sheet.getByRole('button', { name: 'Make a new address' }).scrollIntoViewIfNeeded(); await p.screenshot({ path: `${OUT}/steps-${name}-more.png` }) }
  ok(`${name}: no errors`, !errs.length)
  if (errs.length) console.log(errs.slice(0, 3))
  await c.close()
}
;(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  try {
    // Two at a time: with more, a page may answer too late.
    await Promise.all([look(b, 'phone', {}, 'light'), look(b, 'dark', {}, 'dark')])
    await Promise.all([look(b, 'small', { viewport: { width: 320, height: 568 } }, 'light'), look(b, 'laptop', { viewport: { width: 1280, height: 800 }, isMobile: false }, 'light')])
  } finally { await b.close() }
  process.exit(bad ? 1 : 0)
})().catch((e) => { console.log('FAIL  stopped', String(e).slice(0, 500)); process.exit(1) })
