/**
 * Makes public/places/hours.txt: opening hours that OpenStreetMap knows around
 * Kuala Lumpur. Free, needs no key.
 *
 *   node scripts/hours.mjs [a saved answer from Overpass]
 */
import { readFileSync, writeFileSync } from 'node:fs'

const ASK = '[out:json][timeout:90];nwr["opening_hours"]["name"](2.6,101.2,3.5,102.0);out center tags;'
const answer = process.argv[2]
  ? JSON.parse(readFileSync(process.argv[2], 'utf8'))
  : await (await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: ASK }) })).json()

/** Nobody goes out to these. */
const DULL = /clinic|doctors|dentist|hospital|pharmacy|bank|atm|fuel|post_office|police|school|kindergarten|parking|car_wash|veterinary|bureau|courier|office|telecommunication|mobile_phone|car_repair|car|motorcycle|optician|laundry|convenience|estate_agent/
const n36 = (n) => Math.round(n).toString(36)
const seen = new Set()
const lines = []
for (const e of answer.elements) {
  const at = e.center ?? e
  const t = e.tags
  if (at.lat === undefined || DULL.test(`${t.amenity ?? ''} ${t.shop ?? ''} ${t.office ?? ''} ${t.healthcare ?? ''}`)) continue
  const hours = t.opening_hours.replace(/\s+/g, ' ').trim()
  const name = t.name.replace(/\s+/g, ' ').trim()
  if (t.route || /→/.test(name) || hours.length > 120 || /["\[]/.test(hours)) continue
  // A mall's own hours are not those of the shops in it, so it only answers to its own name.
  const mall = t.shop === 'mall' ? 'm' : ''
  const line = [name, n36((at.lat - 2.6) * 1e5), n36((at.lon - 101.2) * 1e5), hours.replace(/^(?:Mo-Su|Su-Sa) (?=\d)/, ''), mall].join('\t').replace(/\t$/, '')
  if (!seen.has(line)) lines.push(line)
  seen.add(line)
}
lines.sort((a, b) => a.localeCompare(b, 'en'))
writeFileSync(new URL('../public/places/hours.txt', import.meta.url), `${lines.join('\n')}\n`)
console.log(`${lines.length} places with hours`)
