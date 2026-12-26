/** Draws the app icons. Run with: node scripts/icons.cjs (needs Playwright). */
const { chromium } = require('playwright')
const out = require('node:path').join(__dirname, '../public/icons/')
/** The yellow tag that marks the chosen place on the map, on the red of the menu board. */
const TAG = 'M10.5 2.5h19a7 7 0 0 1 7 7v10.8a7 7 0 0 1-2.1 5L22.1 37a3 3 0 0 1-4.2 0L5.6 25.3a7 7 0 0 1-2.1-5V9.5a7 7 0 0 1 7-7Z'
const art = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" style="display:block;width:100vw;height:100vh">
<rect width="512" height="512" fill="#80161f"/>
<g transform="translate(256 256) scale(${size}) translate(-20 -19.75)"><path d="${TAG}" fill="#ffc72c"/><path d="M20 9a6.8 6.8 0 1 1 0 13.6a6.8 6.8 0 1 1 0-13.6Z" fill="#80161f"/></g></svg>`
;(async () => {
  const b = await chromium.launch()
  for (const [name, size, scale] of [
    ['icon-192', 192, 9], ['icon-512', 512, 9],
    ['icon-512-maskable', 512, 7.4], ['apple-touch-icon-180', 180, 9],
  ]) {
    const p = await b.newPage({ viewport: { width: size, height: size } })
    await p.setContent(`<body style="margin:0">${art(scale)}`)
    await p.screenshot({ path: `${out}${name}.png` })
  }
  await b.close()
})()
