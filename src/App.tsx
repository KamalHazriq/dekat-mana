import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AddSheet, hasDraft } from './components/AddSheet'
import { AreaSheet, type PickedArea } from './components/AreaSheet'
import { ConnectSheet } from './components/ConnectSheet'
import { PlaceRow } from './components/PlaceRow'
import { PlaceSheet } from './components/PlaceSheet'
import { SignBoard } from './components/SignBoard'
import { Button } from './components/ui'
import type { Backend, Patch } from './data/backend'
import type { Connection } from './data/bridge'
import type { ListStore } from './data/store'
import { useCompass } from './hooks/useCompass'
import { useLocation } from './hooks/useLocation'
import { BANDS, bandOf, distance, formatDistance, type Point } from './lib/geo'
import { areasOf, describe, hasLocation, kindOf, matches, nearestFirst, type Kind, type Near, type Place } from './lib/places'
import { ago, load, save } from './lib/device'

export type Mode = 'sheet' | 'sample' | 'preview'

interface Props {
  mode: Mode
  backend: Backend
  store: ListStore
  onConnect: (c: Connection) => void
  onDisconnect: () => void
}

type Open =
  | { what: 'place'; id: string }
  | { what: 'add' | 'area' | 'connect' }
  | null

interface Toast {
  text: string
  undo?: () => void
}

const KINDS: { value: Kind | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'food', label: 'Food' },
  { value: 'activity', label: 'Activities' },
]
const FIRST = 25
const OLD_FIX = 6 * 3600_000

export function App({ mode, backend, store, onConnect, onDisconnect }: Props) {
  const snap = useSyncExternalStore(store.subscribe, store.get)
  const gps = mode !== 'preview'
  const { state: loc, retry } = useLocation(gps)
  const compass = useCompass()

  const [kind, setKind] = useState<Kind | 'all'>(() => load('kind', 'all'))
  const [showBeen, setShowBeen] = useState<boolean>(() => load('showBeen', false))
  const [area, setArea] = useState<PickedArea | null>(() => load('area', null))
  const [all, setAll] = useState(false)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Open>(() => (hasDraft() ? { what: 'add' } : null))
  const [toast, setToast] = useState<Toast | null>(null)

  useEffect(() => save('kind', kind), [kind])
  useEffect(() => save('showBeen', showBeen), [showBeen])
  useEffect(() => save('area', area), [area])

  // Read the sheet on opening, on coming back to the app, and when the signal returns.
  useEffect(() => {
    void store.sync()
    const wake = () => {
      const { readAt, waiting } = store.get()
      if (document.visibilityState === 'visible' && (waiting > 0 || Date.now() - (readAt ?? 0) > 60_000)) void store.sync()
    }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
  }, [store])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), toast.undo ? 7000 : 4000)
    return () => clearTimeout(t)
  }, [toast])

  const here = gps && loc.status === 'found' ? loc.fix : null
  const last = gps && loc.status !== 'found' && loc.last && Date.now() - loc.last.at < OLD_FIX ? loc.last : null
  const origin: Point | null = area ?? here ?? last
  // Distances from an old position, or the middle of an area, are only a guide.
  const rough = area ? area.rough : !here

  const areas = useMemo(() => areasOf(snap.places), [snap.places])
  const ofKind = useMemo(() => snap.places.filter((p) => kind === 'all' || kindOf(p) === kind), [snap.places, kind])
  const been = useMemo(() => ofKind.filter((p) => p.visited).length, [ofKind])
  const shown = useMemo(() => (showBeen ? ofKind : ofKind.filter((p) => !p.visited)), [ofKind, showBeen])
  const near = useMemo(() => (origin ? nearestFirst(shown, origin) : []), [shown, origin?.lat, origin?.lng])
  const ideas = useMemo(() => shown.filter((p) => !hasLocation(p)), [shown])
  const board = near.slice(0, 3)
  const rest = near.slice(3, all ? undefined : 3 + FIRST)

  const close = useCallback(() => setOpen(null), [])
  const openPlace = useCallback((p: Place) => setOpen({ what: 'place', id: p.ids[0] }), [])
  const picked = open?.what === 'place' ? snap.places.find((p) => p.ids.includes(open.id)) : undefined

  function patch(p: Place, change: Patch, done: string, undo: Patch | null) {
    store.change({ type: 'update', ids: p.ids, patch: change })
    setToast({ text: done, undo: undo ? () => store.change({ type: 'update', ids: p.ids, patch: undo }) : undefined })
    close()
  }

  const heading = compass.on && !area ? compass.heading : 0

  if (searching) {
    return (
      <>
        <SearchView
          query={query}
          onQuery={setQuery}
          places={snap.places}
          origin={origin}
          rough={rough}
          heading={heading}
          onOpen={openPlace}
          onClose={() => {
            setSearching(false)
            setQuery('')
          }}
        />
        {sheets()}
      </>
    )
  }

  return (
    <div className="min-h-dvh pb-32">
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-10 h-[env(safe-area-inset-top)] bg-sign" />
      <header className="bg-sign text-sign-ink">
        <div className="mx-auto max-w-[560px] px-4 pt-safe pb-5">
          <div className="flex items-center gap-1">
            <Whereabouts
              text={whereText()}
              detail={whereDetail()}
              onClick={() => setOpen({ what: 'area' })}
            />
            <button
              type="button"
              aria-label="Search your list"
              onClick={() => setSearching(true)}
              className="-mr-2 grid size-11 shrink-0 place-items-center rounded-ui active:bg-sign-ink/15"
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="M15.5 15.5 21 21" />
              </svg>
            </button>
          </div>

          <div role="group" aria-label="What to show" className="mt-3 mb-4 flex gap-5">
            {KINDS.map((k) => (
              <button
                key={k.value}
                type="button"
                aria-pressed={kind === k.value}
                onClick={() => {
                  setKind(k.value)
                  setAll(false)
                }}
                className={`min-h-11 min-w-11 border-b-[3px] pt-1 text-left text-[1.125rem] ${kind === k.value ? 'border-go font-semibold' : 'border-transparent text-sign-soft'}`}
              >
                {k.label}
              </button>
            ))}
          </div>

          {board.length > 0 && origin ? (
            <>
              <SignBoard near={board} from={origin} rough={rough} heading={heading} onOpen={openPlace} />
              <p className="mt-2.5 flex min-h-6 flex-wrap items-center justify-between gap-x-4 text-[0.9375rem] text-sign-soft">
                <span>{compass.on && !area ? 'Arrows turn with your phone' : 'Arrows: up is north'}</span>
                {gps && !area && !compass.on && compass.supported && here && (
                  <button type="button" onClick={compass.start} className="-my-2.5 min-h-11 underline underline-offset-4">
                    Turn them with my phone
                  </button>
                )}
              </p>
            </>
          ) : (
            empty()
          )}
        </div>
      </header>

      <main className="on-page mx-auto max-w-[560px] px-4">
        {status()}

        {origin && rest.length > 0 && (
          <Bands items={rest} from={origin} rough={rough} heading={heading} onOpen={openPlace} />
        )}
        {origin && !all && near.length > 3 + FIRST && (
          <Button className="mt-4 w-full" onClick={() => setAll(true)}>Show all {near.length} places</Button>
        )}

        {been > 0 && (
          <Button look="quiet" className="mt-4 -ml-4" aria-pressed={showBeen} onClick={() => setShowBeen((s) => !s)}>
            {showBeen ? 'Hide places I’ve been to' : `Show ${been} ${been === 1 ? 'place' : 'places'} I’ve been to`}
          </Button>
        )}

        {ideas.length > 0 && (
          <details className="mt-4 border-t border-rule">
            <summary className="flex min-h-14 cursor-pointer items-center text-[1.125rem]">
              {ideas.length} {ideas.length === 1 ? 'idea' : 'ideas'} without a location
            </summary>
            <ul className="pb-2">
              {ideas.map((p) => (
                <PlainRow key={p.ids[0]} place={p} onOpen={openPlace} />
              ))}
            </ul>
          </details>
        )}

        <footer className="mt-8 border-t border-rule pt-3 text-[0.9375rem] text-muted">
          <p>{footerText()}</p>
          <div className="-ml-4 flex flex-wrap">
            {mode !== 'sample' && (
              <Button look="quiet" disabled={snap.loading} onClick={() => void store.sync()}>
                {snap.loading ? 'Reading your sheet…' : 'Read the sheet again'}
              </Button>
            )}
            {mode !== 'preview' && (
              <Button look="quiet" onClick={() => setOpen({ what: 'connect' })}>
                {mode === 'sheet' ? 'Sheet connection' : 'Connect my sheet'}
              </Button>
            )}
          </div>
          {backend.lookup && <p className="mt-2">Place search uses © OpenStreetMap contributors.</p>}
        </footer>
      </main>

      <div className="on-page fixed inset-x-0 bottom-0 z-10 border-t border-rule bg-bg pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[560px] px-4">
          <Button look="go" className="min-h-13 w-full text-[1.125rem]" onClick={() => setOpen({ what: 'add' })}>Add a place</Button>
        </div>
      </div>

      {sheets()}
    </div>
  )

  // ---------------------------------------------------------------- pieces that read the state above

  function whereText(): string {
    if (area) return `Near ${area.name}`
    if (!gps) return 'Choose where you are'
    if (here || last) {
      const spot = here ?? last!
      const by = areas
        .map((a) => ({ a, m: distance(spot, a) }))
        .sort((x, y) => x.m - y.m)[0]
      const name = by && by.m < 3_000 ? by.a.name : ''
      if (here) return name ? `Near ${name}` : 'Near you'
      return name ? `Last near ${name}` : 'From your last position'
    }
    if (loc.status === 'finding') return 'Finding where you are…'
    return 'Choose where you are'
  }

  function whereDetail(): string {
    if (area) return gps ? 'Chosen by you. Tap to use your location.' : 'Chosen by you. Tap to change.'
    if (!gps) return 'This preview cannot use GPS'
    if (here) {
      return here.accuracy > 500
        ? `Only accurate to ${formatDistance(here.accuracy)}. Turn on Precise Location.`
        : 'Following your location'
    }
    if (loc.status === 'finding') return last ? 'Checking where you are now…' : 'Allow location when your phone asks'
    return `${loc.status === 'off' ? 'Location is off' : 'No GPS signal'}${last ? `. That was ${ago(last.at)}.` : ''}`
  }

  function empty() {
    const wrap = 'rounded-sign border-[3px] border-sign-ink px-4 py-5'
    if (!snap.places.length) {
      return (
        <div className={wrap}>
          <p className="text-[1.375rem] leading-tight font-semibold">{snap.loading ? 'Reading your sheet…' : 'Your list is empty'}</p>
          {!snap.loading && <p className="mt-2 text-sign-soft">Tap Add to save the first place.</p>}
        </div>
      )
    }
    if (!origin) {
      if (gps && loc.status === 'finding') {
        return (
          <div className={wrap}>
            <p className="text-[1.375rem] leading-tight font-semibold">Finding where you are…</p>
            <p className="mt-2 text-sign-soft">Your nearest places show here in a few seconds.</p>
          </div>
        )
      }
      return (
        <div className={wrap}>
          <p className="text-[1.375rem] leading-tight font-semibold">
            {!gps ? 'Where are you now?' : loc.status === 'off' ? 'Turn on location to see what is near' : 'Could not find where you are'}
          </p>
          {gps && loc.status === 'off' && (
            <p className="mt-2 text-sign-soft">
              On iPhone: Settings, Privacy &amp; Security, Location Services, Safari Websites, then “While Using the App”.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button look="go" onClick={() => setOpen({ what: 'area' })}>Choose an area</Button>
            {gps && <Button className="!bg-sign-ink/15 !text-sign-ink" onClick={retry}>Try again</Button>}
          </div>
        </div>
      )
    }
    return (
      <div className={wrap}>
        <p className="text-[1.375rem] leading-tight font-semibold">Nothing left here</p>
        <p className="mt-2 text-sign-soft">
          {been > 0 && !showBeen ? 'You have been to every one of these with a location.' : 'None of these have a location yet.'}
        </p>
      </div>
    )
  }

  function status() {
    const { problem, waiting, readAt } = snap
    const lines: string[] = []
    if (mode === 'sample') lines.push('These are sample places. Connect your sheet to see your own list.')
    if (problem && mode === 'sheet') {
      if (problem.code === 'offline') lines.push(`Could not reach your sheet.${readAt ? ` Last read ${ago(readAt)}.` : ''}`)
      else if (problem.code === 'bad_key') lines.push('Your connect code no longer works. Get a new one from the Dekat menu in your sheet.')
      else lines.push(problem.message)
    }
    if (problem && mode === 'preview') {
      lines.push(readAt ? `Google Sheets did not answer. Last read ${ago(readAt)}.` : 'Showing a saved copy of your list. Your live sheet did not answer.')
    }
    if (waiting > 0 && problem) lines.push(`${waiting} ${waiting === 1 ? 'change is' : 'changes are'} kept here and will be sent when it works again.`)
    if (!lines.length) return null
    return (
      <div role="status" className="mt-4 rounded-ui bg-panel px-4 py-3 text-[0.9375rem]">
        {lines.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {(mode === 'sample' || problem?.code === 'bad_key') && (
          <button type="button" className="mt-1 min-h-11 text-link underline underline-offset-4" onClick={() => setOpen({ what: 'connect' })}>
            {mode === 'sample' ? 'Connect my sheet' : 'Enter a new code'}
          </button>
        )}
      </div>
    )
  }

  function footerText(): string {
    const n = snap.places.length
    const total = `${n} ${n === 1 ? 'place' : 'places'}`
    if (mode === 'sample') return `${total}, made up for trying the app.`
    if (!snap.readAt) return `${total}, from a saved copy.`
    return `${total}, read from your sheet ${ago(snap.readAt)}.`
  }

  function sheets() {
    return (
      <>
        {picked && (
          <PlaceSheet
            key={picked.ids[0]}
            place={picked}
            backend={backend}
            origin={origin}
            areaName={!rough ? '' : area ? area.name : 'where you last were'}
            here={here}
            onClose={close}
            onPatch={(change, done, undo) => patch(picked, change, done, undo)}
            onRemove={() => {
              store.change({ type: 'remove', id: picked.ids[0] })
              setToast({ text: `Removed ${picked.name}` })
              close()
            }}
          />
        )}
        {open?.what === 'add' && (
          <AddSheet
            backend={backend}
            places={snap.places}
            knownAreas={areas.map((a) => a.name)}
            here={here}
            near={origin}
            startAs={kind === 'activity' ? 'activity' : 'food'}
            canPaste={mode !== 'preview'}
            onClose={close}
            onSave={(row) => {
              store.change({ type: 'add', row })
              setToast({
                text: `Saved ${row.name}`,
                undo: backend.canRemove ? () => store.change({ type: 'remove', id: row.id }) : undefined,
              })
              close()
            }}
          />
        )}
        {open?.what === 'area' && (
          <AreaSheet
            areas={areas}
            canUseGps={gps}
            onGps={() => {
              setArea(null)
              if (loc.status !== 'found') retry()
              close()
            }}
            onPick={(picked) => {
              setArea(picked)
              window.scrollTo(0, 0)
              close()
            }}
            onClose={close}
          />
        )}
        {open?.what === 'connect' && (
          <ConnectSheet
            connected={mode === 'sheet'}
            waiting={snap.waiting}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
            onClose={close}
          />
        )}
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-20 px-4">
          {toast && (
            <div className="on-page pointer-events-auto mx-auto flex min-h-14 max-w-[528px] items-center justify-between gap-3 rounded-ui bg-ink py-1 pr-2 pl-4 text-bg">
              <span className="line-clamp-2 pt-0.5">{toast.text}</span>
              {toast.undo && (
                <button
                  type="button"
                  className="min-h-11 shrink-0 px-3 pt-0.5 font-semibold underline underline-offset-4"
                  onClick={() => {
                    toast.undo?.()
                    setToast(null)
                  }}
                >
                  Undo
                </button>
              )}
            </div>
          )}
        </div>
      </>
    )
  }
}

function Whereabouts({ text, detail, onClick }: { text: string; detail: string; onClick: () => void }) {
  return (
    <h1 className="-ml-2 min-w-0 flex-1">
      <button type="button" onClick={onClick} className="w-full rounded-ui px-2 py-1.5 text-left active:bg-sign-ink/10">
        <span className="line-clamp-2 text-[1.375rem] leading-tight font-semibold">{text}</span>
        <span className="line-clamp-2 text-[0.9375rem] leading-snug text-sign-soft">{detail}</span>
      </button>
    </h1>
  )
}

function Bands({ items, from, rough, heading, onOpen }: { items: Near[]; from: Point; rough: boolean; heading: number; onOpen: (p: Place) => void }) {
  return BANDS.map((band, i) => {
    const group = items.filter((n) => bandOf(n.metres) === i)
    if (!group.length) return null
    return (
      <section key={band.label} className="pt-6">
        <h2 className="border-b border-rule pb-2 text-muted">{band.label}</h2>
        <ul>
          {group.map((n) => (
            <PlaceRow key={n.place.ids[0]} item={n} from={from} rough={rough} heading={heading} onOpen={onOpen} />
          ))}
        </ul>
      </section>
    )
  })
}

function PlainRow({ place, onOpen }: { place: Place; onOpen: (p: Place) => void }) {
  return (
    <li className="border-b border-rule last:border-0">
      <button type="button" onClick={() => onOpen(place)} className="min-h-[60px] w-full py-2.5 text-left active:bg-panel">
        <span className={`line-clamp-2 text-[1.125rem] leading-snug ${place.visited ? 'text-muted' : ''}`}>{place.name}</span>
        <span className="line-clamp-2 text-[0.9375rem] leading-snug text-muted">
          {place.visited && 'Been here. '}
          {describe(place)}
        </span>
      </button>
    </li>
  )
}

function SearchView({
  query, onQuery, places, origin, rough, heading, onOpen, onClose,
}: {
  query: string
  onQuery: (q: string) => void
  places: Place[]
  origin: Point | null
  rough: boolean
  heading: number
  onOpen: (p: Place) => void
  onClose: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  // Opened by a tap on the search button, so the keyboard is expected.
  useEffect(() => input.current?.focus(), [])
  const hits = useMemo(() => (query.trim() ? places.filter((p) => matches(p, query)) : []), [places, query])
  const near = origin ? nearestFirst(hits, origin) : []
  const plain = origin ? hits.filter((p) => !hasLocation(p)) : hits
  return (
    <div className="min-h-dvh pb-28">
      <header className="sticky top-0 z-10 bg-sign text-sign-ink">
        <div className="mx-auto flex max-w-[560px] items-center gap-2 px-4 pt-safe pb-3">
          <input
            ref={input}
            type="search"
            aria-label="Search your list"
            placeholder="Name, area or food"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            enterKeyHint="search"
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 rounded-ui bg-bg px-3 pt-0.5 text-ink placeholder:text-muted"
          />
          <button type="button" onClick={onClose} className="min-h-12 shrink-0 px-2 pt-0.5">Cancel</button>
        </div>
      </header>
      <main className="on-page mx-auto max-w-[560px] px-4 pt-2">
        <p role="status" className="py-2 text-[0.9375rem] text-muted">
          {!query.trim() ? 'Includes places you have been and ideas without a location.' : hits.length ? `${hits.length} found` : `Nothing on your list matches “${query.trim()}”.`}
        </p>
        <ul>
          {origin && near.map((n) => <PlaceRow key={n.place.ids[0]} item={n} from={origin} rough={rough} heading={heading} onOpen={onOpen} />)}
          {plain.map((p) => <PlainRow key={p.ids[0]} place={p} onOpen={onOpen} />)}
        </ul>
      </main>
    </div>
  )
}
