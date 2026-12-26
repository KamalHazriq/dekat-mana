/** Draws the app icons. Run with: node scripts/icons.cjs (needs Playwright). */
const { chromium } = require('playwright')
const out = require('node:path').join(__dirname, '../public/icons/')
/** One kopitiam floor tile, with the dot that marks you on the map at its centre. */
const PETAL = 'M0 0Q20 0 20 20Q0 20 0 0ZM40 0Q40 20 20 20Q20 0 40 0ZM0 40Q0 20 20 20Q20 40 0 40ZM40 40Q20 40 20 20Q40 20 40 40Z'
const art = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style="display:block;width:100vw;height:100vh">
<rect width="512" height="512" fill="#0b6b4f"/>
<g transform="translate(256 256) scale(${size}) translate(-20 -20)"><path d="${PETAL}" fill="#fbe7c6"/><circle cx="20" cy="20" r="7.6" fill="#fff"/><circle cx="20" cy="20" r="5.4" fill="#1a73e8"/></g></svg>`
;(async () => {
  const b = await chromium.launch()
  for (const [name, size, scale] of [
    ['icon-192', 192, 9.6], ['icon-512', 512, 9.6],
    ['icon-512-maskable', 512, 7.8], ['apple-touch-icon-180', 180, 9.4],
  ]) {
    const p = await b.newPage({ viewport: { width: size, height: size } })
    await p.setContent(`<body style="margin:0">${art(scale)}`)
    await p.screenshot({ path: `${out}${name}.png` })
  }
  await b.close()
})()
