import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackendError, type Backend } from '../data/backend'
import { earlierFinds, keepLook, keptLooks, locateFinds, lookFor, toFind, TOPICS, type Find, type Look, type RawFind, type Topic } from '../data/finds'
import { load, save } from '../lib/device'
import { squaresBy } from '../data/directory'
import { placesNearby, ROUND, starterFor } from '../data/nearby'
import { distance, type Point } from '../lib/geo'
import { isOver } from '../lib/visits'

/** Whether the sheet can search: not asked yet, no key, or ready. */
export type Search = 'unknown' | 'off' | 'on'

/** Looks that were asked for and not heard back from, so closing the app in the middle does not waste one. */
interface Asked {
  topic: Topic
  area: string
  at: number
  /** Where they were then. They may be somewhere else when the answer comes. */
  near?: Point | null
}
const asked = () => load<Asked[]>('looking', []).filter((a) => Date.now() - a.at < 5 * 3_600_000)

/** Another part of the country with a list of its own, to look at before a trip. */
export interface Elsewhere {
  /** "Klang Valley", where a list says "the Klang Valley". */
  name: string
  area: string
  middle: Point
}

/** The middle of where a look is for. One kept from before that was written down has the middle of its places. */
function middleOf(l: Look): Point | undefined {
  if (l.middle) return l.middle
  const at = l.places.filter((p) => typeof p.lat === 'number' && typeof p.lng === 'number')
  const mid = (ns: number[]) => ns.sort((a, b) => a - b)[Math.floor(ns.length / 2)]
  return at.length ? { lat: mid(at.map((p) => p.lat!)), lng: mid(at.map((p) => p.lng!)) } : undefined
}
const within = (a: Point, b: Point | undefined) => b !== undefined && distance(a, b) <= ROUND

/**
 * What is trending, one topic at a time: kept on the phone, and only looked up when asked, because each look costs money.
 * `area` is what the town around them is called, or ''. `finding` says that the phone is still working out where it is, and then
 * no list is shown, because the first one would be a guess.
 */
export function useTrending({ backend, near, finding, area, open, onDone }: { backend: Backend; near: Point | null; finding: boolean; area: string; open: boolean; onDone: (topic: Topic, count: number) => void }) {
  const [looks, setLooks] = useState(keptLooks)
  const [starter, setStarter] = useState<Look[]>([])
  const [search, setSearch] = useState<Search>(() => (backend.trending ? load<Search>('trends', 'unknown') : 'off'))
  const [busy, setBusy] = useState<Topic[]>([])
  const [problem, setProblem] = useState<Partial<Record<Topic, string>>>({})
  const [passed, setPassed] = useState<string[]>(() => load('passed', []))
  /** Where they are, to about a kilometre, so that a step to the side does not deal the list again. */
  const around = useMemo<Point | null>(() => near && { lat: near.lat, lng: near.lng }, [near?.lat.toFixed(2), near?.lng.toFixed(2)])
  const at = useRef(near)
  at.current = near
  /** The other area that is being looked at, by its name. '' is where they are. */
  const [away, setAway] = useState('')

  // A first collection comes with the app, so the page is never empty.
  useEffect(() => {
    if (open && !starter.length) void import('../data/starter').then((m) => setStarter(m.STARTER), () => {})
  }, [open])
  // Free to ask: whether a key has been added since last time.
  useEffect(() => {
    if (!open || !backend.trending) return
    backend.trending('food', area || 'Malaysia', { peek: true }).then(
      (r) => note(r.state === 'off' ? 'off' : 'on'),
      (e) => e?.code === 'bad_request' && note('off'),
    )
  }, [open, backend])
  function note(s: Search) {
    setSearch(s)
    save('trends', s)
  }

  const look = useCallback(async (topic: Topic, area: string, again: boolean | 'resume', from: Point | null = at.current) => {
    const spot = from && { lat: from.lat, lng: from.lng }
    setBusy((b) => [...b, topic])
    if (again !== 'resume') save('looking', [...asked().filter((a) => a.topic !== topic), { topic, area, at: Date.now(), near: spot }])
    let heard = true
    setProblem((p) => ({ ...p, [topic]: undefined }))
    try {
      const got = await lookFor(backend, topic, area, again)
      if (got === 'off') return note('off')
      if (got === 'none') return
      const placed = { ...got, places: await locateFinds(got.places, backend, spot), ...(spot ? { middle: spot } : {}) }
      keepLook(placed)
      setLooks(keptLooks())
      onDone(topic, placed.places.length)
    } catch (e) {
      heard = !(e instanceof BackendError && e.code === 'offline')
      setProblem((p) => ({ ...p, [topic]: e instanceof Error ? e.message : 'That did not work.' }))
    } finally {
      if (heard) save('looking', asked().filter((a) => a.topic !== topic))
      setBusy((b) => b.filter((t) => t !== topic))
    }
  }, [backend, onDone])
  // The app was closed while the sheet was still looking. Asking how that went is free.
  useEffect(() => {
    if (backend.trending) for (const a of asked()) void look(a.topic, a.area, 'resume', a.near ?? null)
  }, [backend])

  /** The areas with a list that are another trip from here. */
  const elsewhere = useMemo<Elsewhere[]>(() => {
    const out: Elsewhere[] = []
    const add = (l: Look, middle: Point) => void out.push({ name: l.area.replace(/^the /i, ''), area: l.area, middle })
    for (const l of starter) if (l.middle && !out.some((o) => o.area === l.area)) add(l, l.middle)
    // The nearest one is for here, when it is near enough. Its neighbours are a trip, however short.
    const near = around && out.filter((o) => within(around, o.middle)).sort((a, b) => distance(around, a.middle) - distance(around, b.middle))[0]
    if (near) out.splice(out.indexOf(near), 1)
    // A look of their own belongs to the area that is there already, if there is one.
    for (const t of TOPICS) {
      const own = looks[t], middle = own && middleOf(own)
      if (own && middle && !(around && within(around, middle)) && !out.some((o) => within(o.middle, middle))) add(own, middle)
    }
    return around ? out.sort((a, b) => distance(around, a.middle) - distance(around, b.middle)) : out
  }, [looks, starter, around])
  /** Whoever has got there by now is simply here. */
  const there = elsewhere.find((e) => e.name === away)

  const shelf = useMemo(() => {
    const spot = there?.middle ?? around
    const out = {} as Record<Topic, { look: Look | undefined; mine: boolean; finds: Find[]; /** The sights that stand below a look of their own, by id. */ worth: ReadonlySet<string> }>
    for (const t of TOPICS) {
      const first = there ? starter.find((l) => l.topic === t && l.area === there.area) : spot || !finding ? starterFor(starter, t, spot) : undefined
      const own = looks[t]
      const middle = own && middleOf(own)
      // One of their own from another part of the country must not stand before what is here.
      const mine = own && (spot ? (middle ? within(spot, middle) : !there && own.area === area) : !finding) ? own : undefined
      const look = mine ?? first
      const before = mine ? earlierFinds(mine, [{ ...mine, places: [] }, first?.sights ? undefined : first]).filter((p) => !spot || typeof p.lat !== 'number' || within(spot, { lat: p.lat, lng: p.lng! })) : []
      const on = (p: RawFind) => !isOver(p.until ?? '')
      const finds = [...(look?.places ?? []).filter(on).map((p) => toFind(p, t)), ...before.filter(on).map((p) => toFind(p, t, true))]
      const sights = (mine && first?.sights ? first.places : []).filter(on).map((p) => toFind(p, t)).filter((f) => !finds.some((x) => x.ids[0] === f.ids[0]))
      out[t] = { look, mine: Boolean(mine), finds: [...finds, ...sights], worth: new Set(sights.map((f) => f.ids[0])) }
    }
    return out
  }, [looks, starter, around, there, finding, area])

  function pass(ids: string[]) {
    const next = [...new Set([...passed, ...ids])].slice(-300)
    setPassed(next)
    save('passed', next)
  }
  function unpass(ids: string[]) {
    const next = passed.filter((x) => !ids.includes(x))
    setPassed(next)
    save('passed', next)
  }
  return { shelf, search, busy, problem, look, passed, pass, unpass, elsewhere, there, go: setAway }
}

export interface Around {
  state: 'loading' | 'ready' | 'no signal'
  finds: Find[]
  again: () => void
}

/** Real places around a point, from the directory on the phone. Nobody says that they are good. */
export function useAround(topic: Topic, here: Point | null, open: boolean): Around {
  const [got, setGot] = useState<{ topic: Topic; at: Point; state: Around['state']; finds: Find[] } | null>(null)
  const [turn, setTurn] = useState(0)
  const key = here ? `${here.lat.toFixed(2)},${here.lng.toFixed(2)}` : ''
  useEffect(() => {
    if (!here || !open) return
    let off = false
    const at = { lat: here.lat, lng: here.lng }
    // A list that is still about here stays while the next one is made.
    setGot((old) => (old && old.topic === topic && old.state === 'ready' && distance(old.at, at) < 5_000 ? old : { topic, at, state: 'loading', finds: [] }))
    const end = (state: Around['state'], finds: Find[]) => off || setGot({ topic, at, state, finds })
    void placesNearby(topic, at).then(async (finds) => {
      if (finds.length) return end('ready', finds)
      // The directory leaves out what it could not fetch without a word. Nothing around and no signal are not the same.
      const files = squaresBy(at)
      const reached = !files.length || (navigator.onLine && (await fetch(`./places/my/${files[0]}.txt`, { method: 'HEAD' }).then((r) => r.ok, () => false)))
      end(reached ? 'ready' : 'no signal', [])
    }, () => end('no signal', []))
    return () => {
      off = true
    }
  }, [topic, key, open, turn])
  const again = useCallback(() => setTurn((n) => n + 1), [])
  const failed = got?.state === 'no signal'
  useEffect(() => {
    if (!failed) return
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [failed, again])
  return here && got?.topic === topic ? { state: got.state, finds: got.finds, again } : { state: 'loading', finds: NONE, again }
}
const NONE: Find[] = []
