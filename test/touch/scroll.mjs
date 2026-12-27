/** node test/touch/scroll.mjs 390x844[@125] group[,group]: the scrolling checks on every screen of a group. */
import { writeFileSync } from 'node:fs'
import { audit, chromium, fakeSheet, open, OUT, serve, values } from './lib.mjs'
import { GROUPS } from './screens.mjs'
const [size = '390x844', which = 'list', only] = process.argv.slice(2)
const [, w, h, font = 100] = size.match(/^(\d+)x(\d+)(?:@(\d+))?$/).map(Number)
const H = values[0], col = (n) => H.indexOf(n), rows = values.slice(1)
const pick = (f) => String(rows.find((r, i) => f(r, i))[1])
const names = {
  photo: pick((r, i) => i % 3 === 0 && r[col('lat')] !== '' && r[col('visited')] !== true && r[col('notes')] === '' && i > 6),
  plain: pick((r, i) => i % 3 === 1 && r[col('lat')] !== '' && r[col('visited')] !== true && String(r[col('source_link')]).includes('tiktok')),
  nopin: pick((r) => r[col('lat')] === '' && r[col('visited')] !== true), been: pick((r) => r[col('visited')] === true && r[col('review')] !== '' && r[col('visited_at')] !== ''),
}
const server = await serve(), browser = await chromium.launch(), all = []
const jobs = which.split(',').flatMap((g) => Object.entries(GROUPS[g]).filter(([n]) => !only || n === only).map(([n, go]) => ({ g, n, go })))
async function work() {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const sheet = (j.g === 'sheet' || j.g === 'friends') ? fakeSheet() : undefined
    const o = await open(browser, server.url, { w, h, font: font || 100, load: j.g === 'first' ? '' : (j.g === 'sheet' || j.g === 'friends') ? 'sheet' : 'file', sheet, seed: { swiped: true, reach: 'any' } })
    o.names = names
    let r
    try { await j.go(o); await o.page.screenshot({ path: `${OUT}/${size}-${j.n.replace(/\W+/g, '-')}.png` }); r = await audit(o, j.n) } catch (e) { r = { name: j.n, broke: String(e.message).slice(0, 400) }; await o.page.screenshot({ path: `${OUT}/${size}-${j.n.replace(/\W+/g, '-')}-broke.png` }) }
    r.at = size; r.errors = o.errors
    all.push(r)
    await o.ctx.close()
  }
}
await Promise.all([work(), work(), work()])
await browser.close(); server.close()
writeFileSync(`${OUT}/scroll-${size}-${which}.json`, JSON.stringify(all, null, 1))
for (const r of all) console.log(`${size} ${r.name}: ${r.broke ? `BROKE ${r.broke}` : `${r.scrolls ? `scrolls ${r.max}` : 'fits'}${r.dead.length ? ' FAIL ' + r.dead.join('; ') : ' ok'}`}${r.covered?.length ? ' | COVERED ' + r.covered.join('; ') : ''}${r.small?.length ? ' | SMALL ' + r.small.join('; ') : ''}${r.cut?.length ? ' | CUT ' + r.cut.join('; ') : ''}${r.notes?.length ? ' | NOTE ' + r.notes.join('; ') : ''}${r.errors.length ? ' | ERR ' + r.errors.join('; ') : ''}`)
