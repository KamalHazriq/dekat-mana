import { tidyHours } from './hours'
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

const PIN = /(?:📍|📌)\s*([^\n#⏰🕐🕒🕔☎📞💰💵🚗🅿]+)/u
const LABELLED =
  /(?:^|[\s.!?)])(?:lokasi|location|address|alamat|tempat|venue|where|nama kedai|kedai)\s*[:：-]\s*([^\n#⏰📍]+)/iu
const MENTION = /@([A-Za-z0-9][\w.-]{2,40})/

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
}

/** #monographdining: a word that only shops end with. */
const SHOP_TAG = /^(\p{L}{4,})(dining|kitchen|kopitiam|bakery|bistro|eatery|roastery|patisserie|grill|cafe|kafe)$/iu
const titled = (s: string) => s.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())
const PLACE_TAG_NOISE = /^(fyp?|fypシ.*|foryou.*|viral.*|trending.*|xyzbca|tiktok.*|.*foodie.*|food.*|cafe(hunting|hopping|hop|s)?.*|.*(hopping|hunting)|makan.*|.*recommendation|things.*|aesthetic.*|hidden.*|capcut)$/i

export function nameIdeas(post: { caption: string; place?: { name: string; type: string } | null; handles?: string[] }, knownAreas: string[] = []): { ideas: NameIdea[]; hint: string } {
  const ideas: NameIdea[] = []
  const add = (text: string, from: NameIdea['from']) => {
    const t = clean(text)
    if (t.length > 1 && t.length <= 60 && !ideas.some((i) => i.text.toLowerCase() === t.toLowerCase())) ideas.push({ text: t, from })
  }
  // A tag on a whole country or city does not name a place to eat.
  if (post.place && !/country|region|city|province|state|district/i.test(post.place.type)) add(post.place.name.split(/\s+[-–|]\s+/)[0], 'tagged')
  const written = guessPlace(post.caption, knownAreas)
  if (written.name && (PIN.test(post.caption) || LABELLED.test(post.caption))) add(written.name, 'labelled')
  // TikTok shows the display name after the @, which can have spaces: "@Bluum RC".
  for (const m of post.caption.matchAll(/@([\p{L}\p{N}][^\n#@,.!?|]{1,40})/gu)) {
    const words = m[1].trim().split(/\s+/)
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
  /\b(itinerary|open trip|family ?trip|trip kali|days? \d+ nights?|\d+ ?d ?\d+ ?n|bercuti|flight|visa)\b/i.test(text)
