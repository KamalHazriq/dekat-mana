import { areaAt, inArea } from '../lib/areas'
import { distance, type Point } from '../lib/geo'
import { wordsFor } from '../lib/ideas'
import { sameName } from '../lib/match'
import { fold } from '../lib/places'
import type { Candidate } from './backend'
import { findIn, loadDirectory } from './directory'

/** The directory has some places from other states and countries pinned in the wrong one by mistake. Their names give them away. */
const ELSEWHERE = /\b(johor|melaka|malacca|perak|ipoh|penang|pulau pinang|pahang|genting|kelantan|terengganu|kedah|perlis|langkawi|sabah|sarawak|negeri sembilan|port dickson|teluk kemang|tioman|taiping|korea|sumatra|pariaman|jakarta|bali|lombok|phuket|patong|singapore|thailand|bangkok|legoland)\b/
/** Listed under a name like the idea's, and not somewhere to do it. */
export const NOT_IT = /\b(production|productions|clinic|klinik|car ?park|ticket counter|perpustakaan|rehab|management|office|sdn|enterprise|supplier|repair|academy of|waxing|spa|condominium|residences?)\b/

/** Whether a name says that it is somewhere else than where it is pinned. In Johor a "Zoo Johor" is at home. */
function strayed(name: string, at: Point): boolean {
  const said = name.match(ELSEWHERE)?.[1]
  const area = said && areaAt(said.split(' '), 0)?.area
  return Boolean(said) && !(area && [area, ...(area.also ?? [])].some((a) => inArea(at, a)))
}

/** Further than this is not an outing. */
const OUTING = 120_000
/** Known by name, and either far away or badly pinned in the directory. Positions from OpenStreetMap, and for the beaches outside Selangor the middle of the directory's own lines. */
const KNOWN: [RegExp, [name: string, lat: number, lng: number, city: string][]][] = [
  [/beach|pantai/, [
    ['Pantai Bagan Lalang', 2.6061, 101.6876, 'Sepang'], ['Pantai Morib', 2.7541, 101.4408, 'Banting'], ['Pantai Remis', 3.2002, 101.3057, 'Kuala Selangor'], ['Pantai Redang', 3.5028, 101.0941, 'Sekinchan'],
    ['Pantai Teluk Kemang', 2.4592, 101.8562, 'Port Dickson'], ['Pantai Tanjung Bidara', 2.3043, 102.0831, 'Masjid Tanah'], ['Pantai Puteri', 2.2352, 102.1468, 'Melaka'], ['Pantai Klebang', 2.2173, 102.1968, 'Melaka'],
    ['Pantai Desaru', 1.5607, 104.2535, 'Desaru'], ['Pantai Tanjung Balau', 1.6049, 104.2566, 'Desaru'], ['Pantai Air Papan', 2.5092, 103.8327, 'Mersing'],
    ['Pantai Pasir Bogak', 4.2118, 100.5718, 'Pangkor'], ['Pantai Teluk Cempedak', 3.8128, 103.3713, 'Kuantan'], ['Pantai Batu Hitam', 3.887, 103.3659, 'Kuantan'], ['Pantai Balok', 3.9526, 103.3739, 'Kuantan'], ['Pantai Cherating', 4.1266, 103.3954, 'Cherating'],
    ['Pantai Kemasik', 4.4161, 103.4548, 'Kemaman'], ['Pantai Rantau Abang', 4.8693, 103.3924, 'Dungun'], ['Pantai Batu Buruk', 5.3202, 103.1542, 'Kuala Terengganu'], ['Pantai Teluk Ketapang', 5.3822, 103.1161, 'Kuala Nerus'],
    ['Pantai Tok Bali', 5.8988, 102.4815, 'Pasir Puteh'], ['Pantai Irama', 6.0645, 102.3999, 'Bachok'], ['Pantai Cahaya Bulan', 6.186, 102.2737, 'Kota Bharu'],
    ['Pantai Batu Ferringhi', 5.4723, 100.248, 'Penang'], ['Pantai Merdeka', 5.6658, 100.3681, 'Sungai Petani'], ['Pantai Cenang', 6.2924, 99.7291, 'Langkawi'], ['Pantai Tengah', 6.2812, 99.7305, 'Langkawi'], ['Pantai Tanjung Rhu', 6.451, 99.8202, 'Langkawi'],
    ['Pantai Damai', 1.7499, 110.3144, 'Kuching'], ['Pantai Pandan', 1.7631, 109.8652, 'Lundu'], ['Pantai Luak', 4.3193, 113.9731, 'Miri'], ['Pantai Tanjung Batu', 3.1948, 113.0462, 'Bintulu'],
    ['Pantai Tanjung Aru', 5.9528, 116.0547, 'Kota Kinabalu'],
  ]],
  [/genting/, [['Genting Highlands', 3.4227, 101.7915, 'Genting Highlands']]],
  [/lego/, [['Legoland Malaysia', 1.4278, 103.6294, 'Johor Bahru']]],
]
/** The South China Sea is between. */
const sameSide = (a: Point, b: Point) => a.lng < 107 === b.lng < 107

/** The middles of the real towns, for spotting a "Stadium Selayang" that is pinned in Petaling Jaya. Two towns can have one name. */
function townsOf(d: Awaited<ReturnType<typeof loadDirectory>>): Map<string, Point[]> {
  const towns = new Map<string, Point[]>()
  d.tally.forEach((s, k) => {
    const town = d.called[k].trim()
    if (s.n > 40 && town.length > 4) towns.set(town, [...(towns.get(town) ?? []), { lat: s.lat / s.n, lng: s.lng / s.n }])
  })
  return towns
}

/** Real places where an idea can be done, the nearest first. */
export async function venuesFor(name: string, near: Point, limit = 5): Promise<Candidate[]> {
  const known = (KNOWN.find(([re]) => re.test(fold(name)))?.[1] ?? [])
    .map(([n, lat, lng, city]) => ({ name: n, lat, lng, city, address: city, area: '', placeId: '', exact: true, category: 'activity' as const }))
    .filter((c) => sameSide(near, c)).sort((a, b) => distance(near, a) - distance(near, b)).slice(0, limit)
  const close = known.filter((c) => distance(near, c) < OUTING)
  // One of a kind is worth a long way. Of beaches there is one in every state, and where none of these is near the directory may have it.
  if (close.length || known.length === 1) return close.length ? close : known
  const d = await loadDirectory(near)
  const towns = [...townsOf(d)]
  const { words, thing } = wordsFor(name)
  const out: { c: Candidate; m: number }[] = []
  for (const w of words) {
    for (const c of findIn(d, w, near, 14)) {
      const n = ` ${fold(c.name).replace(/[^\p{L}\p{N}]+/gu, ' ')} `
      // "Picnic House Cafe" is not where a picnic is held. "Ikea" is a place already, whatever it is listed as.
      if ((thing && c.category !== 'activity') || strayed(n, c) || NOT_IT.test(n)) continue
      if (towns.some(([t, at]) => n.includes(` ${t} `) && at.every((a) => distance(a, c) > 12_000))) continue
      const m = distance(near, c)
      if (m < OUTING) out.push({ c, m })
    }
  }
  const kept: typeof out = []
  // One line for each place: the shortest name of those that stand together stands for all of them.
  for (const o of out.sort((a, b) => a.c.name.length - b.c.name.length)) {
    const twin = (k: { c: Candidate }) => distance(k.c, o.c) < 60 || (distance(k.c, o.c) < 3_000 && (sameName(k.c.name, o.c.name) || fold(o.c.name).includes(fold(k.c.name)))) || (/\S \S/.test(k.c.name) && distance(k.c, o.c) < 15_000 && fold(o.c.name).startsWith(`${fold(k.c.name)} `))
    if (!kept.some(twin)) kept.push(o)
  }
  return kept.length ? kept.sort((a, b) => a.m - b.m).slice(0, limit).map((o) => o.c) : known
}
