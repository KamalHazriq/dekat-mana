import { fold, newId, type Place } from '../lib/places'
import type { Point } from '../lib/geo'
import { KINDS, matcher } from '../lib/match'
import type { Backend, Candidate, FreshRow, NewRow, Op } from './backend'
import { searchDirectory } from './directory'

/** One new name from the person's own tabs, with what the app makes of it. */
export interface InboxRow {
  item: FreshRow
  /** The place it seems to be already, under another name. */
  same: Place | null
  /** The tab already has a row for that place, so this one says it twice. */
  repeat?: boolean
}

/** Pairs new names with places already on the list. One place answers for one row of a tab, closest match first. */
export function sortInbox(fresh: FreshRow[], places: Place[], tabs: Record<string, string[]>): InboxRow[] {
  const find = matcher(places)
  const taken = new Map(Object.entries(tabs).map(([t, ids]) => [t, new Set(ids)]))
  const out = fresh.map((item): InboxRow => ({ item, same: null }))
  let open = out
  // A place given to a closer match frees nothing up, so the losers look again at what is left.
  for (let round = 0; round < 4 && open.length; round++) {
    const hits = open
      .map((row) => {
        const used = taken.get(row.item.tab)
        const hit = find(row.item, (p) => (KINDS[row.item.category] ?? []).includes(p.category) && !p.ids.some((id) => used?.has(id)))
        return { row, hit }
      })
      .filter((x) => x.hit)
      .sort((a, b) => b.hit!.score - a.hit!.score)
    const lost: InboxRow[] = []
    for (const { row, hit } of hits) {
      const used = taken.get(row.item.tab) ?? new Set<string>()
      taken.set(row.item.tab, used)
      if (hit!.place.ids.some((id) => used.has(id))) {
        lost.push(row)
        continue
      }
      hit!.place.ids.forEach((id) => used.add(id))
      row.same = hit!.place
    }
    open = lost
  }
  // What is left over may be a second row for a place the same tab already has.
  for (const row of out) {
    if (row.same) continue
    const hit = find(row.item, (p) => (KINDS[row.item.category] ?? []).includes(p.category))
    if (hit && hit.score >= 0.85) Object.assign(row, { same: hit.place, repeat: true })
  }
  return out
}

/** Whether a row still says what the app has, or the person has since written it better. */
export function linkOps({ item, same, repeat }: InboxRow & { same: Place }): Op[] {
  const patch = {
    ...(fold(item.name) !== fold(same.name) && item.tab !== 'Foodies' ? { name: item.name } : {}),
    ...(item.area && !same.area ? { area: item.area } : {}),
    ...(item.price && item.price !== same.price ? { price_raw: item.price } : {}),
    ...(item.link && !same.link ? { source_link: item.link } : {}),
  }
  const link: Op = { type: 'link', tab: item.tab, keys: [item.key], id: same.ids[0] }
  return Object.keys(patch).length && !repeat ? [link, { type: 'update', ids: same.ids, patch }] : [link]
}

const key = (s: string) => fold(s).replace(/[^\p{L}\p{N}]/gu, '')

/** Finds where a new name is: the shop itself, or failing that the area typed beside it. */
export async function locate(item: FreshRow, backend: Backend, near: Point | null): Promise<{ spot: Candidate; sure: 'high' | 'medium' | 'low' } | null> {
  const own = await searchDirectory(item.name, near).catch(() => [])
  const same = own.find((c) => key(c.name) === key(item.name)) ?? (own.length === 1 && key(own[0].name).startsWith(key(item.name)) ? own[0] : undefined)
  if (same) return { spot: same, sure: own.filter((c) => key(c.name) === key(same.name)).length > 1 ? 'medium' : 'high' }
  if (!backend.lookup) return null
  const full = (await backend.lookup([item.name, item.area].filter(Boolean).join(', '), near).catch(() => []))[0]
  if (full?.exact) return { spot: full, sure: 'medium' }
  const area = item.area && !/various|anywhere|home/i.test(item.area) ? (await backend.lookup(item.area.split(/\s*[/@]\s*/)[0], near).catch(() => []))[0] : undefined
  const guess = area ?? full
  return guess ? { spot: guess, sure: 'low' } : null
}

export function newRow(item: FreshRow, found: { spot: Candidate; sure: string } | null): Op {
  const food = item.category === 'food' || item.category === 'cafe'
  const category = food && found?.spot.category === 'cafe' ? 'cafe' : item.category
  const row: NewRow = {
    id: newId(category), name: item.name, category, area: item.area || found?.spot.area || '', city: found?.spot.city ?? '',
    source_link: item.link, price_raw: item.price, visited: item.done, ...(food ? { cuisine: item.what } : { primary_type: item.what }),
    ...(found
      ? { lat: found.spot.lat, lng: found.spot.lng, address: found.spot.address, google_name: found.spot.name, place_id: found.spot.placeId, geo_confidence: found.sure }
      : { lat: '', lng: '', geo_confidence: 'skipped' }),
  }
  return { type: 'add', row, from: { tab: item.tab, key: item.key } }
}
