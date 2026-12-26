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
