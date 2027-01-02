import { distance, type Point } from '../lib/geo'
import { wordsFor } from '../lib/ideas'
import { sameName } from '../lib/match'
import { fold } from '../lib/places'
import type { Candidate } from './backend'
import { findIn, loadDirectory } from './directory'

/** The directory has some places from other states and countries pinned in the Klang Valley by mistake. Their names give them away. */
const ELSEWHERE = /\b(johor|melaka|malacca|perak|ipoh|penang|pulau pinang|pahang|genting|kelantan|terengganu|kedah|perlis|langkawi|sabah|sarawak|negeri sembilan|port dickson|teluk kemang|tioman|taiping|korea|sumatra|pariaman|jakarta|bali|lombok|phuket|patong|singapore|thailand|bangkok|legoland)\b/
/** Listed under a name like the idea's, and not somewhere to do it. */
export const NOT_IT = /\b(production|productions|clinic|klinik|car ?park|ticket counter|perpustakaan|rehab|management|office|sdn|enterprise|supplier|repair|academy of|waxing|spa|condominium|residences?)\b/

/** Known by name, and either far away or badly pinned in the directory. Positions from OpenStreetMap. */
const KNOWN: [RegExp, [name: string, lat: number, lng: number, city: string][]][] = [
  [/beach|pantai/, [['Pantai Bagan Lalang', 2.6061, 101.6876, 'Sepang'], ['Pantai Morib', 2.7541, 101.4408, 'Banting'], ['Pantai Remis', 3.2002, 101.3057, 'Kuala Selangor'], ['Pantai Redang', 3.5028, 101.0941, 'Sekinchan']]],
  [/genting/, [['Genting Highlands', 3.4227, 101.7915, 'Genting Highlands']]],
  [/lego/, [['Legoland Malaysia', 1.4278, 103.6294, 'Johor Bahru']]],
]

/** The middle of each real town, for spotting a "Stadium Selayang" that is pinned in Petaling Jaya. */
let middles: { upto: number; towns: Map<string, Point> } | null = null
function townsOf(d: Awaited<ReturnType<typeof loadDirectory>>) {
  if (middles?.upto === d.rows.length) return middles.towns
  const sums = new Map<string, [n: number, lat: number, lng: number]>()
  for (const r of d.rows) {
    const town = fold(d.towns[parseInt(r[5] || '0', 36)] ?? '')
    const s = sums.get(town) ?? [0, 0, 0]
    sums.set(town, [s[0] + 1, s[1] + 2.6 + parseInt(r[1], 36) / 1e5, s[2] + 101.2 + parseInt(r[2], 36) / 1e5])
  }
  const towns = new Map([...sums].filter(([t, [n]]) => n > 40 && t.length > 4).map(([t, [n, lat, lng]]) => [t, { lat: lat / n, lng: lng / n }]))
  middles = { upto: d.rows.length, towns }
  return towns
}

/** Real places where an idea can be done, the nearest first. */
export async function venuesFor(name: string, near: Point, limit = 5): Promise<Candidate[]> {
  const known = KNOWN.find(([re]) => re.test(fold(name)))?.[1]
  if (known) {
    return known.map(([n, lat, lng, city]) => ({ name: n, lat, lng, city, address: city, area: '', placeId: '', exact: true, category: 'activity' as const }))
      .sort((a, b) => distance(near, a) - distance(near, b))
  }
  const d = await loadDirectory(near)
  const towns = [...townsOf(d)]
  const { words, thing } = wordsFor(name)
  const out: { c: Candidate; m: number }[] = []
  for (const w of words) {
    for (const c of findIn(d, w, near, 14)) {
      const n = ` ${fold(c.name).replace(/[^\p{L}\p{N}]+/gu, ' ')} `
      // "Picnic House Cafe" is not where a picnic is held. "Ikea" is a place already, whatever it is listed as.
      if ((thing && c.category !== 'activity') || ELSEWHERE.test(n) || NOT_IT.test(n)) continue
      if (towns.some(([t, at]) => n.includes(` ${t} `) && distance(at, c) > 12_000)) continue
      out.push({ c, m: distance(near, c) })
    }
  }
  const kept: typeof out = []
  // One line for each place: the shortest name of those that stand together stands for all of them.
  for (const o of out.sort((a, b) => a.c.name.length - b.c.name.length)) {
    const twin = (k: { c: Candidate }) => distance(k.c, o.c) < 60 || (distance(k.c, o.c) < 3_000 && (sameName(k.c.name, o.c.name) || fold(o.c.name).includes(fold(k.c.name)))) || (/\S \S/.test(k.c.name) && distance(k.c, o.c) < 15_000 && fold(o.c.name).startsWith(`${fold(k.c.name)} `))
    if (!kept.some(twin)) kept.push(o)
  }
  return kept.sort((a, b) => a.m - b.m).slice(0, limit).map((o) => o.c)
}
