import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { Asking, Pick, Settled } from '../components/DropsSheet'
import { guessCategory } from '../lib/caption'
import { load, save } from '../lib/device'
import { distance, type Point } from '../lib/geo'
import { tidyHours } from '../lib/hours'
import { youtubeId, type Site } from '../lib/links'
import { fold, hasLocation, idFrom, type Category, type Place } from '../lib/places'
import type { Filled } from './autofill'
import type { Backend, Drop, NewRow, Op } from './backend'
import { coverBlob, coverOf, rememberVideo } from './pictures'
import { readLink, type ReadPost } from './posts'
import type { ListStore } from './store'

/**
 * Links that were shared from another app while Dekat was closed. They wait with the sheet's script. Here each is read,
 * and what it says decides what becomes of it: a clear place goes on the list, and anything else is asked about.
 * A link is only taken from the script together with the places it brought, or when somebody threw it away.
 */
interface Kept {
  drop: Drop
  site: Site
  filled: Filled | null
  about?: string
  cover?: string
  video?: string
  /** What it became. Nothing yet means that somebody has to say. */
  became?: Became[]
  /** The script does not have it any more: it was undone here. */
  alone?: boolean
  at: number
}

interface Became {
  id: string
  name: string
  area: string
  before: boolean
  several: boolean
  /** The place was on the list and had no link, so it was given this one. */
  given?: boolean
}

export interface DropsNow {
  reading: number
  asking: Asking[]
  settled: Settled[]
}

const KEY = 'links'
const NOTHING: DropsNow = { reading: 0, asking: [], settled: [] }
const DAY = 24 * 3600_000
/** A post that gives no answer is tried again after this long, and after a few times somebody is asked. */
const AGAIN = 60_000
const TRIES = 3
const bare = (link: string) => link.replace(/[?#].*$/, '').replace(/\/$/, '')
/** What TikTok and Instagram put behind the question mark says who shared it. YouTube and Google Maps say there what it is. */
const sameLink = (a: string, b: string) => a === b || (/^https:\/\/[\w.-]*\b(?:tiktok|instagram)\.com\//i.test(a) && bare(a) === bare(b)) || (youtubeId(a) !== '' && youtubeId(a) === youtubeId(b))
/** Which sheet is connected. A question about a link of one list is not asked on another. */
const listNow = () => load<{ url?: string } | null>('connection', null)?.url ?? ''

/** The first words of a caption, without its tags. */
const begins = (caption = '') => caption.replace(/#[\p{L}\p{N}_]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
const plain = (s: string) => fold(s).replace(/[^\p{L}\p{N}]/gu, '')
/** The place on the list that this is. Another branch of the same shop is another place. */
function twinOf(places: Place[], { name, spot }: Pick): Place | undefined {
  const wanted = plain(name)
  return places.find((p) => {
    if (spot?.placeId && p.placeId === spot.placeId) return true
    if (wanted.length < 3 || (plain(p.name) !== wanted && plain(p.matchedName) !== wanted)) return false
    return !spot || !hasLocation(p) || p.confidence === 'low' || distance(p, spot) < 1500
  })
}

/** The row for a place that was read from a link. */
export function rowFrom(k: { link: string; filled: Filled | null }, pick: Pick, several: boolean, id: (c: Category) => string): NewRow {
  const { spot } = pick
  const f = several ? null : k.filled
  const category = (several ? (guessCategory(pick.name) ?? spot?.category) : (f?.category ?? spot?.category)) ?? k.filled?.category ?? 'food'
  const what = f?.cuisine.trim() ?? ''
  return {
    id: id(category), name: pick.name.trim().slice(0, 200), category, notes: f?.notes.trim() ?? '', source_link: k.link, visited: false, price_raw: f?.price.trim() ?? '',
    ...(tidyHours(f?.hours ?? '') ? { hours: tidyHours(f!.hours) } : {}),
    ...(category === 'food' || category === 'cafe' ? { cuisine: what } : { primary_type: what }),
    ...(spot
      ? {
          lat: spot.lat, lng: spot.lng, address: spot.address, area: spot.area, city: spot.city,
          google_name: spot.name, place_id: spot.placeId, geo_confidence: spot.exact ? 'high' : 'medium',
        }
      : { lat: '' as const, lng: '' as const, area: k.filled?.hint ?? '', geo_confidence: 'skipped' }),
  }
}

export class DropBox {
  /** Where one is, and the areas that are on the list already. Both help to read a post. */
  near: Point | null = null
  areas: string[] = []
  /** Called when a round of reading is over, with what went on the list by itself. */
  onAdded: (added: Settled[]) => void = () => {}

  private held: Kept[] = []
  private now: DropsNow = NOTHING
  private listeners = new Set<() => void>()
  /** Links that gave no answer: how often, and when last. */
  private failed = new Map<string, { times: number; at: number }>()
  /** What was told already. The message at the bottom may still offer Undo for it. */
  private gone = new Map<string, Kept>()
  private born = Date.now()
  /** Which time it was opened. What a closed one was still reading is thrown away. */
  private turn = 0
  private on = false
  private busy = false
  private later?: ReturnType<typeof setTimeout>

  constructor(private store: Pick_<ListStore>, private backend: Backend) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  get = () => this.now

  /** Begins to watch the list. Gives back what stops it. */
  open = () => {
    const turn = ++this.turn
    this.on = true
    const off = this.store.subscribe(this.look)
    this.look()
    return () => {
      off()
      if (turn !== this.turn) return
      this.turn++
      this.on = false
      clearTimeout(this.later)
    }
  }

  private look = () => {
    if (!this.on) return
    const { drops, who } = this.store.get()
    if (!drops || who) return this.publish()
    if (this.fresh()) {
      const there = new Set(drops.map((d) => d.id))
      const old = Date.now() - DAY
      // Somebody dealt with it on another phone, or it was told long ago.
      const next = this.kept.filter((k) => (k.became ? k.at > old : k.alone || there.has(k.drop.id)))
      if (next.length !== this.kept.length) this.keep(next)
    }
    this.publish()
    void this.read()
  }

  /** Whether the list was read since the app was opened. A copy kept on the phone may speak of links that are long gone. */
  private fresh = () => (this.store.get().readAt ?? 0) >= this.born

  private left(): Drop[] {
    if (!this.fresh()) return []
    const known = new Set(this.kept.map((k) => k.drop.id))
    return (this.store.get().drops ?? []).filter((d) => !known.has(d.id))
  }

  private async read() {
    if (this.busy) return
    this.busy = true
    const turn = this.turn
    const added: Settled[] = []
    try {
      while (turn === this.turn && navigator.onLine !== false) {
        const drop = this.left().find((d) => Date.now() - (this.failed.get(d.id)?.at ?? 0) > AGAIN)
        if (!drop) break
        const got = await readLink(drop.link, this.backend, this.areas, this.near).catch(() => null)
        if (turn !== this.turn) break
        // Another phone may have been quicker, or somebody saved it by hand meanwhile.
        if (!this.left().some((d) => d.id === drop.id)) continue
        if (got?.why === 'no answer') {
          const times = (this.failed.get(drop.id)?.times ?? 0) + 1
          this.failed.set(drop.id, { times, at: Date.now() })
          if (times < TRIES) {
            clearTimeout(this.later)
            this.later = setTimeout(this.look, AGAIN + 1000)
            continue
          }
        }
        const done = this.decide(drop, got)
        if (done) added.push(done)
      }
    } finally {
      this.busy = false
    }
    if (turn !== this.turn) return this.look()
    if (added.length) this.onAdded(added)
  }

  private decide(drop: Drop, got: ReadPost | null): Settled | null {
    const { info, filled } = got ?? { info: null, filled: null }
    const k: Kept = {
      drop, site: got?.site ?? 'tiktok', filled, at: Date.now(),
      ...(begins(info?.caption) ? { about: begins(info?.caption) } : {}), ...(info?.cover ? { cover: info.cover } : {}), ...(info?.kind === 'video' && info.id && got?.site === 'tiktok' ? { video: info.id } : {}),
    }
    const { places } = this.store.get()
    const seen = load<Record<string, string>>('videos', {})
    const same = places.find((p) => sameLink(drop.link, p.link) || (k.video && (p.link.includes(`/${k.video}`) || p.ids.some((id) => seen[id] === k.video))))
    if (same) {
      this.settle(k, [{ place: same }])
      return null
    }
    if (!filled?.clear || filled.several.length || !filled.name) {
      this.keep([...this.others(k), k])
      this.publish()
      return null
    }
    const [became] = this.settle(k, [{ pick: { name: filled.name, spot: filled.spot } }], true)
    return became.before ? null : { drop, ...became }
  }

  /**
   * Puts places on the list, or says which they are already, and then lets go of the link. `unasked`: nobody was asked, so the
   * sheet leaves the place out when another phone has dealt with the link. What a person picked is always written down.
   */
  private settle(k: Kept, all: ({ place: Place } | { pick: Pick })[], unasked = false) {
    const ops: Op[] = []
    const became: Became[] = []
    const several = all.length > 1
    const link = k.drop.link
    for (const one of all) {
      const there = 'place' in one ? one.place : twinOf(this.store.get().places, one.pick)
      if (there) {
        if (!there.link) ops.push({ type: 'update', ids: there.ids, patch: { source_link: link } })
        if (!became.some((b) => b.id === there.ids[0])) became.push({ id: there.ids[0], name: there.name, area: there.area, before: true, several, ...(there.link ? {} : { given: true }) })
        continue
      }
      const { pick } = one as { pick: Pick }
      // Two phones may find a shop a few steps apart, so where it is only counts when the post has two of that name.
      const names = (k.filled?.several ?? []).filter((x) => fold(x.name) === fold(pick.name))
      const row = rowFrom({ link, filled: k.filled }, pick, several || (k.filled?.several.length ?? 0) > 0, (c) => idFrom(c, [k.drop.id, fold(pick.name), ...(names.length > 1 ? [pick.spot?.lat.toFixed(3), pick.spot?.lng.toFixed(3)] : [])].join('|')))
      if (became.some((b) => b.id === row.id)) continue
      ops.push({ type: 'add', row, ...(unasked ? { drop: k.drop.id } : {}) })
      became.push({ id: row.id, name: row.name, area: row.area ?? '', before: false, several })
      rememberVideo(row.id, k.video)
      if (k.cover && k.site === 'tiktok') void coverBlob(k.cover).then((blob) => coverOf(row.id, blob, link)).catch(() => {})
    }
    if (!k.alone) ops.push({ type: 'dropped', ids: [k.drop.id] })
    // Kept first: the list tells everybody at once, and this link must not look unread then.
    this.keep([...this.others(k), { ...k, became, at: Date.now() }])
    this.store.changeAll(ops)
    this.publish()
    return became
  }

  private others = (k: Kept) => this.kept.filter((x) => x.drop.id !== k.drop.id)
  private find = (id: string) => this.kept.find((k) => k.drop.id === id)

  /** Somebody said which place it is, or ticked several. */
  add(a: Asking, picks: Pick[]): Settled[] {
    const k = this.find(a.drop.id)
    if (!k || !picks.length) return []
    return this.settle({ ...k, became: undefined }, picks.map((pick) => ({ pick }))).map((b) => ({ drop: k.drop, ...b }))
  }

  /**
   * Its places were saved through the form, so only the link is left. While others wait, their list says what this one became.
   * `more` is whether they do, and `back` brings the link back.
   */
  typed(a: Asking, rows: NewRow[]): { more: boolean; back: () => void } {
    const k = this.find(a.drop.id)
    if (!k) return { more: false, back: () => {} }
    const more = this.others(k).some((x) => !x.became)
    const became = rows.map((r): Became => ({ id: r.id, name: r.name, area: r.area ?? '', before: false, several: rows.length > 1 }))
    this.keep([...this.others(k), ...(more ? [{ ...k, became, at: Date.now() }] : [])])
    if (!k.alone) this.store.changeAll([{ type: 'dropped', ids: [k.drop.id] }])
    this.publish()
    return { more, back: () => this.back(k) }
  }

  /** Throws a link away. Gives back what brings it back. */
  skip(a: Asking): () => void {
    const k = this.find(a.drop.id)
    if (!k) return () => {}
    this.keep(this.others(k))
    if (!k.alone) this.store.changeAll([{ type: 'dropped', ids: [k.drop.id] }])
    this.publish()
    return () => this.back(k)
  }

  /** Takes the place off again. The link is asked about then, because it was the wrong place and not the wrong link. */
  undo(s: Settled) {
    const k = this.find(s.drop.id) ?? this.gone.get(s.drop.id)
    const one = k?.became?.find((b) => b.id === s.id)
    if (!k || !one) return
    const rest = k.became!.filter((b) => b !== one)
    // A place that stands in the table twice was given the link in every row of it.
    const same = one.given && this.store.get().places.find((p) => p.ids.includes(one.id) && p.link === k.drop.link)
    if (!one.before) this.store.change({ type: 'remove', id: one.id })
    else if (same) this.store.change({ type: 'update', ids: same.ids, patch: { source_link: '' }, took: k.drop.link })
    // One of several that is not wanted is not a question.
    if (one.several) {
      this.keep(this.kept.flatMap((x) => (x.drop.id !== k.drop.id ? [x] : rest.length ? [{ ...k, became: rest }] : [])))
      this.publish()
    } else this.back(k)
  }

  private back(k: Kept) {
    this.gone.delete(k.drop.id)
    this.keep([...this.others(k), { ...k, became: undefined, alone: true, at: Date.now() }])
    this.publish()
  }

  /** What was told is told once. */
  told() {
    for (const k of this.kept) if (k.became) this.gone.set(k.drop.id, k)
    this.keep(this.kept.filter((k) => !k.became))
    this.publish()
  }

  /** Always as the phone has it, because a second window may have written there. A phone that keeps nothing still has this window's own. */
  private get kept(): Kept[] {
    const there = load<{ of: string; all: Kept[] } | null>(KEY, null)
    return !there ? this.held : there.of === listNow() ? there.all : []
  }

  private keep(next: Kept[]) {
    this.held = next
    save(KEY, { of: listNow(), all: next })
  }

  private publish() {
    const { drops, who, places } = this.store.get()
    if (!drops || who) {
      if (this.now !== NOTHING) this.tell(NOTHING)
      return
    }
    const there = new Set(places.flatMap((p) => p.ids))
    const asking = this.kept.filter((k) => !k.became).map(({ drop, site, filled, about, cover }): Asking => ({ drop, site, filled, ...(about ? { about } : {}), ...(cover ? { cover } : {}) }))
    const settled = this.kept.flatMap((k) => (k.became ?? []).filter((b) => there.has(b.id)).map(({ id, name, area, before }): Settled => ({ drop: k.drop, id, name, area, before })))
    const next: DropsNow = { reading: this.left().length, asking, settled }
    if (JSON.stringify(next) !== JSON.stringify(this.now)) this.tell(next)
  }

  private tell(next: DropsNow) {
    this.now = next
    for (const fn of this.listeners) fn()
  }
}

type Pick_<T extends { get: unknown; subscribe: unknown; change: unknown; changeAll: unknown }> = { [K in 'get' | 'subscribe' | 'change' | 'changeAll']: T[K] }

const noStore = { subscribe: () => () => {}, get: () => NOTHING }

/** The links of the list that is open. Null while there is no sheet to send any. */
export function useDrops(store: ListStore, backend: Backend, live: boolean): DropsNow & { box: DropBox | null } {
  const box = useMemo(() => (live ? new DropBox(store, backend) : null), [store, backend, live])
  useEffect(() => box?.open(), [box])
  const now = useSyncExternalStore((box ?? noStore).subscribe, (box ?? noStore).get)
  return { ...now, box }
}
