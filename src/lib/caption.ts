import { areaAt, isAreaName } from './areas'
import { tidyHours } from './hours'
import { before, isEveryday, isShopWord, wordsOf } from './words'

/**
 * Finds the place in a TikTok caption.
 *
 * This reads the text of the caption, not the video. It only suggests: the
 * person always sees and can change the name before anything is saved.
 */
export interface CaptionGuess {
  name: string
  /** Where the caption says it is, used to steer the map search. */
  hint: string
}

const PIN = /(?:📍|📌)\s*([^\n#📍📌⏰🕐🕒🕔☎📞💰💵🚗🅿]+)/u
const LABELLED =
  /(?:^|[\s.!?)])(?:lokasi|location|address|alamat|tempat|venue|where|nama kedai|kedai)\s*[:：-]\s*([^\n#⏰📍]+)/iu
const MENTION = /@([A-Za-z0-9][\w.-]{2,40})/
/** The first words of an address, a time, a price or a note. None of them is a name. */
const NOT_A_NAME = /^(?:(?:sebelah|depan|belakang|berhampiran|dekat|next to|near|opposite|behind|beside|in front|link in|jalan|jln|lorong|lrg|persiaran|lebuh|lot|level|tingkat|unit|blok|block|floor|ground floor|no\.?\s?\d)\b|\d+[a-z]?\s*[,/-]\s*\d*|\d{1,2}(?:[.:]\d{2})?\s*(?:am|pm)(?!\s+\p{L})|rm\s?\d|(?:halal|parking|open|closed|buka|tutup|free|percuma|link|dm|follow|save|share|like|comment|day \d|hari \d)\b)/iu
export const isAName = (s: string) => s.length > 1 && s.length <= 60 && /\p{L}/u.test(s) && !NOT_A_NAME.test(s) && !isAreaName(s)

const clean = (s: string) =>
  s
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;@|–—-]+|[\s,.:;|–—-]+$/g, '')
    .trim()

/** "Roti-Laju" and "kucing.cafe" read as words; "kucingcafekl" is left alone. */
const handleToWords = (h: string) => clean(h.replace(/[._-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'))

function split(text: string): CaptionGuess {
  const parts = text.split(/\s*[,|]\s*|\s+[–—-]\s+|\s+@\s+/).map(clean).filter(Boolean)
  const name = parts[0] ?? ''
  return { name: name.length > 60 ? '' : name, hint: parts.slice(1, 5).join(', ').slice(0, 120) }
}

export function guessPlace(caption: string, knownAreas: string[] = []): CaptionGuess {
  const found = caption.match(PIN)?.[1] ?? caption.match(LABELLED)?.[1]
  let guess: CaptionGuess = found ? split(found) : { name: '', hint: '' }
  if (found?.trim().startsWith('@') && guess.name) guess.name = handleToWords(guess.name)
  if (!guess.name) {
    const at = caption.match(MENTION)?.[1]
    if (at) guess = { name: handleToWords(at), hint: guess.hint }
  }
  if (!guess.hint) guess.hint = areaFromTags(caption, knownAreas)
  return guess
}

/** #cafeputrajaya points at Putrajaya, because that area is already in the list. */
function areaFromTags(caption: string, knownAreas: string[]): string {
  const tags = [...caption.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase())
  const areas = [...knownAreas].sort((a, b) => b.length - a.length)
  for (const area of areas) {
    const squashed = area.toLowerCase().replace(/[^a-z0-9]/g, '')
    if (squashed.length >= 4 && tags.some((t) => t.includes(squashed))) return area
  }
  return ''
}

export function findTikTokLink(text: string): string {
  const m = text.match(/https?:\/\/(?:[\w-]+\.)?tiktok\.com\/[^\s"'<>]+/i)
  return m ? m[0].replace(/^http:/i, 'https:') : ''
}

export function guessCategory(text: string): 'food' | 'cafe' | 'activity' | null {
  if (/caf[eé]|kafe|kopi|coffee|matcha|latte|dessert|bakery/i.test(text)) return 'cafe'
  if (/makan|sedap|food|restoran|restaurant|nasi|mee|ramen|burger|pizza|ayam|bbq|steak|satay|roti|buffet/i.test(text)) return 'food'
  if (/museum|muzium|hik(?:e|ing)|karting|pottery|workshop|bowling|escape room|climb|kayak|theme park|things to do/i.test(text)) return 'activity'
  return null
}

/** Names a post might be about, best first, before any are checked against a directory. */
export interface NameIdea {
  text: string
  /** How plainly the post says this is the place. */
  from: 'tagged' | 'labelled' | 'mention' | 'shop tag' | 'tag'
  /** The whole line after a pin or a label, for a name that has a comma or a dash in it. */
  line?: string
}

/** #monographdining: a word that only shops end with. */
const SHOP_TAG = /^(\p{L}{4,})(dining|kitchen|kopitiam|bakery|bistro|eatery|roastery|patisserie|grill|cafe|kafe)$/iu
const titled = (s: string) => s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())
const PLACE_TAG_NOISE = /^(fyp?|fypシ.*|foryou.*|viral.*|trending.*|xyzbca|tiktok.*|.*foodie.*|food.*|cafe(hunting|hopping|hop|s)?.*|.*(hopping|hunting)|makan.*|.*recommendation|things.*|aesthetic.*|hidden.*|capcut)$/i

export function nameIdeas(post: { caption: string; place?: { name: string; type: string } | null; handles?: string[] }, knownAreas: string[] = []): { ideas: NameIdea[]; hint: string } {
  const ideas: NameIdea[] = []
  const add = (text: string, from: NameIdea['from'], line?: string) => {
    const t = clean(text)
    if (t.length > 1 && t.length <= 60 && !ideas.some((i) => i.text.toLowerCase() === t.toLowerCase())) ideas.push({ text: t, from, ...(line ? { line } : {}) })
  }
  // A tag on a whole country or city does not name a place to eat.
  if (post.place && !/country|region|city|province|state|district/i.test(post.place.type)) add(post.place.name.split(/\s+[-–|]\s+/)[0], 'tagged')
  const written = guessPlace(post.caption, knownAreas)
  // Of several pins and labels, the first that is a name: the others say where it is.
  for (const m of [...post.caption.matchAll(new RegExp(PIN, 'gu')), ...post.caption.matchAll(new RegExp(LABELLED, 'giu'))]) {
    const line = clean(m[1]).replace(/^@/, '')
    const first = split(m[1].replace(/^[\s@:]+/, '')).name
    if (!isAName(first) || !isAName(line.slice(0, 60))) continue
    add(m[1].trim().startsWith('@') ? handleToWords(first) : first, 'labelled', line)
    break
  }
  // TikTok shows the display name after the @, which can have spaces: "@Bluum RC".
  for (const m of post.caption.matchAll(/(?<![\p{L}\p{N}])@([\p{L}\p{N}](?:[^\n#@,.!?|]|\.(?=\w)){1,40})/gu)) {
    const words = m[1].trim().split(/\s+/)
    if (isAreaName(words.join(' ')) || isAreaName(words[0])) continue
    // The friend who came along, or who held the camera.
    if (/\b(?:with|w|by|cc|credit|cr|ft|feat|follow|dm|dengan|bersama|sama|and|dan)\s*[:/]?\s*$/i.test(post.caption.slice(0, m.index))) {
      add(handleToWords(words[0]), 'tag')
      continue
    }
    // A real handle has no spaces, so what follows one is the rest of the sentence.
    if (/[._]/.test(words[0])) {
      add(handleToWords(words[0]), 'mention')
      continue
    }
    // With nothing after it, all of it is the name. Otherwise it could be running on into the sentence.
    const last = m.index + m[0].length >= post.caption.trimEnd().length
    add(handleToWords(last && words.length < 5 ? m[1] : words[0]), 'mention')
  }
  for (const h of post.handles ?? []) add(handleToWords(h), 'mention')
  for (const m of post.caption.matchAll(/#([\p{L}\p{N}_]{5,})/gu)) {
    if (PLACE_TAG_NOISE.test(m[1])) continue
    const shop = m[1].match(SHOP_TAG)
    if (shop && !cuisineIn(shop[1])) add(titled(`${shop[1]} ${shop[2]}`), 'shop tag')
    else add(m[1], 'tag')
  }
  return { ideas, hint: written.hint }
}

const TIME = /\d{1,2}(?:[.:]\d{2})?\s*(?:am|pm|ptg|pagi|petang|malam|tgh?hari)\b/i
/** Opening hours and prices are worth keeping. The rest of a caption is not. */
export function usefulLines(caption: string): string {
  return caption
    .split(/\n|(?=[📍📌⏰🕐🕒🕔💰💵🅿🚗])/u)
    .map((l) => clean(l.replace(/#\S+/g, ' ')))
    .filter((l) => l.length < 140 && (TIME.test(l) || /\bRM\s?\d/i.test(l)))
    .slice(0, 5)
    .join('\n')
}

/** Opening hours in a post, from the lines that give times or a day off. */
export function hoursSaid(text: string): string {
  const lines = text.split('\n').filter((l) => l.length < 160 && (/\d\s*(?:am|pm|pagi|petang|ptg|malam|mlm)?\s*(?:-|–|—|to|until|hingga|sampai)\s*\d/i.test(l) || /\b(?:closed|tutup|24 ?(?:hours|jam))\b/i.test(l)))
  return tidyHours(lines.join('\n'))
}

export function priceIn(text: string): string {
  const all = [...text.matchAll(/\bRM\s?(\d{1,4})(?:\.\d{2})?\b/gi)].map((m) => Number(m[1])).filter((n) => n > 0)
  if (!all.length) return ''
  const [low, high] = [Math.min(...all), Math.max(...all)]
  return low === high ? `RM${low}` : `RM${low} to RM${high}`
}

const CUISINES: [RegExp, string][] = [
  [/chicken tenders?/i, 'Chicken tenders'], [/burger/i, 'Burger'], [/pizza|pizzeria/i, 'Pizza'], [/\b(?:bbq|barbe[cq]ue|brisket|grill)\b/i, 'Grill & BBQ'],
  [/ramen|sushi|udon|izakaya|donburi|omakase|matcha/i, 'Japanese'], [/korean|bulgogi|bibimbap|tteok/i, 'Korean'], [/tomyam|tom yum|mookata|thai/i, 'Thai'],
  [/nasi (?:lemak|kukus|ayam|campur|kerabu)|satay|masakan|kampung/i, 'Malay'], [/nasi kandar|mamak|banana leaf|briyani|roti canai/i, 'Indian'], [/dim ?sum|hot ?pot|mala\b/i, 'Chinese'],
  [/pasta|italian/i, 'Italian'], [/steak|western|chop\b/i, 'Western'], [/bakery|croissant|sourdough|pastr/i, 'Bakery'], [/dessert|gelato|ice cream|cake|waffle|bingsu/i, 'Dessert'],
  [/coffee|kopi|latte|cafe|kafe|café/i, 'Coffee'],
]
export const cuisineIn = (text: string): string => CUISINES.find(([re]) => re.test(text))?.[1] ?? ''

export const isTrip = (text: string): boolean =>
  /\b(itinerary|open trip|family ?trip|trip kali|days? \d+ nights?|\d+ ?d ?\d+ ?n|\d+ ?(?:hari|h) ?\d+ ?(?:malam|m)|bercuti|flight|visa)\b/i.test(text)

/** What a post that lists several calls them. */
const PLACES = /\b(?:caf[eé]s?|kafe|kedai|tempat|places?|spots?|restoran|restaurants?|eateries|shops?|port|hopping|crawl|guide|gerai|warung|kopitiams?|bakery|bakeries|stops?|waterfalls?|air terjun|hikes?|bukit|parks?|taman|beach(?:es)?|pantai|museums?|muzium|playgrounds?|markets?|pasar malam|senarai (?:kedai|tempat))\b/i
const NOT_PLACES = /\b(?:menu|resep[iy]|recipes?|tips?|cara|ingredients?|bahan|jadual|itinerary|harga|price list|things|reasons?|sebab|steps?|langkah|lessons?|songs?|lagu|sizes?|flavou?rs?|perisa|we (?:had|ordered|ate)|kami order|what i)\b/i
/** Whether it speaks of several places at once, such as "5 cafe wajib pergi". Then no single one of them is what it is about. */
export const speaksOfSeveral = (text: string) => /\btop \d+\b|\b(?:[2-9]|1\d|20|two|three|four|five|six|seven|eight|ten|top \d+)\s+(?:[\p{L}'-]+\s+){0,3}?(?:caf[eé]s?|kafe|kedai|tempat|places|spots|restoran|restaurants|eateries|shops|gerai|warung|kopitiams?|bakeries)\b/iu.test(text) || /\b(?:hopping|food crawl|senarai)\b/i.test(text.replace(/#\S+/g, ''))

export interface Listed {
  text: string
  /** After a pin, so it is meant as a place. */
  pin: boolean
}
const ITEM = /^\s*(?:(\d{1,2})(?:\uFE0F?\u20E3|\s*[.):\]]|\s+[-–])|(?:stop|spot|no\.?|kedai|tempat)\s*#?(\d{1,2})\s*[:.)-]|([•▪◦●‣✅✔☑➡👉🔸🔹⭐🌟*]|[-–](?=\s?\p{L}))\uFE0F?|(📍|📌))\s*[:.)-]?\s*(.+)$/iu

/** The lines of a list in a post, or none. What they are is for the caller to say: dishes are listed the same way. */
export function listedIn(text: string): { items: Listed[]; about: 'places' | 'other' | '' } {
  // TikTok often runs all lines together.
  const lines = text.normalize('NFKC').split(/\n/).flatMap((l) => ((l.match(/(?:^|\s)\d{1,2}(?:\uFE0F?\u20E3|[.)])\s*\p{L}/gu)?.length ?? 0) > 1 ? l.split(/(?<=^|\s)(?=\d{1,2}(?:\uFE0F?\u20E3|[.)])\s*\p{L})/u) : (l.match(/📍|📌/gu)?.length ?? 0) > 1 ? l.split(/(?=📍|📌)/u) : [l]))
  const groups: Record<'number' | 'bullet' | 'pin', Listed[]> = { number: [], bullet: [], pin: [] }
  const rest: string[] = []
  let count = 0
  for (const l of lines) {
    const m = l.replace(/#[\p{L}\p{N}_]+/gu, ' ').match(ITEM)
    if (!m) {
      if (l.trim()) rest.push(l)
      continue
    }
    const n = Number(m[1] ?? m[2])
    const item = { text: m[5].trim(), pin: Boolean(m[4]) || /^(?:📍|📌)/u.test(m[5]) }
    if (m[4]) groups.pin.push(item)
    else if (m[3]) groups.bullet.push(item)
    // They count up, or down to the best one.
    else if (!groups.number.length || Math.abs(n - count) === 1) {
      groups.number.push(item)
      count = n
    }
  }
  let items = Object.values(groups).reduce((a, b) => (b.length > a.length ? b : a))
  // "Top 3 burgers: Ali, Abu, Ahmad"
  const row = items.length > 1 ? undefined : rest.map((l) => l.replace(/#\S+/g, '').match(/[:：]\s*([^:：]+)$/)?.[1].split(/\s*,\s*|\s+(?:and|dan|&)\s+/) ?? []).find((l) => l.length > 2)
  if (row) items = row.map((text) => ({ text, pin: false }))
  const head = rest.join('\n').replace(/#\S+/g, ' ')
  return { items: items.length > 1 ? items.slice(0, 12) : [], about: NOT_PLACES.test(head) ? 'other' : PLACES.test(head) ? 'places' : '' }
}

/** The name at the start of a line of a list, before what is said about it. */
export const nameInLine = (line: string) => clean(line.replace(/^(?:📍|📌|\s)+/u, '').split(/\s+[-–—|]\s*|\s*[,(:|📍📌@💰]|\s+rm\s?\d|\s+(?:in|di|kat|at)\s+(?=\p{Lu})/iu)[0])

/** Names that no directory has, from ordinary sentences and from lines of their own. Best first, and all of them guesses. */
export function guessedNames(text: string, lines = false): { name: string; score: number }[] {
  const out: { name: string; score: number }[] = []
  for (const line of text.normalize('NFKC').split('\n')) {
    const words = wordsOf(line.replace(/#\S+|(?<![\p{L}\p{N}])@\S+|https?:\S+/gu, ' \n '))
    const small = words.every((w) => w.raw === w.raw.toLowerCase())
    const loud = !small && words.filter((w) => w.raw.length > 2).every((w) => w.raw === w.raw.toUpperCase())
    const cased = !small && !loud
    for (let i = 0; i < words.length; i++) {
      const ahead = before(words, i)
      // "nama kedai Laba Cafe": the name comes after both words.
      if (words[i].w === 'kedai' && words[i - 1]?.w === 'nama') continue
      const starts = i === 0 || /[\n.!?]/.test(words[i].gap) || (/,/.test(words[i].gap) && isShopWord(words[i].w))
      // The middle of "Kedai Makan Riri" is no beginning.
      if (!starts && isEveryday(words[i].w) && isShopWord(words[i - 1].w) && !/[^\s]/.test(words[i].gap)) continue
      if (ahead === 'beside' || (!ahead && !starts) || areaAt(words.map((w) => w.w), i)) continue
      const n = lengthOf(words, i, cased)
      if (!n) continue
      const said = words.slice(i, i + n)
      if (said.every((w) => isEveryday(w.w) || isShopWord(w.w)) || said.join('').length < 3) continue
      const shop = said.length > 1 && (isShopWord(said[0].w) || isShopWord(said[said.length - 1].w))
      let k = i + n
      const link = /^(?:in|at|kat|di|dekat|area)$/.test(words[k]?.w ?? '')
      if (link) k++
      if (words[k]?.w === 'area') k++
      const area = k < words.length && Boolean(areaAt(words.map((w) => w.w), k))
      const alone = starts && i + n === words.length
      const name = said.map((w, j) => (j ? w.gap : '') + w.raw).join('').replace(/\s+/g, ' ')
      let score = ahead === 'to' || (lines && starts && (alone || area)) ? 30 : 8
      if (cased) score += 8
      if (shop) score += 20
      if (area) score += 12
      if (said.length === 1) score -= 12
      // "Laba Lutan sedap gila"
      else if (cased && starts && !ahead && /^(?:sedap|best|padu|memang|terbaik|is|dah|never|ni|worth)$/.test(words[i + n]?.w ?? '')) score += 22
      if (score >= 36) out.push({ name: cased ? name : titled(name), score })
      i += n - 1
    }
  }
  return out.sort((a, b) => b.score - a.score)
}

/** How many words from here on read as one name. */
function lengthOf(words: ReturnType<typeof wordsOf>, from: number, cased: boolean): number {
  const joins = /^(?:and|of|de|la|the|by|n|dan|d|bin|le|el|al)$/
  let n = 0
  for (let k = from; k < words.length && n < 7; k++, n++) {
    const { w, raw, gap } = words[k]
    if (k > from && /[\n,.!?:;(|–—]|\s-\s|\p{Extended_Pictographic}/u.test(gap)) break
    if (cased ? !(/^[\p{Lu}\p{N}]/u.test(raw) || (n && joins.test(w))) : isEveryday(w) && !isShopWord(w)) break
    if (k > from && areaAt(words.map((x) => x.w), k)) break
    // In small letters only a shop word says where the name ends.
    if (!cased && n && isShopWord(w) && !isShopWord(words[from].w)) return n + 1
  }
  while (n && joins.test(words[from + n - 1].w)) n--
  if (cased || isShopWord(words[from]?.w ?? '')) return n
  // Or the part of town behind it.
  const link = /^(?:in|at|kat|di|dekat)$/.test(words[from + n]?.w ?? '') ? 1 : 0
  return n > 1 && n < 5 && areaAt(words.map((x) => x.w), from + n + link) ? n : 0
}
