/**
 * Makes public/places/hours.txt and the files in public/places/hours: opening hours that OpenStreetMap knows in Malaysia.
 * Free, needs no key. hours.txt has the Klang Valley. The rest is a file for each square of one degree, like the directory in
 * public/places/my. The app fetches those that a place is in, and src/data/hourSquares.ts tells it which there are.
 *
 *   node scripts/hours.mjs                  asks Overpass, a program that answers questions about OpenStreetMap
 *   node scripts/hours.mjs my.osm.pbf       reads a piece of OpenStreetMap that is on this computer. Needs osmium-tool
 *   node scripts/hours.mjs answer.json      reads an answer from Overpass that was saved
 *
 * Where Overpass cannot be reached, the whole planet is at Amazon for everybody, and Malaysia can be cut out of it while it
 * goes by. That is 97 GB in about a quarter of an hour, and nothing of it is kept but the piece:
 *
 *   curl -sf https://osm-pds.s3.amazonaws.com/planet-latest.osm.pbf | osmium extract -b 99.5,0.8,119.4,7.5 -s simple - -F pbf -o my.osm.pbf
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLACES = fileURLToPath(new URL('../public/places/', import.meta.url))
const ASK = '[out:json][timeout:300];area["ISO3166-1"="MY"][admin_level=2]->.my;nwr["opening_hours"]["name"](area.my);out center tags;'

/** { lat, lon, tags } for everything with a name and hours, whichever way it comes. */
async function read(file) {
  const places = ({ elements }) => elements.map((e) => ({ lat: (e.center ?? e).lat, lon: (e.center ?? e).lon, tags: e.tags }))
  if (!file) {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: ASK }) })
    if (!r.ok) throw new Error(`Overpass answered ${r.status}`)
    return places(await r.json())
  }
  if (!file.endsWith('.pbf')) return places(JSON.parse(readFileSync(file, 'utf8')))
  const tmp = mkdtempSync(join(tmpdir(), 'hours-'))
  const osmium = (...args) => execFileSync('osmium', args, { stdio: ['ignore', 'ignore', 'inherit'] })
  const shapes = (from, ...more) => {
    osmium('export', from, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '-O', '-o', join(tmp, 'out'), ...more)
    return readFileSync(join(tmp, 'out'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  }
  try {
    // It also says 1 when a part of what belongs to it lies outside the piece. What counts is which states come out.
    try { osmium('getid', '-r', file, 'r2108121', '-o', join(tmp, 'my.osm.pbf')) } catch (e) { if (e.status !== 1) throw e }
    const states = shapes(join(tmp, 'my.osm.pbf'), '--geometry-types=polygon').filter((s) => s.properties.boundary === 'administrative' && s.properties.admin_level === '4')
    if (states.length < 14) throw new Error('The borders of the states are not in this file')
    const inside = inMalaysia(states.flatMap((s) => s.geometry.coordinates))
    osmium('tags-filter', file, 'nwr/opening_hours', '-o', join(tmp, 'hours.osm.pbf'))
    return shapes(join(tmp, 'hours.osm.pbf')).map(({ geometry: { type, coordinates }, properties }) => {
      // The middle of its box, which is what Overpass calls the centre.
      const at = type === 'Point' ? [coordinates] : coordinates.flat(type === 'LineString' ? 0 : type === 'MultiPolygon' ? 2 : 1)
      const mid = (i) => (Math.min(...at.map((c) => c[i])) + Math.max(...at.map((c) => c[i]))) / 2
      return { lat: mid(1), lon: mid(0), tags: properties }
    }).filter((p) => inside(p.lat, p.lon))
  } finally {
    rmSync(tmp, { recursive: true })
  }
}

/** Parts of four other countries are in that piece. `shapes` are the states, each a list of rings. */
function inMalaysia(shapes) {
  const boxes = shapes.map(([ring]) => [0, 1].map((i) => [Math.min(...ring.map((c) => c[i])), Math.max(...ring.map((c) => c[i]))]))
  const crosses = (ring, lat, lon) => ring.reduce((n, [x, y], i) => {
    const [u, v] = ring[(i || ring.length) - 1]
    return n + (y > lat !== v > lat && lon < ((u - x) * (lat - y)) / (v - y) + x ? 1 : 0)
  }, 0)
  // Sabah's border at sea runs out of the piece, so there a place counts when it is near one in Malaysia's own directory.
  const cell = (lat, lon) => `${Math.floor(lat * 100)},${Math.floor(lon * 100)}`
  const cells = new Set()
  for (const f of readdirSync(join(PLACES, 'my')).filter((f) => /-11[5-9]\.txt$/.test(f))) {
    for (const line of readFileSync(join(PLACES, 'my', f), 'utf8').split('\n').slice(1)) {
      const [, lat, lon] = line.split('\t')
      cells.add(cell(2.6 + parseInt(lat, 36) / 1e5, 101.2 + parseInt(lon, 36) / 1e5))
    }
  }
  const sabah = (lat, lon) => lat > 4 && lon > 115.37 && [-0.01, 0, 0.01].some((y) => [-0.01, 0, 0.01].some((x) => cells.has(cell(lat + y, lon + x))))
  return (lat, lon) => sabah(lat, lon) || shapes.some((rings, i) => {
    const [[w, e], [s, n]] = boxes[i]
    return lon >= w && lon <= e && lat >= s && lat <= n && rings.reduce((t, ring) => t + crosses(ring, lat, lon), 0) % 2 === 1
  })
}

/** Nobody goes out to these. */
const DULL = /clinic|doctors|dentist|hospital|pharmacy|bank|atm|fuel|post_office|police|school|kindergarten|parking|car_wash|veterinary|bureau|courier|office|telecommunication|mobile_phone|car_repair|car|motorcycle|optician|laundry|convenience|estate_agent/
const n36 = (n) => Math.round(n).toString(36)
const seen = new Set()
const files = new Map()
let all = 0
/** As in src/data/hours.ts. */
const fileOf = (lat, lon) => (lat > 2.6 && lat < 3.5 && lon > 101.2 && lon < 102 ? 'hours' : `${Math.floor(lat)}-${Math.floor(lon)}`)
for (const { lat, lon, tags: t } of await read(process.argv[2])) {
  if (lat === undefined || !t.name || !t.opening_hours || DULL.test(`${t.amenity ?? ''} ${t.shop ?? ''} ${t.office ?? ''} ${t.healthcare ?? ''}`)) continue
  const hours = t.opening_hours.replace(/\s+/g, ' ').trim()
  const name = t.name.replace(/\s+/g, ' ').trim()
  if (t.route || /→/.test(name) || hours.length > 120 || /["\[]/.test(hours)) continue
  // A mall's own hours are not those of the shops in it, so it only answers to its own name.
  const mall = t.shop === 'mall' ? 'm' : ''
  // West and south of the corner of the Klang Valley the numbers are negative.
  const line = [name, n36((lat - 2.6) * 1e5), n36((lon - 101.2) * 1e5), hours.replace(/^(?:Mo-Su|Su-Sa) (?=\d)/, ''), mall].join('\t').replace(/\t$/, '')
  if (seen.has(line)) continue
  seen.add(line)
  const file = fileOf(lat, lon)
  files.set(file, [...(files.get(file) ?? []), line])
  all++
}
if (all < 8000) throw new Error(`Only ${all} places. The old files stay.`)
rmSync(join(PLACES, 'hours'), { recursive: true, force: true })
mkdirSync(join(PLACES, 'hours'))
for (const [file, lines] of [...files].sort()) {
  lines.sort((a, b) => a.localeCompare(b, 'en'))
  const text = `${lines.join('\n')}\n`
  writeFileSync(join(PLACES, file === 'hours' ? 'hours.txt' : `hours/${file}.txt`), text)
  console.log(file.padEnd(7), String(lines.length).padStart(5), 'places', String(Math.ceil(Buffer.byteLength(text) / 1024)).padStart(4), 'KB')
}
const squares = [...files.keys()].filter((f) => f !== 'hours').sort()
writeFileSync(fileURLToPath(new URL('../src/data/hourSquares.ts', import.meta.url)), `/** The squares of one degree that public/places/hours has a file for. Written by scripts/hours.mjs. */\nexport const HOUR_SQUARES = new Set('${squares.join(' ')}'.split(' '))\n`)
console.log(all, 'places with hours')
