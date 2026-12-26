import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Backend } from '../data/backend'
import { keepLook, keptLooks, locateFinds, lookFor, toFind, TOPICS, type Find, type Look, type Topic } from '../data/finds'
import { load, save } from '../lib/device'
import type { Point } from '../lib/geo'
import { isOver } from '../lib/visits'

/** Whether the sheet can search: not asked yet, no key, or ready. */
export type Search = 'unknown' | 'off' | 'on'

/** What is trending, one topic at a time: kept on the phone, and only looked up when asked, because each look costs money. */
export function useTrending(backend: Backend, near: Point | null, open: boolean, onDone: (topic: Topic, count: number) => void) {
  const [looks, setLooks] = useState(keptLooks)
  const [starter, setStarter] = useState<Look[]>([])
  const [search, setSearch] = useState<Search>(() => (backend.trending ? load<Search>('trends', 'unknown') : 'off'))
  const [busy, setBusy] = useState<Topic[]>([])
  const [problem, setProblem] = useState<Partial<Record<Topic, string>>>({})
  const [passed, setPassed] = useState<string[]>(() => load('passed', []))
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

  const look = useCallback(async (topic: Topic, area: string, again: boolean) => {
    setBusy((b) => [...b, topic])
    setProblem((p) => ({ ...p, [topic]: undefined }))
    try {
      const got = await lookFor(backend, topic, area, again)
      if (got === 'off') return note('off')
      const placed = { ...got, places: await locateFinds(got.places, backend, at.current) }
      keepLook(placed)
      setLooks(keptLooks())
      onDone(topic, placed.places.length)
    } catch (e) {
      setProblem((p) => ({ ...p, [topic]: e instanceof Error ? e.message : 'That did not work.' }))
    } finally {
      setBusy((b) => b.filter((t) => t !== topic))
    }
  }, [backend, onDone])

  const shelf = useMemo(() => {
    const out = {} as Record<Topic, { look: Look | undefined; mine: boolean; finds: Find[] }>
    for (const t of TOPICS) {
      const look = looks[t] ?? starter.find((l) => l.topic === t)
      out[t] = { look, mine: Boolean(looks[t]), finds: (look?.places ?? []).filter((p) => !isOver(p.until ?? '')).map((p) => toFind(p, t)) }
    }
    return out
  }, [looks, starter])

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
