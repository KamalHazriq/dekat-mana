import { distance, type Point } from '../lib/geo'
import { sameName } from '../lib/match'
import { fold } from '../lib/places'
import { breather, lineAt, linesAround, loadDirectory } from './directory'
import { fromCandidate, type Find, type Look, type Topic } from './finds'
import { NOT_IT } from './ideas'

/** A hand-picked list is for the people around it. Further than this from its middle it is another trip. */
export const ROUND = 70_000

/** The hand-picked list of a topic that is for where somebody is, or undefined. With no position the first one is taken. */
export function starterFor(looks: Look[], topic: Topic, here: Point | null): Look | undefined {
  const all = looks.filter((l) => l.topic === topic)
  if (!here) return all[0]
  const by = all.flatMap((l) => (l.middle ? [{ l, m: distance(here, l.middle) }] : [])).sort((a, b) => a.m - b.m)[0]
  return by && by.m <= ROUND ? by.l : undefined
}

/** A name without its branch, to tell a chain by. */
const chainOf = (name: string) => fold(name).split(/\s+[-–|]\s+|\s*[,(@|]/)[0].replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Chains by their own name, because "KFC Raub 2" and "McDonald's Plaza Merdeka" do not look like the same shop three times. */
const CHAIN = /^(?:mc ?donald|kfc|domino|pizza hut|burger king|subway|starbucks|tealive|zus coffee|secret recipe|sushi king|sushi zanmai|empire sushi|a ?& ?w|marrybrown|boost juice|mixue|old ?town white|gloria jean|the coffee bean|coffee bean|dunkin|big apple donut|llao ?llao|baskin|chagee|bawangchaji|hwc coffee|tiger sugar|kenny rogers|nando|texas chicken|4 ?fingers|ayam gepuk pak gembus|richiamo|gigi coffee|bask bear|chatime|daboba|inside scoop|shihlin|hometown hainan|7.eleven|family ?mart|99 speedmart)/

/** Nobody goes out to these, whatever they are listed under: shops for other things, offices, schools, places to pray, and canteens. */
const NO_OUTING = /\b(?:ballroom|boutique|butik|book ?shop|books|stationery|toys?|property|properties|hartanah|kedai emas|jewel(?:lery|ry)|hardware|supply|supplies|mart|mini ?market|pasaraya|supermarket|hypermarket|pharmacy|farmasi|saloon?|hair|beauty|barber|nail|laundry|dobi|tailor|printing|phone|telco|sekolah|schools?|kolej|colleges?|universit[iy]|akademi|academy|institut[e]?|tuition|tadika|kindergarten|hospital|jabatan|pejabat|offices?|department of|majlis perbandaran|security|insurance|takaful|bank|surau|canteen|kantin|kafetaria|parking|basement|lot \d+|conference|meeting room|nirvana|cemetery|perkuburan|persatuan|association|(?<!^)hq|headquarters?|branch|cawangan|industrial|perindustrian|sephora|celcom|maxis|learning|event|depoh|warehouse|kilang|factory)\b/
/** For something to do there is more that is listed and is not it: halls for hire, places to sleep, massage, and a town or a housing estate itself. */
const NOT_TO_DO = /\b(?:ballrooms?|banquets?|dewan|hall|hotels?|resorts?|suites?|homestay|hostel|inn|residen\w*|citadines|apartments?|reflexology|refleksolog[iy]|massage|urut|medi ?spa|wellness|foot|wisma|menara|librar(?:y|ies)|library|travel|tours?|agency|media|digital|events? (?:planner|management)|serbaguna|ramadh?an|simpang|town|pekan)\b|^bandar\b/
/** "Taman Melati" is where people live, and "Taman Tasik" and "Taman Botani" are parks. */
const GARDEN = /\b(?:tasik|bunga|botani|botanical|negara|rekreasi|awam|lagenda|burung|rama|buaya|tema|air|hutan|eko|eco|laut|alam|warisan|budaya|orkid|haiwan|zoo|park|playground|permainan|bandaran|diraja|istana)\b/
/** These are worth a trip, whatever else is in their name: "Toy Museum", "Galeri Bank Negara". */
const SIGHT = /\b(?:museums?|muzium|gallery|galeri|theme park|taman tema|waterfalls?|air terjun|zoo|aquarium|akuarium)\b/
/** A canteen beside a place to pray is for the people who pray there. */
const PRAYER = /\b(?:masjid|mosque|tokong|church|gereja)\b/
const isOuting = (kind: string, name: string) => {
  const n = fold(name)
  if (kind === 'activity' && SIGHT.test(n) && !/\bjabatan\b/.test(n)) return true
  if (NOT_IT.test(n) || NO_OUTING.test(n) || CHAIN.test(n) || (kind !== 'activity' && PRAYER.test(n))) return false
  return kind !== 'activity' || (!NOT_TO_DO.test(n) && (!/^taman\b/.test(n) || GARDEN.test(n.slice(5))))
}

/** Real places around a point, the nearest first, from the directory on the phone. Nobody says they are good, and the page must not either. */
export async function placesNearby(topic: Topic, here: Point, limit = 20): Promise<Find[]> {
  const d = await loadDirectory(here)
  const kind = topic === 'food' ? 'food' : topic === 'cafe' ? 'cafe' : 'activity'
  const around = await linesAround(d, here, 25_000, kind)
  const breathe = breather()
  const out: Find[] = []
  // A few at a time, from near to far. Names are only taken apart for those and for what begins like them: a big city has 60,000 around it.
  for (let from = 0; from < around.length && out.length < limit; from += 60) {
    const some = around.slice(from, from + 60).filter(({ i }) => isOuting(kind, d.names[i]))
    const many = new Map(some.map(({ i }) => [chainOf(d.names[i]), 0]))
    const begins = new Set([...many.keys()].map((c) => c.split(' ')[0]))
    for (let k = 0; k < around.length; k++) {
      if (k % 100 === 0) await breathe()
      const { i } = around[k]
      if (!begins.has(d.plain[i].trimStart().split(' ', 1)[0]) || !isOuting(kind, d.names[i])) continue
      const chain = chainOf(d.names[i])
      if (many.has(chain)) many.set(chain, many.get(chain)! + 1)
    }
    for (const { i } of some) {
      // With three or more around it is a chain, which nobody needs telling about.
      if (many.get(chainOf(d.names[i]))! > 2) continue
      const c = lineAt(d, i)
      // One place is often listed twice, under names that differ a little.
      if (out.some((o) => distance(o as Point, c) < 300 && (sameName(o.name, c.name) || chainOf(o.name) === chainOf(c.name)))) continue
      out.push({ ...fromCandidate(c, ''), category: topic })
      if (out.length === limit) break
    }
  }
  return out
}
