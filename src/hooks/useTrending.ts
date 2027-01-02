import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BackendError, type Backend } from '../data/backend'
import { earlierFinds, keepLook, keptLooks, locateFinds, lookFor, toFind, TOPICS, type Find, type Look, type RawFind, type Topic } from '../data/finds'
import { load, save } from '../lib/device'
import { starterFor } from '../data/nearby'
import type { Point } from '../lib/geo'
import { isOver } from '../lib/visits'

/** Whether the sheet can search: not asked yet, no key, or ready. */
export type Search = 'unknown' | 'off' | 'on'

/** Looks that were asked for and not heard back from, so closing the app in the middle does not waste one. */
interface Asked {
  topic: Topic
  area: string
  at: number
}
const asked = () => load<Asked[]>('looking', []).filter((a) => Date.now() - a.at < 5 * 3_600_000)

/** What is trending, one topic at a time: kept on the phone, and only looked up when asked, because each look costs money. */
export function useTrending(backend: Backend, near: Point | null, open: boolean, onDone: (topic: Topic, count: number) => void) {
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

  // A first collection comes with the app, so the page is never empty.
  useEffect(() => {
    if (open && !starter.length) void import('../data/starter').then((m) => setStarter(m.STARTER), () => {})
  }, [open])
  // Free to ask: whether a key has been added since last time.
  useEffect(() => {
    if (!open || !backend.trending) return
    backend.trending('food', 'Kuala Lumpur', { peek: true }).then(
      (r) => note(r.state === 'off' ? 'off' : 'on'),
      (e) => e?.code === 'bad_request' && note('off'),
    )
  }, [open, backend])
  function note(s: Search) {
    setSearch(s)
    save('trends', s)
  }

  const look = useCallback(async (topic: Topic, area: string, again: boolean | 'resume') => {
    setBusy((b) => [...b, topic])
    if (again !== 'resume') save('looking', [...asked().filter((a) => a.topic !== topic), { topic, area, at: Date.now() }])
    let heard = true
    setProblem((p) => ({ ...p, [topic]: undefined }))
    try {
      const got = await lookFor(backend, topic, area, again)
      if (got === 'off') return note('off')
      if (got === 'none') return
      const placed = { ...got, places: await locateFinds(got.places, backend, at.current) }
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
    if (backend.trending) for (const a of asked()) void look(a.topic, a.area, 'resume')
  }, [backend])

  const shelf = useMemo(() => {
    const out = {} as Record<Topic, { look: Look | undefined; mine: boolean; finds: Find[] }>
    for (const t of TOPICS) {
      const first = starterFor(starter, t, around)
      const mine = looks[t]
      const look = mine ?? first
      const before = mine ? earlierFinds(mine, [{ ...mine, places: [] }, first]) : []
      const on = (p: RawFind) => !isOver(p.until ?? '')
      out[t] = { look, mine: Boolean(mine), finds: [...(look?.places ?? []).filter(on).map((p) => toFind(p, t)), ...before.filter(on).map((p) => toFind(p, t, true))] }
    }
    return out
  }, [looks, starter, around])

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
  return { shelf, search, busy, problem, look, passed, pass, unpass }
}
