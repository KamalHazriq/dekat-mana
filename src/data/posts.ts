import { findLink, type Site } from '../lib/links'
import { cuisineIn, guessCategory } from '../lib/caption'
import { distance, type Point } from '../lib/geo'
import { sameName } from '../lib/match'
import { fillFromTikTok, type Filled } from './autofill'
import type { Backend, TikTokInfo } from './backend'
import { indexGently, loadDirectory, placeOf, searchDirectory } from './directory'
import { readMapsLink } from './fromMaps'

/** What came out of a link. Used by the form and by the links that were shared from another app. */
export interface ReadPost {
  site: Site
  link: string
  /** What the post says about itself. Null for a map link, and when it could not be read. */
  info: TikTokInfo | null
  /** What the form can be filled in with. Null when nothing could be read. */
  filled: Filled | null
  /** Why nothing came out of it: the sheet is not connected, its script is too old, the site does not let itself be read, or there was no answer. */
  why?: 'no sheet' | 'old script' | 'closed' | 'no answer'
}

/** A short map link says nothing by itself. Only the sheet's script can see where it leads. */
const isShort = (link: string) => /^https:\/\/(?:maps\.app\.goo\.gl|goo\.gl)\//i.test(link)
/** A script from before it could read a site says that it does not know the action, or that it has to be updated. */
const isOld = (e: unknown) => /unknown action|has to be updated/i.test(e instanceof Error ? e.message : '')

/** Reads one link. It never throws, and it changes nothing. */
export async function readLink(text: string, backend: Backend, knownAreas: string[], near: Point | null): Promise<ReadPost | null> {
  const found = findLink(text)
  if (!found) return null
  const nothing = (why: ReadPost['why']): ReadPost => ({ ...found, info: null, filled: null, why })
  try {
    if (found.site === 'maps') return !backend.expandMapsLink && isShort(found.link) ? nothing('no sheet') : await readMaps(found.link, backend, near).then((filled) => (filled ? { ...found, info: null, filled } : nothing('no answer')))
    // Instagram shows a post only to people who are logged in.
    if (found.site === 'instagram') return nothing('closed')
    if (!backend.tiktok) return nothing('no sheet')
    const read = found.site === 'youtube' ? backend.youtube : backend.tiktok
    if (!read) return nothing('old script')
    const info = await read(found.link)
    const says = info.caption || info.place || info.onScreen?.length || info.spoken
    return { ...found, info, filled: says ? await fillFromTikTok(info, backend, knownAreas, near) : null, ...(says ? {} : { why: 'no answer' as const }) }
  } catch (e) {
    return nothing(isOld(e) ? 'old script' : 'no answer')
  }
}

/** A map link names one place and where it is. Null when it says neither. */
async function readMaps(link: string, backend: Backend, near: Point | null): Promise<Filled | null> {
  const { name, spot, pinned } = await readMapsLink(backend, link, near)
  if (!name && !spot) return null
  // The directory knows what kind of place it is, which the link does not say.
  const d = name ? await loadDirectory(near, spot).catch(() => null) : null
  const around = spot && name ? (await searchDirectory(name, spot).catch(() => [])).find((c) => distance(c, spot) < 300) : undefined
  const category = guessCategory(name) ?? around?.category ?? null
  // A place that was looked up by its name has to have that name, and be the only one with it.
  const sure = Boolean(name && spot?.exact && sameName(spot.name.split(',')[0], name))
  if (d && sure && !pinned) await indexGently(d)
  // Without its own pin the link may only say where the map stood. The directory has to agree, and then its spot is the better one.
  const known = sure && !pinned && d && placeOf(d, name, null, near)
  const agreed = known && known.how === 'only' && known.spot && spot && distance(known.spot, spot) < 300 ? known.spot : null
  const clear = sure && (pinned || Boolean(agreed))
  return {
    name, others: [], hint: '', category, cuisine: category === 'activity' ? '' : cuisineIn(name), price: '', notes: '', hours: '', several: [], sure, clear,
    spot: spot && { ...spot, ...(agreed ? { lat: agreed.lat, lng: agreed.lng } : {}), address: spot.address || around?.address || '', city: spot.city || around?.city || '' },
  }
}
