import { A_DAY, areaAt, areasIn, inArea, isAreaName, isAway, isHome, isWide, whichArea, type Area } from '../lib/areas'
import { cuisineIn, guessCategory, guessedNames, hoursSaid, isAName, isTrip, listedIn, nameIdeas, nameInLine, priceIn, speaksOfSeveral, usefulLines } from '../lib/caption'
import { distance, type Point } from '../lib/geo'
import { sameName } from '../lib/match'
import { fold, type Category } from '../lib/places'
import { before, isBuilding, isDish, isDoubtful, isEveryday, isGathering, isLandscape, isShopWord, passedBy, pointsElsewhere, servesPeople, wordsOf, type Word } from '../lib/words'
import type { Backend, Candidate, TikTokInfo } from './backend'
import { fromTag, indexGently, isElsewhere, loadDirectory, nameAt, namedIn, placeOf, pointsSaid, rowName, textOf, type Resolved } from './directory'

export interface Filled {
  name: string
  /** Other names the post might mean, offered as a choice. */
  others: { name: string; spot: Candidate | null }[]
  spot: Candidate | null
  hint: string
  category: Category | null
  cuisine: string
  price: string
  notes: string
  hours: string
  /** Whether the name was found in a list of real businesses, or tagged by the person who posted. */
  sure: boolean
  /** Whether it may go on the list without being asked about: one place, plainly named, and it is known where it is. */
  clear: boolean
  /** The places of a post that lists several, in its own order. Empty for a post about one place. */
  several: { name: string; spot: Candidate | null }[]
}

interface Option {
  name: string
  score: number
  /** The areas said right behind it. */
  areas: Area[]
  /** Said in so many words to be the place: tagged, after a pin, or where they went. */
  plain: boolean
  /** Its name stands in the directory. */
  listed: boolean
  /** Only named on the way, or a building with shops in it. It is never put on the list unasked. */
  passing?: boolean
}
type Book = Awaited<ReturnType<typeof loadDirectory>>
type Spot = Resolved & { spot: Candidate | null }

const key = (s: string) => fold(s).replace(/[^\p{L}\p{N}]/gu, '')
const BASE = { tagged: 100, labelled: 90, mention: 62, 'shop tag': 50, tag: 20 }
const NOWHERE: Spot = { spot: null, how: 'unknown', exact: false }

/** Whether a name could not be mistaken for ordinary words: "Village Park", and not "Happy Garden" or "Laksa". */
function telling(name: string): boolean {
  const words = wordsOf(name)
  return words.length > 1 && key(name).length > 6 && words.some((w) => w.w.length > 2 && !isEveryday(w.w) && !isShopWord(w.w))
}

/** Whether a spot can be where the post says. Of "Bangsar, Kuala Lumpur" the smaller one counts. Null when it does not say. */
function fitting(areas: Area[]): ((p: Point) => boolean) | null {
  if (!areas.length) return null
  const here = areas.filter((a) => !isAway(a))
  const small = here.filter((a) => a.reach < 8)
  const towns = here.filter((a) => !isWide(a))
  return (p) => (small.length ? small : towns.length ? towns : here).some((a) => inArea(p, a))
}

/** "Mixue, Kuching" is one Mixue of several. */
function withoutArea(name: string): string {
  const words = wordsOf(name)
  const at = words.findIndex((_, i) => i > 0 && areaAt(words.map((w) => w.w), i))
  return at > 0 ? textOf(words.slice(0, at)) : name
}

/** What a post says about where, for the person who reads it. */
interface Where {
  near: Point | null
  /** Which one is meant of areas that share a name, without those that say nothing. */
  real: (areas: Area[]) => Area[]
  /** Everything it says is understood. */
  plain: boolean
}
function whereOf(text: string, near: Point | null): Where {
  const all = areasIn(text)
  const dishes = tastes(text)
  // "Laksa Penang" is a dish, also in Kuala Lumpur. Somebody in Penang can take it as where.
  const only = all.filter((a) => a.far && dishes.has(a.name) && isElsewhere(a, near))
  return { near, real: (areas) => areas.flatMap((a) => (only.some((o) => o.name === a.name) ? [] : (whichArea(a, all, near) ?? []))), plain: !only.length && all.every((a) => whichArea(a, all, near)) }
}
/** Areas that stand right beside a dish each time they are named, as in "nasi kandar Penang" and "Ipoh kopi". */
function tastes(text: string): Set<string> {
  const words = wordsOf(text.replace(/#\S+/g, ' \n '))
  const list = words.map((w) => w.w)
  const beside = new Map<string, boolean>()
  const next = (i: number, gap: number) => isDish(list[i] ?? '') && /^\s*$/.test(words[gap]?.gap ?? '') && !/\n/.test(words[gap]?.gap ?? '')
  for (let i = 0; i < words.length; ) {
    const hit = areaAt(list, i)
    if (hit) beside.set(hit.area.name, (beside.get(hit.area.name) ?? true) && (next(i - 1, i) || next(i + hit.n, i + hit.n)))
    i += hit?.n ?? 1
  }
  return new Set([...beside].flatMap(([name, dish]) => (dish ? [name] : [])))
}

/** One name begins with all the words of the other. */
const oneOf = (a: string, b: string) => {
  const [x, y] = [a, b].map((s) => `${wordsOf(s).map((w) => w.w).join(' ')} `)
  return sameName(a, b) || (Math.min(x.length, y.length) > 5 && (x.startsWith(y) || y.startsWith(x)))
}

/** Every business that ordinary words name, and how much they say that it is the one. */
function mentions(d: Book, text: string, how: 'caption' | 'screen' | 'spoken'): Option[] {
  const words = wordsOf(text)
  const small = words.every((w) => w.raw === w.raw.toLowerCase())
  const out: Option[] = []
  for (const hit of namedIn(d, words)) {
    const said = words.slice(hit.from, hit.from + hit.n)
    const area = areaAt(words.map((w) => w.w), hit.from)
    if (!isAName(hit.name) || (area && area.n >= hit.n)) continue
    const lead = before(words, hit.from)
    const after = words.slice(hit.from + hit.n, hit.from + hit.n + 6)
    const close = areasBehind(after)
    const own = telling(hit.name)
    const one = said.length === 1
    // Dishes and ordinary words are also names of shops. Without a sign that a shop is meant they are nothing.
    const capitals = !small && said.every((w) => /^[\p{Lu}\p{N}&]/u.test(w.raw))
    const dish = said.every((w) => isDish(w.w) || isShopWord(w.w))
    const bare = dish || (said.every((w) => isEveryday(w.w) || isShopWord(w.w)) && !(capitals && lead === 'to' && !one))
    // "Lado Rantiwan" is not the shop called Lado.
    const runsOn = !own && after.length > 0 && !/[^\s]/.test(after[0].gap) && !close.length && (small ? !isEveryday(after[0].w) : /^\p{Lu}/u.test(after[0].raw))
    const alone = (hit.from === 0 || /\n/.test(words[hit.from].gap)) && (!after.length || /[\n📍📌@,|]/u.test(after[0].gap) || close.length > 0)
    // "Senmi Kopitiam" is not Senmi Bar.
    if (hit.part && after.length && !/[^\s]/.test(after[0].gap) && (isShopWord(after[0].w) || (!small && /^\p{Lu}/u.test(after[0].raw))) && wordsOf(hit.name)[1]?.w !== after[0].w) continue
    let score = hit.part ? 18 : own ? 64 : one ? 26 : 16
    if (lead === 'to') score += hit.part ? 14 : 24
    if (close.length) score += 10
    if (alone && how !== 'spoken') score += how === 'screen' ? 22 : 8
    if (!small && !own) score += capitals ? 8 : -20
    if (runsOn) score -= 30
    if (bare) score -= 26
    if (lead === 'beside') score = Math.min(score - 60, 20)
    // With more of a name right behind it, it could be another shop with a longer one.
    const longer = after.length > 0 && !/[^\s]/.test(after[0].gap) && !close.length && (isShopWord(after[0].w) || (!small && /^\p{Lu}/u.test(after[0].raw)))
    out.push({ name: hit.name, score, areas: close, plain: own && !longer && (lead === 'to' || (alone && how === 'screen')), listed: true, passing: passedBy(words, hit.from, hit.n) })
  }
  return out
}
/** The same for a handle, which stands in the sentence without its spaces. */
function isOnTheWay(caption: string, name: string): boolean {
  const flat = key(name)
  const words = wordsOf(caption.replace(/@([\p{L}\p{N}_.]+)/gu, (_, h: string) => h.replace(/[_.]/g, '')))
  return words.some((w, i) => w.w === flat && passedBy(words, i, 1))
}
/** "… in Cheras", ", Cheras", "Cheras". */
function areasBehind(after: Word[]): Area[] {
  let k = 0
  while (k < 3 && /^(?:in|at|kat|di|dekat|area|dalam|yang|terletak|here)$/.test(after[k]?.w ?? '')) k++
  if (/[\n.!?]/.test(after[k]?.gap ?? '')) return []
  const hit = areaAt(after.map((w) => w.w), k)
  return hit ? [hit.area] : []
}

/** The places of a post that lists them. Dishes, prices, tips and days are listed in the same way, so most lines have to look like shops. */
function placesListed(d: Book | null, texts: string[], where: Where): Filled['several'] {
  for (const text of texts) {
    const { items, about } = listedIn(text)
    if (items.length < 2) continue
    const around = areasIn(text.split('\n').filter((l) => !items.some((i) => l.includes(i.text))).join('\n'))
    const read = items.map((item) => {
      const words = wordsOf(item.text)
      const plain = nameInLine(item.text)
      const hit = d && nameAt(d, words, 0)
      // The name in the directory has to be all of the name on the line, or what follows it has to be where it is.
      const whole = hit && (key(hit.name).length >= key(plain).length || areasBehind(words.slice(hit.n)).length > 0)
      const name = whole ? hit.name : plain
      const said = wordsOf(name)
      const good = isAName(name) && said.length < 8
      const shop = good && said.length > 1 && (isShopWord(said[0].w) || isShopWord(said[said.length - 1].w)) && said.some((w) => !isEveryday(w.w) && !isShopWord(w.w))
      const own = good && said.some((w) => !isEveryday(w.w) && !isShopWord(w.w))
      return { name, areas: areasIn(item.text.slice(item.text.indexOf(name) + name.length)), good, own, sign: own && (Boolean(whole) || shop || item.pin) }
    })
    const some = (f: (r: (typeof read)[number]) => boolean) => read.filter(f).length / read.length
    if (some((r) => r.good) < 0.75 || some((r) => r.own) < 0.5) continue
    if (about === 'other' ? some((r) => r.sign) < 0.8 : about === 'places' ? some((r) => r.sign) < 0.3 : some((r) => r.sign) < 0.6) continue
    const out: Filled['several'] = []
    for (const r of read) {
      if (!r.good || out.some((o) => sameName(o.name, r.name))) continue
      const at = d ? placeOf(d, r.name, fitting(where.real(r.areas.length ? r.areas : around)), where.near) : NOWHERE
      out.push({ name: r.name, spot: at.how === 'only' || at.exact ? at.spot : null })
    }
    // One shop with its branches is one place.
    if (out.length > 1) return out
  }
  return []
}

/**
 * Fills the form from what a post says about itself. Every name it might mean
 * is collected, then checked against the directory on the phone, so a squashed
 * hashtag can win over a real-looking word that is no business at all.
 */
export async function fillFromTikTok(info: TikTokInfo, backend: Backend, knownAreas: string[], near: Point | null): Promise<Filled> {
  const screen = (info.onScreen ?? []).join('\n')
  const text = [info.caption, screen].filter(Boolean).join('\n')
  const { ideas, hint } = nameIdeas(info, knownAreas)
  /** Where it was filmed is not what it is about. The building says where to look for a shop, and is what is left when none is named. */
  const inside = info.place && isBuilding(info.place.name, info.place.type) ? info.place.name : ''
  const says = [text, info.spoken, info.place && `${info.place.name}, ${info.place.address}`].filter(Boolean).join('\n')
  const where = whereOf(says, near)
  const points = pointsSaid(says, near)
  // The Klang Valley as well, wherever somebody is: a shop there may have the same name.
  const d = await loadDirectory(null, near, ...points).catch(() => (near ? loadDirectory(near, ...points) : null)).catch(() => null)
  if (d) await indexGently(d)
  const trip = isTrip(text)
  const several = trip ? [] : placesListed(d, [info.caption, screen], where)
  const options: Option[] = []
  const add = (o: Option) => {
    const same = options.find((x) => oneOf(x.name, o.name) || key(x.name) === key(o.name))
    if (!same) return void options.push(o)
    // Said in two ways, so more likely.
    if (o.score > same.score) same.name = o.name
    same.score = Math.max(same.score, o.score) + (o.score > 30 ? 8 : 2)
    if (!same.areas.length) same.areas = o.areas
    same.plain ||= o.plain
    same.listed ||= o.listed
    same.passing ||= o.passing
  }
  for (const i of ideas) {
    if (i.from === 'tagged' && inside) {
      add({ name: i.text, score: 48, areas: [], plain: false, listed: false, passing: true })
      continue
    }
    if (i.from === 'labelled') {
      const words = wordsOf(i.line ?? i.text)
      const hit = d && nameAt(d, words, 0)
      // "Boost Juice @ The Starling" and "Willy Satay, Seksyen 1" are whole names. "Kek" is not the shop in "Kek, Belon dan Bunga".
      const whole = hit && (key(hit.name).length >= key(i.text).length || areasBehind(words.slice(hit.n)).length > 0)
      const name = whole ? hit.name : i.text
      const rest = whole ? textOf(words.slice(hit.n)) : (i.line ?? '').slice(i.text.length)
      add({ name, score: BASE.labelled + (whole ? 5 : 0), areas: areasIn(rest), plain: true, listed: Boolean(whole), passing: isBuilding(name) })
      continue
    }
    const rows = d && i.from !== 'tagged' ? fromTag(d, i.text) : []
    // A hashtag alone is only worth showing when it spells out a real business.
    if (i.from === 'tag' && (!rows.length || isAreaName(i.text))) continue
    const squashed = i.from === 'tag' || !/\s/.test(i.text)
    const name = rows.length && d && (squashed || i.text === i.text.toLowerCase()) ? rowName(d, rows[0]) : i.text
    const areas = i.from === 'tagged' ? areasIn(info.place?.address ?? '') : []
    add({ name, score: BASE[i.from] + (rows.length ? 25 : 0), areas, plain: i.from === 'tagged' || i.from === 'mention', listed: rows.length > 0, passing: i.from !== 'tagged' && isOnTheWay(info.caption, i.text) })
  }
  // Hashtags were read above, and a handle is no sentence.
  const sentences = info.caption.replace(/#[\p{L}\p{N}_]+|(?<![\p{L}\p{N}])@[\p{L}\p{N}_.]+/gu, ' \n ')
  if (d) for (const [t, how] of [[sentences, 'caption'], [screen, 'screen'], [info.spoken ?? '', 'spoken']] as const) if (t.trim()) for (const o of mentions(d, t, how)) add(o)
  for (const [t, lines] of [[sentences, false], [screen, true], [info.spoken ?? '', false]] as const) if (t.trim()) for (const g of guessedNames(t, lines).slice(0, 3)) if (!options.some((o) => o.score > g.score && oneOf(o.name, g.name))) add({ ...g, areas: [], plain: false, listed: false })
  options.sort((a, b) => b.score - a.score)

  const said = areasIn([text, info.spoken, inside && `${info.place!.name}, ${info.place!.address}`].filter(Boolean).join('\n'))
  /** Where a name is, going by what the post says about where. */
  const find = (o: Option): Spot => {
    if (!d) return NOWHERE
    const inName = areasIn(o.name).map((a) => a.name)
    const areas = o.areas.length ? o.areas : said.filter((a) => !inName.includes(a.name))
    return placeOf(d, o.name, fitting(where.real(areas)), near)
  }
  const best = !trip && !several.length && options[0]?.score >= 45 ? options[0] : null
  const found = best ? find(best) : NOWHERE
  let spot = found.spot
  let looked = false
  // The address on a tagged place is exact, and small shops are often missing from the directory.
  if (best && !spot && backend.lookup) {
    const tagged = info.place && info.place.name.startsWith(best.name)
    const at = (tagged ? '' : inside) || best.areas[0]?.name || (hint || said[0]?.name)
    const all = await backend.lookup(tagged ? `${info.place!.name}, ${info.place!.address}` : [best.name, at].filter(Boolean).join(', '), near).catch(() => [])
    // Another shop is no answer. A street or a part of town at least says about where.
    spot = all.find((c) => c.name && oneOf(c.name, best.name)) ?? all.find((c) => !c.name || !c.exact) ?? null
    looked = Boolean(spot?.exact && spot.name && oneOf(spot.name, best.name))
  }
  const kind: Category | null = trip ? 'travel' : ((best && guessCategory(best.name)) ?? spot?.category ?? guessCategory(text))
  return {
    name: best?.name ?? '',
    // With a clear answer, only another plain mention is worth showing.
    others: trip ? [] : several.length ? several.slice(0, 4) : options.filter((o) => o !== best && o.score >= (best && best.score >= 85 ? 60 : 36)).slice(0, 4).map((o) => ({ name: o.name, spot: find(o).spot })),
    spot,
    hint,
    category: kind,
    cuisine: kind === 'food' || kind === 'cafe' ? (cuisineIn(best?.name ?? '').replace('Coffee', '') || cuisineIn(text)) : '',
    price: priceIn(text),
    notes: usefulLines(info.caption),
    hours: hoursSaid(text),
    sure: Boolean(best && (best.score >= 85 || (best.listed && spot))),
    clear: Boolean(best && spot && (!d || d.home) && isClear(best, options, found, looked, said, where, spot, text, info.spoken ?? '', info.place?.name.startsWith(best.name) ? info.place : null, (metres) => !d || [best.name, withoutArea(best.name)].every((n) => placeOf(d, n, (p) => distance(p, spot!) < metres, near).how !== 'branches'))),
    several,
  }
}

/** A town that reaches further than this holds too many shops to tell two of one name apart. Langkawi is one. */
const ONE_TOWN = 13
/**
 * Whether a post agrees with the directory about where a spot is: it names the very town or street that the spot is listed under,
 * or a part of town so small that there is hardly another one. A town in the shop's own name does not count, because "Huggin
 * Hippo Langkawi" says which shop, and not where it is. When it says nothing of where, the name has to be one that hardly two shops have.
 */
function agrees(spot: Candidate, name: string, text: string, where: Where): boolean {
  const areas = areasIn(text.split(name).join(' \n '))
  if (!areas.length) return wordsOf(name).filter((w) => w.w.length > 2 && !isEveryday(w.w) && !isShopWord(w.w)).length > 1
  const listed = areasIn(`${spot.address}, ${spot.city}`)
  return where.real(areas).some((a) => a.reach <= ONE_TOWN && inArea(spot, a) && (a.reach <= 3 || listed.some((l) => [l, ...(l.also ?? [])].some((x) => x.name === a.name))))
}

/** A wrong place that puts itself on the list is worse than one more question. So everything has to be right. */
function isClear(best: Option, options: Option[], found: Spot, looked: boolean, said: Area[], where: Where, spot: Candidate, text: string, spoken: string, tag: TikTokInfo['place'], alone: (metres: number) => boolean): boolean {
  if (!best.plain || best.passing || best.score < 85 || !telling(best.name) || isBuilding(best.name, tag?.type) || isGathering(best.name) || isDoubtful(`${text}\n${spoken}`)) return false
  if (tag ? !servesPeople(tag.name, tag.type) : pointsElsewhere(text)) return false
  // Another name that could be meant as well, a post about several, or one from far away.
  if (options.some((o) => o !== best && o.score >= 50) || speaksOfSeveral(`${text}\n${spoken}`) || said.some(isAway)) return false
  if (!(looked || (found.how === 'only' && found.exact))) return false
  const own = where.real(best.areas)
  const fits = fitting(where.real(best.areas.length ? best.areas : said))
  if (fits && !fits(spot)) return false
  // In the Klang Valley the book has every shop. Elsewhere, and across the country, more has to agree.
  if (isHome(spot) && !said.some((a) => a.far) && (!where.near || isHome(where.near))) return true
  // A post from a day's drive away has to say so right behind the name, or the shop is another one of the same name.
  if (where.near ? distance(where.near, spot) > A_DAY : !isHome(spot)) if (!own.some((a) => inArea(spot, a))) return false
  // Two of one name in neighbouring towns are easily mixed up, and out here the directory knows less about which is which.
  // Where the post does not say it right behind the name, there may be no other one in the whole book.
  if (!alone(own.length ? 30_000 : Infinity)) return false
  // And a shop that the directory does not have is easily taken for another one of its name, so the post has to say where it is.
  if (!tag && !isHome(spot) && (isLandscape(best.name) || !agrees(spot, best.name, `${text}\n${spoken}`, where))) return false
  return where.plain && where.real(said).every((a) => distance(spot, a) < a.reach * 1150 + (isWide(a) ? 10_000 : 25_000))
}
