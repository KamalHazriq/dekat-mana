import { ExternalLink, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Backend } from '../data/backend'
import { loadDirectory, searchDirectory, searchWithArea } from '../data/directory'
import { fromCandidate, type Find } from '../data/finds'
import { googleKey, loadGoogle, refused } from '../data/google'
import { distance, type Point } from '../lib/geo'
import { sameName } from '../lib/match'
import { mapsSearchUrl } from '../lib/maps'
import { hasLocation, type Place } from '../lib/places'
import { FindRow } from './FindRow'
import type { Away } from './PlaceCard'
import { Button, heading } from './ui'

const known = (f: Find, places: Place[]) =>
  places.some((p) => (f.placeId !== '' && p.placeId === f.placeId) || (hasLocation(p) && f.lat !== null && f.lng !== null && distance(p, { lat: f.lat, lng: f.lng }) < 250 && sameName(p.name, f.name)))

/** The second half of a search: places that are not on the list, from the directory on the phone, and further away when asked. */
export function Elsewhere({ query, alone, places, backend, near, awayOf, onFound, onOpen, onSave }: {
  query: string
  /** Nothing on the list matched, so these are the only answers. */
  alone: boolean
  places: Place[]
  backend: Backend
  near: Point | null
  awayOf: (f: Find) => Away | null
  onFound: (f: Find[]) => void
  onOpen: (f: Find) => void
  onSave: (f: Find) => void
}) {
  const [found, setFound] = useState<Find[]>([])
  const [asking, setAsking] = useState(false)
  /** The words every search has finished for. */
  const [done, setDone] = useState('')
  /** The words that could still be looked for further away, and the ones where that got no answer. */
  const [more, setMore] = useState('')
  const [silent, setSilent] = useState('')
  /** Search was pressed on the keyboard, perhaps before the phone's own search was done. */
  const pressed = useRef('')
  /** What the last search belongs to, so a late answer to older words is dropped. */
  const turn = useRef(0)
  const words = query.trim()
  const show = (list: Find[]) => {
    setFound(list)
    onFound(list)
  }
  useEffect(() => void loadDirectory(near).catch(() => {}), [])
  /** Asks OpenStreetMap, or Google through the sheet. Their rules allow one search for a tap and none while typing, so nothing here runs by itself. */
  async function further(own = found) {
    if (!backend.lookup || asking) return
    const mine = ++turn.current
    setMore('')
    setSilent('')
    setAsking(true)
    const got = await backend.lookup(words, near).catch(() => null)
    if (mine !== turn.current) return
    setAsking(false)
    if (!got) {
      setSilent(words)
      return setMore(words)
    }
    const extra = got.filter((c) => c.name).map((c) => fromCandidate(c, words))
    show([...own, ...extra.filter((m) => !own.some((o) => o.ids[0] === m.ids[0] || sameName(o.name, m.name)))].slice(0, 8))
  }
  const ask = useRef(further)
  ask.current = further
  const waiting = useRef('')
  waiting.current = more
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || (e.target as HTMLInputElement).type !== 'search') return
      pressed.current = words
      if (waiting.current === words) void ask.current()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [words])
  useEffect(() => {
    turn.current++
    setAsking(false)
    setMore('')
    if (words.length < 3) return show([])
    let off = false
    const quick = setTimeout(async () => {
      const own = (await searchWithArea(words, near).catch(() => [])).slice(0, 8).map((c) => fromCandidate(c, words))
      if (off) return
      show(own)
      setDone(words)
      // Looking further is only offered when it can add something.
      if (own.length >= 3 || !backend.lookup || !navigator.onLine) return
      setMore(words)
      if (pressed.current === words) void ask.current(own)
    }, 160)
    return () => {
      off = true
      turn.current++
      clearTimeout(quick)
    }
  }, [words, near?.lat.toFixed(2), near?.lng.toFixed(2), backend])

  if (words.length < 3) return null
  const fresh = found.filter((f) => !known(f, places))
  return (
    <section>
      <h2 className={alone ? 'sr-only' : `px-5 pt-4 ${heading}`}>Not on your list</h2>
      <ul className="card mx-2 mt-2 overflow-clip empty:hidden">{fresh.map((f) => <FindRow key={f.ids[0]} find={f} away={awayOf(f)} saved={false} onOpen={() => onOpen(f)} onSave={() => onSave(f)} />)}</ul>
      {!fresh.length && done === words && !asking && silent !== words && <p className={`px-5 pb-1 text-muted ${alone ? 'pt-5' : 'pt-1'}`}>{found.length ? 'The others we know of are on your list already.' : more === words ? 'Not among the places this phone knows.' : navigator.onLine ? 'No other place by that name. Try fewer words, or an area.' : 'You are offline, so only places on this phone can be found.'}</p>}
      {asking && <div className="px-5 py-3" role="status"><span className="sr-only">Searching</span><div className="waiting h-12 rounded-ui" /></div>}
      {silent === words && <p role="alert" className="px-5 pt-3 text-warn">The search did not answer. Try again in a moment.</p>}
      {more === words && <div className="px-2 pt-2"><Button className="w-full" onClick={() => void further()}><Search className="size-5" aria-hidden="true" /> Look further</Button></div>}
      {googleKey() && <GoogleSearch query={words} near={near} onPick={(f) => { show([f, ...found.filter((x) => x.ids[0] !== f.ids[0])]); onOpen(f) }} />}
      <a href={mapsSearchUrl(words)} target="_blank" rel="noopener noreferrer" className="card mx-2 mt-2 flex min-h-15 items-center gap-3.5 px-4 py-3 active:opacity-70">
        <ExternalLink className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <span className="leading-snug"><b>Search Google Maps for “{words}”</b><span className="block text-[0.9375rem] text-muted">Then share the place back here to save it</span></span>
      </a>
    </section>
  )
}

/**
 * Google's own live results with its ratings, drawn by Google. Needs the person's key.
 * Of a result that is tapped only Google's id may be kept, so its name and position
 * come from the open directory, or else from what was typed.
 */
function GoogleSearch({ query, near, onPick }: { query: string; near: Point | null; onPick: (f: Find) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [trouble, setTrouble] = useState('')
  // Every search with a key can cost money, so it waits until the typing has clearly stopped.
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSettled(query), 900)
    return () => clearTimeout(t)
  }, [query])
  useEffect(() => {
    if (settled.length < 3) return
    let gone = false
    const no = () => setTrouble('Google did not accept your key. Check it in settings.')
    refused.add(no)
    loadGoogle()
      .then(() => {
        if (gone || !box.current) return
        const list = document.createElement('gmp-place-search')
        const ask = document.createElement('gmp-place-text-search-request') as HTMLElement & { textQuery?: string; locationBias?: object; maxResultCount?: number }
        ask.textQuery = settled
        ask.maxResultCount = 6
        if (near) ask.locationBias = { center: near, radius: 12_000 }
        list.append(ask, document.createElement('gmp-place-all-content'))
        list.setAttribute('selectable', '')
        list.addEventListener('gmp-select', (e) => {
          const { id, location } = (e as Event & { place?: { id?: string; location?: { lat: () => number; lng: () => number } } }).place ?? {}
          if (!id) return
          const spot = location ? { lat: location.lat(), lng: location.lng() } : null
          void searchDirectory(settled, spot ?? near).catch(() => []).then((own) => {
            const same = own.find((c) => spot !== null && distance(c, spot) < 150)
            const typed = settled.replace(/(^|\s)\S/g, (x) => x.toUpperCase())
            onPick(same ? { ...fromCandidate(same, settled), placeId: id } : { ...fromCandidate({ name: typed, address: '', lat: 0, lng: 0, placeId: id, area: '', city: '', exact: false }, typed), ids: [`find:${id}`], lat: null, lng: null, matchedName: '', confidence: 'none' })
          })
        })
        list.addEventListener('gmp-error', no)
        list.style.width = '100%'
        box.current.replaceChildren(list)
      })
      .catch(() => setTrouble('Google’s results need a signal.'))
    return () => {
      gone = true
      refused.delete(no)
    }
  }, [settled])
  return (
    <div className="px-5 py-3">
      <h3 className={`mb-2 ${heading}`}>Live from Google</h3>
      <div ref={box} />
      {trouble && <p className="text-muted">{trouble}</p>}
    </div>
  )
}
