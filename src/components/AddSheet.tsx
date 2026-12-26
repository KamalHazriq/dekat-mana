import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Backend, Candidate, NewRow } from '../data/backend'
import { loadDirectory, searchDirectory } from '../data/directory'
import { readMapsLink } from '../data/fromMaps'
import { findTikTokLink, guessCategory, guessPlace } from '../lib/caption'
import { load, save as keep } from '../lib/device'
import { findMapsLink } from '../lib/maps'
import { distance, formatDistance, type Point } from '../lib/geo'
import { fold, findDuplicate, newId, type Category, type Place } from '../lib/places'
import { LocationFinder } from './LocationFinder'
import { Button, Choice, field, Sheet } from './ui'

const TYPES: { value: Category; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'activity', label: 'Activity' },
  { value: 'date', label: 'Date' },
]

interface Draft {
  name: string
  hint: string
  category: Category
  notes: string
  link: string
  caption: string
  spot: Candidate | null
}

/** iPhones often close a web app while you are in TikTok copying a link. The half-filled form is kept. */
export const hasDraft = () => load<Draft | null>('draft', null) !== null

export function AddSheet({
  backend, places, knownAreas, here, near, startAs, canPaste, onSave, onClose,
}: {
  backend: Backend
  places: Place[]
  knownAreas: string[]
  here: Point | null
  near: Point | null
  startAs: Category
  canPaste: boolean
  onSave: (row: NewRow) => void
  onClose: () => void
}) {
  const id = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const [draft] = useState(() => load<Draft | null>('draft', null))
  const [name, setName] = useState(draft?.name ?? '')
  const [hint, setHint] = useState(draft?.hint ?? '')
  const [category, setCategory] = useState<Category>(draft?.category ?? startAs)
  const [notes, setNotes] = useState(draft?.notes ?? '')
  const [link, setLink] = useState(draft?.link ?? '')
  const [caption, setCaption] = useState(draft?.caption ?? '')
  const [reading, setReading] = useState(false)
  const [message, setMessage] = useState('')
  const [spot, setSpot] = useState<Candidate | null>(draft?.spot ?? null)
  const latest = useRef(0)
  const [ideas, setIdeas] = useState<Candidate[]>([])

  useEffect(() => void loadDirectory().catch(() => {}), [])
  // The directory is on the phone, so it can answer while the name is being typed.
  useEffect(() => {
    if (spot || reading || name.trim().length < 3) return setIdeas([])
    let off = false
    const t = setTimeout(() => {
      searchDirectory([name, hint].filter(Boolean).join(' '), near)
        .then((got) => (got.length || !hint ? got : searchDirectory(name, near)))
        .then((got) => off || setIdeas(got.slice(0, 5)), () => {})
    }, 120)
    return () => {
      off = true
      clearTimeout(t)
    }
  }, [name, hint, spot, reading])

  function choose(c: Candidate | null) {
    setSpot(c)
    if (!c) return
    setIdeas([])
    // "village park" becomes "Village Park Restaurant", but a name of their own is left alone.
    if (c.name && fold(c.name).includes(fold(name.trim()))) setName(c.name)
    if (c.category) setCategory(c.category)
  }

  useEffect(() => {
    const started = name.trim() || notes.trim() || link || spot
    keep('draft', started ? { name, hint, category, notes, link, caption, spot } : null)
  }, [name, hint, category, notes, link, caption, spot])

  useEffect(() => {
    if (draft?.link && !draft.name && !draft.caption) void onText(draft.link)
  }, [])

  function finish(then: () => void) {
    keep('draft', null)
    then()
  }

  const twin = useMemo(() => findDuplicate(places, name, spot?.placeId ?? ''), [places, name, spot])

  function useCaption(text: string) {
    const guess = guessPlace(text, knownAreas)
    setCaption(text)
    setName(guess.name)
    setHint(guess.hint)
    const kind = guessCategory(text)
    if (kind) setCategory(kind)
    setMessage(
      guess.name ? 'Name taken from the caption. Check that it is right.' : 'The caption does not name the place. Type it in.',
    )
  }

  async function onText(text: string) {
    const maps = findMapsLink(text)
    if (maps && (backend.expandMapsLink || maps.length > 60)) return onMapsLink(maps)
    const tiktok = findTikTokLink(text)
    if (!tiktok) {
      // A pasted caption, not a name.
      if (text.length > 60 && /[#📍📌]|lokasi|location/iu.test(text)) return useCaption(text)
      setName(text)
      return
    }
    const turn = ++latest.current
    setLink(tiktok)
    setName('')
    setCaption('')
    if (!backend.tiktok) {
      setMessage('Link kept. This version cannot read TikTok captions, so type the name.')
      return
    }
    setReading(true)
    setMessage('Reading the caption…')
    try {
      const info = await backend.tiktok(tiktok)
      if (turn !== latest.current) return
      if (info.caption) useCaption(info.caption)
      else if (info.kind === 'photo') setMessage('Link kept. TikTok hides the caption on photo posts, so type the name or paste the caption.')
      else setMessage('Link kept, but its caption could not be read. Type the name or paste the caption.')
    } catch {
      if (turn === latest.current) setMessage('Link kept, but TikTok did not answer. Type the name.')
    } finally {
      if (turn === latest.current) setReading(false)
    }
  }

  async function onMapsLink(maps: string) {
    const turn = ++latest.current
    setName('')
    setReading(true)
    setMessage('Opening the Maps link…')
    try {
      const got = await readMapsLink(backend, maps, near)
      if (turn !== latest.current) return
      setName(got.name)
      setSpot(got.spot)
      const kind = guessCategory(got.name)
      if (kind) setCategory(kind)
      setMessage(
        !got.name ? 'The link does not say what the place is called. Type the name.'
        : got.spot ? 'Taken from Google Maps. Check that it is right.'
        : 'Name taken from Google Maps, but not the location.',
      )
    } catch {
      if (turn === latest.current) setMessage('That Maps link could not be opened. Type the name.')
    } finally {
      if (turn === latest.current) setReading(false)
    }
  }

  async function paste() {
    try {
      await onText((await navigator.clipboard.readText()).trim())
    } catch {
      nameRef.current?.focus()
    }
  }

  function save() {
    const row: NewRow = {
      id: newId(category),
      name: name.trim().slice(0, 200),
      category,
      notes: notes.trim(),
      source_link: link,
      visited: false,
      ...(spot
        ? {
            lat: spot.lat, lng: spot.lng, address: spot.address, area: spot.area, city: spot.city,
            google_name: spot.name, place_id: spot.placeId, geo_confidence: spot.exact ? 'high' : 'medium',
          }
        : { lat: '' as const, lng: '' as const, geo_confidence: 'skipped' }),
    }
    finish(() => onSave(row))
  }

  return (
    <Sheet title="Add a place" onClose={() => finish(onClose)}>
      <div className="space-y-5">
        <div>
          <label htmlFor={`${id}-name`} className="mb-1.5 block font-semibold">Name, or a TikTok or Maps link</label>
          <div className="flex gap-2">
            <input
              id={`${id}-name`}
              ref={nameRef}
              className={field}
              value={name}
              onChange={(e) => void onText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              disabled={reading}
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="done"
            />
            {canPaste && !name && !reading && 'clipboard' in navigator && (
              <Button onClick={paste} className="min-h-12 shrink-0">Paste</Button>
            )}
          </div>
          {ideas.length > 0 && (
            <ul className="mt-2 overflow-hidden rounded-ui border border-rule" aria-label="Matching places">
              {ideas.map((c, i) => (
                <li key={i} className="border-b border-rule last:border-0">
                  <button type="button" onClick={() => choose(c)} className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left active:bg-press">
                    <span className={`size-2.5 shrink-0 rounded-full ${c.category === 'cafe' ? 'bg-cafe' : c.category === 'activity' ? 'bg-activity' : 'bg-food'}`} aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 font-semibold">{c.name}</span>
                      <span className="line-clamp-1 text-[0.9375rem] text-muted">{c.address}</span>
                    </span>
                    {near && <span className="tnum shrink-0 text-muted">{formatDistance(distance(near, c))}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p aria-live="polite" className="mt-1.5 text-[0.9375rem] text-muted empty:hidden">{message}</p>
          {caption && <p className="mt-2 line-clamp-4 border-t border-rule pt-2 text-[0.9375rem] text-muted">{caption}</p>}
          {twin && <p className="mt-1.5 text-[0.9375rem] text-warn">Already on your list as “{twin.name}”.</p>}
        </div>
        <Choice label="Type" value={category} options={TYPES} onChange={setCategory} />
        <LocationFinder
          backend={backend}
          suggested={[name.trim(), hint].filter(Boolean).join(', ')}
          here={here}
          near={near}
          chosen={spot}
          onChoose={choose}
        />
        <div>
          <label htmlFor={`${id}-notes`} className="mb-1.5 block font-semibold">Notes</label>
          <textarea id={`${id}-notes`} rows={2} maxLength={900} className={`${field} block resize-none py-2.5`} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div>
          <Button look="main" onClick={save} disabled={!name.trim() || reading} className="min-h-12 w-full text-[1.125rem]">
            {spot ? 'Save to my list' : 'Save without a location'}
          </Button>
          {!spot && name.trim() && (
            <p className="mt-2 text-center text-[0.9375rem] text-muted">It will not show by distance until you set where it is.</p>
          )}
        </div>
      </div>
    </Sheet>
  )
}
