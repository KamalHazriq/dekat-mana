/** Draws the app icons. Run with: node scripts/icons.cjs (needs Playwright). */
const { chromium } = require('playwright')
const out = require('node:path').join(__dirname, '../public/icons/')
const art = (pad, frame) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style="display:block;width:100vw;height:100vh">
<rect width="512" height="512" fill="#0b4a9e"/>
${frame ? '<rect x="34" y="34" width="444" height="444" rx="70" fill="none" stroke="#fff" stroke-width="16"/>' : ''}
<g transform="translate(256 256) scale(${pad}) rotate(45)"><path d="M0-168 -128-28h74V168h108V-28h74z" fill="#fff"/></g></svg>`
;(async () => {
  const b = await chromium.launch()
  for (const [name, size, pad, frame] of [
    ['icon-192', 192, 0.86, true], ['icon-512', 512, 0.86, true],
    ['icon-512-maskable', 512, 0.78, false], ['apple-touch-icon-180', 180, 0.98, false],
  ]) {
    const p = await b.newPage({ viewport: { width: size, height: size } })
    await p.setContent(`<body style="margin:0">${art(pad, frame)}`)
    await p.screenshot({ path: `${out}${name}.png` })
  }
  await b.close()
})()
