import { cuisineIn, guessCategory, hoursSaid, isTrip, nameIdeas, priceIn, usefulLines } from '../lib/caption'
import type { Point } from '../lib/geo'
import { sameName } from '../lib/match'
import { fold, type Category } from '../lib/places'
import type { Backend, Candidate, TikTokInfo } from './backend'
import { findIn, fromTag, loadDirectory, namedIn } from './directory'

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
  spot: Candidate | null
}

const key = (s: string) => fold(s).replace(/[^\p{L}\p{N}]/gu, '')
const BASE = { tagged: 100, labelled: 90, mention: 62, 'shop tag': 50, tag: 20 }

/**
 * Fills the form from what a TikTok says about itself. Every name it might mean
 * is collected, then checked against the directory on the phone, so a squashed
 * hashtag can win over a real-looking word that is no business at all.
 */
export async function fillFromTikTok(info: TikTokInfo, backend: Backend, knownAreas: string[], near: Point | null): Promise<Filled> {
  const text = [info.caption, ...(info.onScreen ?? [])].join('\n')
  const { ideas, hint } = nameIdeas(info, knownAreas)
  const d = await loadDirectory().catch(() => null)
  const options: Option[] = []
  const add = (o: Option) => {
    const same = options.find((x) => sameName(x.name, o.name) || key(x.name).startsWith(key(o.name)) || key(o.name).startsWith(key(x.name)) || (x.spot && o.spot && x.spot.lat === o.spot.lat && x.spot.lng === o.spot.lng))
    if (!same) return void options.push(o)
    // Said in two ways, so more likely.
    if (o.score > same.score) same.name = o.name
    same.score = Math.max(same.score, o.score) + 8
    same.spot ??= o.spot
  }
  for (const i of ideas) {
    // The name in the directory has to begin the same way: "Pecks" is not "Two Peck Crispy Chicken".
    const begins = (c: Candidate) => key(c.name).startsWith(key(i.text))
    const spot = d && (fromTag(d, i.text) ?? (i.from === 'tag' ? null : (findIn(d, i.text, near, 12).find(begins) ?? null)))
    // A hashtag alone is only worth showing when it spells out a real business.
    if (i.from === 'tag' && !spot) continue
    const nice = i.from === 'tag' || !/\s/.test(i.text) ? (spot?.name ?? i.text) : i.text
    add({ name: nice, score: BASE[i.from] + (spot ? 25 : 0), spot })
  }
  if (d) {
    for (const hit of namedIn(d, `${text}\n${info.spoken ?? ''}`)) {
      add({ name: hit.at.name, score: (hit.whole ? 30 : 18) + Math.min(hit.times, 4) * 9, spot: hit.at })
    }
  }
  options.sort((a, b) => b.score - a.score)
  const trip = isTrip(text)
  const best = !trip && options[0]?.score >= 45 ? options[0] : null
  let spot = best?.spot ?? null
  // The address on a tagged place is exact, and small shops are often missing from the directory.
  if (best && !spot && backend.lookup) {
    const ask = info.place && best.name && info.place.name.startsWith(best.name) ? `${info.place.name}, ${info.place.address}` : [best.name, hint].filter(Boolean).join(', ')
    spot = (await backend.lookup(ask, near).catch(() => []))[0] ?? null
  }
  const kind: Category | null = trip ? 'travel' : ((best && guessCategory(best.name)) ?? spot?.category ?? guessCategory(text))
  return {
    name: best?.name ?? '',
    // With a clear answer, only another plain mention is worth showing.
    others: trip ? [] : options.filter((o) => o !== best && o.score >= (best && best.score >= 85 ? 60 : 36)).slice(0, 4).map(({ name, spot }) => ({ name, spot })),
    spot,
    hint,
    category: kind,
    cuisine: kind === 'food' || kind === 'cafe' ? (cuisineIn(best?.name ?? '').replace('Coffee', '') || cuisineIn(text)) : '',
    price: priceIn(text),
    notes: usefulLines(info.caption),
    hours: hoursSaid(text),
    sure: Boolean(best && (best.score >= 85 || best.spot)),
    clear: false,
    several: [],
  }
}
