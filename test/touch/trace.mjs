/** What the panel does while a finger moves it, and after it lets go. */
import { chromium, open, serve, values, wait } from './lib.mjs'
import { GROUPS } from './screens.mjs'
const server = await serve(), browser = await chromium.launch()
const names = { plain: 'Contoh', photo: '', been: '' }
const [w, h] = (process.argv[2] ?? '390x844').split('x').map(Number)
const info = (p) => p.evaluate(() => { const r = [...document.querySelectorAll('.sheet-scroll')].filter((e) => !e.inert).pop(); return { at: Math.round(r.scrollTop), max: r.scrollHeight - r.clientHeight, view: r.clientHeight, stops: [...r.querySelectorAll('.sheet-stop')].map((s) => Math.round(s.offsetTop)), body: r.querySelector('.sheet-body').offsetTop } })
for (const kind of ['list', 'photo', 'plain']) for (const hold of [90, 0]) {
  const o = await open(browser, server.url, { w, h })
  if (kind !== 'list') {
    const H = values[0], c = (n) => H.indexOf(n)
    const row = values.slice(1).find((r, i) => (kind === 'photo' ? i % 3 === 0 : i % 3 === 1) && i > 6 && r[c('lat')] !== '' && r[c('visited')] !== true)
    await GROUPS.place['place photo']({ ...o, names: { photo: String(row[1]) } })
  }
  const line = []
  console.log(`${w}x${h}`, kind, 'hold', hold, JSON.stringify(await info(o.page)))
  for (const d of [-40, -80, -140, -200, -260, -320, 40, 80, 140, 200]) {
    const a = await info(o.page)
    await o.swipe(20, d < 0 ? h - 130 : h - 330, 0, d, { hold, end: false }); await wait(60)
    const mid = await info(o.page); await o.send('touchEnd'); await wait(1400)
    line.push(`${d}: ${a.at}>${mid.at}>${(await info(o.page)).at}`)
  }
  console.log('   ', line.join(' | '))
  await o.ctx.close()
}
await browser.close(); server.close()
