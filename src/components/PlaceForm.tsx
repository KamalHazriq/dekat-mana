import { ClipboardPaste, Trash2 } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { fillFromTikTok } from '../data/autofill'
import type { Backend, Candidate, NewRow, Patch } from '../data/backend'
import { loadDirectory, searchDirectory, searchWithArea } from '../data/directory'
import { readMapsLink } from '../data/fromMaps'
import { coverBlob, coverOf, rememberVideo } from '../data/pictures'
import { cuisineIn, findTikTokLink, guessCategory } from '../lib/caption'
import { FOODS } from '../lib/foods'
import { keptHours, tidyHours, typedHours } from '../lib/hours'
import { load, save as keep } from '../lib/device'
import { distance, formatDistance, type Point } from '../lib/geo'
import { TYPES } from '../lib/kinds'
import { findMapsLink } from '../lib/maps'
import { fold, findDuplicate, newId, type Category, type Place } from '../lib/places'
import { HoursField } from './HoursSheet'
import { LocationFinder } from './LocationFinder'
import { Mark } from './Mark'
import { Button, Choice, Field, field, Sheet } from './ui'

interface Draft {
  name: string
  hint: string
  category: Category
  what: string
  price: string
  notes: string
  hours: string
  link: string
  caption: string
  spot: Candidate | null
  video?: string
}

/** iPhones often close a web app while you are in TikTok copying a link. The half-filled form is kept. */
export const hasDraft = () => load<Draft | null>('draft', null) !== null

const bare = (link: string) => link.replace(/[?#].*$/, '').replace(/\/$/, '')

const isFood = (c: Category) => c === 'food' || c === 'cafe'

export function AddSheet({
  backend, places, knownAreas, here, near, startAs, start, canPaste, onSave, onOpen, onClose,
}: {
  backend: Backend
  places: Place[]
  knownAreas: string[]
  here: Point | null
  near: Point | null
  startAs: Category
  /** A link that opened the app, from the phone's share menu. */
  start: string
  canPaste: boolean
  onSave: (row: NewRow) => void
  /** Opens a place that is already on the list. */
  onOpen: (p: Place) => void
  onClose: () => void
}) {
  const id = useId()
  const nameRef = useRef<HTMLInputElement>(null)
  const [draft] = useState<Draft>(() => {
    const old = start ? null : load<Partial<Draft> | null>('draft', null)
    return { name: '', hint: '', category: startAs, what: '', price: '', notes: '', hours: '', link: '', caption: '', spot: null, ...old }
  })
  const [d, setD] = useState(draft)
  const set = (part: Partial<Draft>) => setD((old) => ({ ...old, ...part }))
  const [reading, setReading] = useState('')
  const [message, setMessage] = useState('')
  const [others, setOthers] = useState<{ name: string; spot: Candidate | null }[]>([])
  const [ideas, setIdeas] = useState<Candidate[]>([])
  const [cover, setCover] = useState<{ blob: Blob; src: string } | null>(null)
  const latest = useRef(0)
  /** The place this very link was saved for. */
  const [linked, setLinked] = useState<Place | null>(null)
  const started = Boolean(d.name.trim() || d.link || d.spot)

  useEffect(() => void loadDirectory().catch(() => {}), [])
  useEffect(() => () => void (cover && URL.revokeObjectURL(cover.src)), [cover])

  // The directory is on the phone, so it can answer while the name is being typed.
  useEffect(() => {
    if (d.spot || reading || d.link || d.name.trim().length < 3) return setIdeas([])
    let off = false
    const t = setTimeout(() => {
      searchWithArea(d.name, near).then((got) => off || setIdeas(got.slice(0, 5)), () => {})
    }, 120)
    return () => {
      off = true
      clearTimeout(t)
    }
  }, [d.name, d.spot, d.link, reading])

  useEffect(() => keep('draft', started || d.notes.trim() ? d : null), [d])
  useEffect(() => {
    if (start) void onText(start)
    else if (draft.link && !draft.name && !draft.caption) void onText(draft.link)
  }, [])

  /** `named`: picked from the list under the name, so its name is what they meant. */
  function choose(c: Candidate | null, named = false) {
    set({
      spot: c,
      // "village park" becomes "Village Park Restaurant", but a name of their own is left alone.
      ...(c?.name && (named || fold(c.name).includes(fold(d.name.trim()))) ? { name: c.name } : {}),
      ...(c?.category ? { category: c.category } : {}),
    })
    if (c) setIdeas([])
  }

  const twin = useMemo(() => linked ?? findDuplicate(places, d.name, d.spot?.placeId ?? ''), [places, d.name, d.spot, linked])

  async function onText(text: string) {
    const maps = findMapsLink(text)
    if (maps && (backend.expandMapsLink || maps.length > 60)) return onMapsLink(maps)
    const tiktok = findTikTokLink(text)
    if (tiktok) return onTikTok(tiktok)
    // A pasted caption, not a name.
    if (text.length > 60 && /[#📍📌]|lokasi|location/iu.test(text)) return onCaption(text)
    set({ name: text })
  }

  async function onCaption(caption: string) {
    const turn = ++latest.current
    setReading('Reading the caption')
    const got = await fillFromTikTok({ kind: 'other', caption }, backend, knownAreas, near)
    if (turn !== latest.current) return
    setReading('')
    fillIn(got, caption)
  }

  function fillIn(got: Awaited<ReturnType<typeof fillFromTikTok>>, caption: string, more: Partial<Draft> = {}) {
    set({ name: got.name, hint: got.hint, spot: got.spot, what: got.cuisine, price: got.price, notes: got.notes, hours: typedHours(got.hours), caption, ...(got.category ? { category: got.category } : {}), ...more })
    setOthers(got.others)
    setMessage(
      !got.name ? (got.others.length ? 'The post does not say the name plainly. Is it one of these?' : 'The post does not say which place it is. Type the name.')
      : got.sure ? 'Filled in from the post. Change anything that is wrong.'
      : 'The name is a guess from the post. Check it.',
    )
  }

  async function onTikTok(link: string) {
    const turn = ++latest.current
    set({ link, name: '', caption: '', spot: null })
    setLinked(places.find((p) => p.link && bare(p.link) === bare(link)) ?? null)
    setOthers([])
    setCover(null)
    if (!backend.tiktok) {
      setMessage('Link kept. To fill in the rest by itself, the app needs your Google Sheet connected. Type the name for now.')
      return
    }
    setReading('Reading the TikTok')
    setMessage('')
    try {
      const info = await backend.tiktok(link)
      if (turn !== latest.current) return
      if (info.cover) coverBlob(info.cover).then((blob) => turn === latest.current && setCover({ blob, src: URL.createObjectURL(blob) }), () => {})
      const video = info.kind === 'video' ? info.id : undefined
      // A short link and a long one can be the same video.
      const seen = load<Record<string, string>>('videos', {})
      if (info.id) setLinked((old) => old ?? places.find((p) => p.link.includes(`/${info.id}`) || p.ids.some((i) => seen[i] === info.id)) ?? null)
      if (!info.caption && !info.place) {
        set({ video })
        setMessage('Link kept, but this post could not be read. Type the name, or paste the caption.')
        return
      }
      const got = await fillFromTikTok(info, backend, knownAreas, near)
      if (turn === latest.current) fillIn(got, info.caption, { video })
    } catch {
      if (turn === latest.current) setMessage('Link kept, but TikTok did not answer. Type the name.')
    } finally {
      if (turn === latest.current) setReading('')
    }
  }

  async function onMapsLink(maps: string) {
    const turn = ++latest.current
    set({ name: '' })
    setReading('Opening the Maps link')
    setMessage('')
    try {
      const got = await readMapsLink(backend, maps, near)
      if (turn !== latest.current) return
      // The directory knows what kind of place it is, which the link does not say.
      const known = got.spot && (await searchDirectory(got.name, got.spot).catch(() => [])).find((c) => distance(c, got.spot!) < 300)
      const kind = guessCategory(got.name) ?? known?.category
      set({ name: got.name, spot: got.spot && { ...got.spot, address: got.spot.address || known?.address || '', city: got.spot.city || known?.city || '' }, what: cuisineIn(got.name), ...(kind ? { category: kind } : {}) })
      setMessage(
        !got.name ? 'The link does not say what the place is called. Type the name.'
        : got.spot ? 'Filled in from Google Maps. Change anything that is wrong.'
        : 'Name taken from Google Maps, but not where it is.',
      )
    } catch {
      if (turn === latest.current) setMessage('That Maps link could not be opened. Type the name.')
    } finally {
      if (turn === latest.current) setReading('')
    }
  }

  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text) await onText(text)
      else setMessage('Nothing is copied yet. In TikTok, tap Share, then Copy link.')
    } catch {
      nameRef.current?.focus()
    }
  }

  function finish(then: () => void) {
    keep('draft', null)
    then()
  }

  function save() {
    const { spot } = d
    const row: NewRow = {
      id: newId(d.category), name: d.name.trim().slice(0, 200), category: d.category, notes: d.notes.trim(), source_link: d.link, visited: false,
      price_raw: d.price.trim(), ...(tidyHours(d.hours) ? { hours: tidyHours(d.hours) } : {}), ...(isFood(d.category) ? { cuisine: d.what.trim() } : { primary_type: d.what.trim() }),
      ...(spot
        ? {
            lat: spot.lat, lng: spot.lng, address: spot.address, area: spot.area, city: spot.city,
            google_name: spot.name, place_id: spot.placeId, geo_confidence: spot.exact ? 'high' : 'medium',
          }
        : { lat: '' as const, lng: '' as const, area: d.hint, geo_confidence: 'skipped' }),
    }
    if (cover) void coverOf(row.id, cover.blob, d.link).catch(() => {})
    rememberVideo(row.id, d.video)
    finish(() => onSave(row))
  }

  return (
    <Sheet
      title="Add a place"
      onClose={() => finish(onClose)}
      footer={started && !reading && (
        <Button look={twin ? 'plain' : 'main'} onClick={save} disabled={!d.name.trim()} className="w-full text-[1.1875rem]">
          {twin ? 'Save it as another place' : d.spot || !d.name.trim() ? 'Save to my list' : 'Save without a location'}
        </Button>
      )}
    >
      {!started && !reading && (
        <div className="mb-6">
          {canPaste && 'clipboard' in navigator ? (
            <Button look="main" onClick={paste} className="min-h-14 w-full text-[1.1875rem]">
              <ClipboardPaste className="size-5.5" aria-hidden="true" /> Paste a link
            </Button>
          ) : null}
          <p className="mt-2.5 text-muted">Copy a link in TikTok or Google Maps, and the rest fills itself in.</p>
          <p aria-live="polite" className="mt-2 font-bold empty:hidden">{message}</p>
        </div>
      )}

      {reading ? (
        <div role="status" className="space-y-4 pb-4">
          <p className="font-bold">{reading}…</p>
          <div className="waiting h-36 rounded-thumb" />
          <div className="waiting h-12 rounded-ui" />
          <div className="waiting h-12 w-2/3 rounded-ui" />
        </div>
      ) : (
        <div className="space-y-5">
          {started && (message || cover) && (
            <div className="flex items-start gap-3.5">
              {cover && <img src={cover.src} alt="Cover of the TikTok" className="h-32 w-24 shrink-0 rounded-thumb object-cover" />}
              <div className="min-w-0 flex-1">
                <p aria-live="polite" className="font-bold empty:hidden">{message}</p>
                {d.caption && <p className="mt-1.5 line-clamp-4 text-[0.9375rem] text-muted">{d.caption}</p>}
              </div>
            </div>
          )}
          <Field label={started ? 'Name' : 'Or type its name'} htmlFor={`${id}-name`}>
            <input
              id={`${id}-name`} ref={nameRef} className={field} value={d.name} autoComplete="off" autoCapitalize="words" enterKeyHint="done"
              onChange={(e) => void onText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {others.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {d.name && <span className="text-[0.9375rem] text-muted">Or is it</span>}
                {others.map((o) => (
                  <Button
                    key={o.name} className="min-h-11 px-3"
                    onClick={() => {
                      setOthers([...others.filter((x) => x !== o), ...(d.name ? [{ name: d.name, spot: d.spot }] : [])])
                      set({ name: o.name, spot: o.spot, ...(o.spot?.category ? { category: o.spot.category } : {}) })
                    }}
                  >
                    {o.name}
                  </Button>
                ))}
              </div>
            )}
            {ideas.length > 0 && (
              <ul className="mt-2 divide-y divide-rule overflow-hidden rounded-ui border-2 border-rule" aria-label="Matching places">
                {ideas.map((c, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => choose(c, true)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 @max-[17.5rem]:flex-wrap @max-[17.5rem]:gap-y-0 text-left hover:bg-panel active:bg-press">
                      <Mark className="@max-[10.5rem]:hidden" place={{ category: c.category ?? 'food', cuisine: '', type: '', name: c.name, matchedName: '' }} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="line-clamp-1 @max-[17.5rem]:line-clamp-3 font-bold">{c.name}</span>
                        <span className="line-clamp-1 @max-[17.5rem]:line-clamp-2 text-[0.9375rem] text-muted">{c.address}</span>
                      </span>
                      {near && <span className="tnum shrink-0 text-muted @max-[17.5rem]:basis-full @max-[17.5rem]:pl-8 @max-[10.5rem]:pl-0">{formatDistance(distance(near, c))}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {twin && (
              <p className="mt-2 flex items-center justify-between gap-3 rounded-ui bg-panel py-1 pr-1 pl-3 @max-[17.5rem]:flex-wrap @max-[17.5rem]:gap-y-0">
                <span className="@max-[17.5rem]:basis-full @max-[17.5rem]:pt-1.5">You already have <b>{twin.name}</b>.</span>
                <Button look="quiet" className="shrink-0 @max-[17.5rem]:-ml-3" onClick={() => finish(() => onOpen(twin))}>Open it</Button>
              </p>
            )}
          </Field>
          {started && (
            <>
              <Field label="Type"><Choice label="Type" value={d.category} options={TYPES} onChange={(category) => set({ category })} /></Field>
              <LocationFinder backend={backend} suggested={[d.name.trim(), d.hint].filter(Boolean).join(', ')} here={here} near={near} chosen={d.spot} onChoose={choose} />
              <Details id={id} category={d.category} what={d.what} price={d.price} notes={d.notes} hours={d.hours} onChange={set} />
            </>
          )}
        </div>
      )}
    </Sheet>
  )
}

function Details({ id, category, what, price, notes, hours, onChange }: {
  id: string
  category: Category
  what: string
  price: string
  notes: string
  hours: string
  onChange: (part: { what?: string; price?: string; notes?: string; hours?: string }) => void
}) {
  return (
    <>
      {/* With large letters the two stand under each other, or there is no room to see a price. */}
      <div className="@container"><div className="grid grid-cols-[3fr_2fr] gap-3 @max-[15rem]:grid-cols-1">
        <Field label={isFood(category) ? 'Kind of food' : 'What it is'} htmlFor={`${id}-what`}>
          <input id={`${id}-what`} className={field} value={what} maxLength={60} autoCapitalize="sentences" list={isFood(category) ? `${id}-kinds` : undefined} onChange={(e) => onChange({ what: e.target.value })} />
          <datalist id={`${id}-kinds`}>{FOODS.map((f) => <option key={f.value} value={f.label} />)}</datalist>
        </Field>
        <Field label="Price" htmlFor={`${id}-price`}>
          <input id={`${id}-price`} className={field} value={price} maxLength={60} placeholder="RM" onChange={(e) => onChange({ price: e.target.value })} />
        </Field>
      </div></div>
      <HoursField value={hours} onChange={(v) => onChange({ hours: v })} />
      <Field label="Notes" htmlFor={`${id}-notes`}>
        <textarea id={`${id}-notes`} rows={3} maxLength={900} className={`${field} grows block min-h-24 resize-none py-2.5`} value={notes} onChange={(e) => onChange({ notes: e.target.value })} />
      </Field>
    </>
  )
}

/** The same fields for a place already on the list. Only what was changed is written back. */
export function EditSheet({ place, onSave, onRemove, onClose }: {
  place: Place
  onSave: (change: Patch, undo: Patch) => void
  onRemove: () => void
  onClose: () => void
}) {
  const id = useId()
  const first = { name: place.name, category: place.category, what: isFood(place.category) ? place.cuisine : place.type, price: place.price, notes: place.notes, hours: typedHours(place.hours), link: place.link, area: place.area }
  const [d, setD] = useState(first)
  const [sure, setSure] = useState(false)
  const set = (part: Partial<typeof first>) => setD((old) => ({ ...old, ...part }))
  const badHours = d.hours.trim() !== '' && !tidyHours(d.hours)
  const badLink = d.link.trim() !== '' && !/^https:\/\/\S+$/i.test(d.link.trim())

  function save() {
    const change: Patch = {}
    const undo: Patch = {}
    const put = (k: 'name' | 'price_raw' | 'notes' | 'source_link' | 'area' | 'cuisine' | 'primary_type' | 'hours', now: string, was: string) => {
      if (now.trim() === was) return
      change[k] = now.trim()
      undo[k] = was
    }
    put('name', d.name, place.name)
    put('price_raw', d.price, place.price)
    put('notes', d.notes, place.notes)
    put('source_link', d.link, place.link)
    put('area', d.area, place.area)
    put('hours', keptHours(d.hours, place.hours), place.hours)
    put(isFood(d.category) ? 'cuisine' : 'primary_type', d.what, isFood(d.category) ? place.cuisine : place.type)
    if (d.category !== place.category) {
      change.category = d.category
      undo.category = place.category
    }
    if (Object.keys(change).length) onSave(change, undo)
    onClose()
  }

  return (
    <Sheet title="Edit" onClose={onClose} footer={<Button look="main" onClick={save} disabled={!d.name.trim() || badLink || badHours} className="w-full text-[1.1875rem]">Save changes</Button>}>
      <div className="space-y-5">
        <Field label="Name" htmlFor={`${id}-name`}>
          <input id={`${id}-name`} className={field} value={d.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
        </Field>
        <Field label="Type"><Choice label="Type" value={d.category} options={TYPES} onChange={(category) => set({ category })} /></Field>
        <Field label="Area" htmlFor={`${id}-area`}>
          <input id={`${id}-area`} className={field} value={d.area} maxLength={120} onChange={(e) => set({ area: e.target.value })} autoComplete="off" />
        </Field>
        <Details id={id} category={d.category} what={d.what} price={d.price} notes={d.notes} hours={d.hours} onChange={set} />
        <Field label="Link" htmlFor={`${id}-link`} hint={badLink && <p role="alert" className="mt-1.5 text-warn">A link starts with https://</p>}>
          <input id={`${id}-link`} type="url" className={field} value={d.link} placeholder="https://" aria-invalid={badLink} autoCapitalize="none" autoCorrect="off" onChange={(e) => set({ link: e.target.value })} />
        </Field>
        <div className="border-t border-rule pt-3">
          <Button look="quiet" className="-ml-4 text-warn" onClick={() => (sure ? onRemove() : setSure(true))}>
            <Trash2 className="size-5" aria-hidden="true" /> {sure ? 'Tap again to take it off the list' : 'Take it off the list'}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
