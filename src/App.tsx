import { ChevronDown, LocateFixed, LocateOff, Plus, Search, Settings2, X } from 'lucide-react'
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AreaSheet, type PickedArea } from './components/AreaSheet'
import { addFresh, InboxSheet } from './components/InboxSheet'
import { Grabber, hiddenBelow, Panel, usePanel } from './components/Panel'
import { ConnectForm } from './components/ConnectForm'
import { PlaceRow, priceOf, walkMinutes, walks, type Away } from './components/PlaceCard'
import { AddSheet, hasDraft } from './components/PlaceForm'
import { PlacePanel } from './components/PlacePanel'
import { ShareSheet } from './components/ShareSheet'
import { ImportButton, SettingsSheet } from './components/SettingsSheet'
import { Button, RoundButton, Sheet } from './components/ui'
import type { Backend, NewRow, Op, Patch } from './data/backend'
import type { Connection } from './data/bridge'
import { sortInbox } from './data/inbox'
import { fetchDrives, fetchRoute, guessMinutes, knownDrive, type Route } from './data/routes'
import type { ListStore } from './data/store'
import { useCompass } from './hooks/useCompass'
import { useLocation } from './hooks/useLocation'
import { ago, load, save } from './lib/device'
import { BANDS, bandOf, distance, formatDistance, type Point } from './lib/geo'
import { DOT } from './lib/kinds'
import { areasOf, hasLocation, matches, nearestFirst, type Cell, type Place } from './lib/places'
import { useTheme } from './lib/theme'

const MapView = lazy(() => import('./map/MapView'))

export type Mode = 'sheet' | 'file' | 'sample' | 'preview'

interface Props {
  mode: Mode
  backend: Backend
  store: ListStore
  onConnect: (c: Connection) => void
  onDisconnect: () => void
  onImport: (values: Cell[][], count: number) => void
  /** Shows the code that connects another phone. */
  onPhone: () => void
  /** Said once when the app starts, such as after opening a list file. */
  hello: string
  /** A link handed over by the phone's share menu. */
  start: string
}

interface Toast {
  text: string
  undo?: () => void
}

type Filter = 'all' | 'food' | 'cafe' | 'activity' | 'date' | 'been'
const FILTERS: { value: Filter; label: string; dot?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'food', label: 'Food', dot: DOT.food },
  { value: 'cafe', label: 'Cafes', dot: DOT.cafe },
  { value: 'activity', label: 'Activities', dot: DOT.activity },
  { value: 'date', label: 'Dates', dot: DOT.date },
  { value: 'been', label: 'Been' },
]
const PASS: Record<Filter, (p: Place) => boolean> = {
  all: (p) => !p.visited,
  food: (p) => !p.visited && p.category === 'food',
  cafe: (p) => !p.visited && p.category === 'cafe',
  activity: (p) => !p.visited && p.category === 'activity',
  date: (p) => !p.visited && (p.category === 'date' || p.category === 'travel'),
  been: (p) => p.visited,
}
/** How many of the nearest carry their minutes on the map. The rest are dots. */
const TAGS = 7
/** A few new names in the sheet are added without asking. More than that, or a possible double, is shown first. */
const QUIET = 8
const PAGE = 30
const OLD_FIX = 6 * 3600_000

export function App({ mode, backend, store, onConnect, onDisconnect, onImport, onPhone, hello, start }: Props) {
  const snap = useSyncExternalStore(store.subscribe, store.get)
  const gps = mode !== 'preview'
  const { state: loc, retry } = useLocation(gps)
  const compass = useCompass()
  const { choice: theme, setChoice: setTheme, dark } = useTheme()

  const [filter, setFilter] = useState<Filter>(() => (((f) => (f in PASS ? f : 'all')) as (f: string) => Filter)(load('filter', 'all')))
  const [area, setArea] = useState<PickedArea | null>(() => load('area', null))
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(PAGE)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [form, setForm] = useState<'add' | 'area' | 'settings' | 'connect' | 'inbox' | 'share' | null>(() => (start || hasDraft() ? 'add' : null))
  const [toast, setToast] = useState<Toast | null>(() => (hello ? { text: hello } : null))
  const [map, setMap] = useState(mode !== 'preview')
  const [recentre, setRecentre] = useState(0)
  const [route, setRoute] = useState<{ id: string; route: Route } | null>(null)
  const [times, setTimes] = useState(0)

  const list = usePanel()
  const detail = usePanel()
  const input = useRef<HTMLInputElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => save('filter', filter), [filter])
  useEffect(() => save('area', area), [area])
  useEffect(() => setCount(PAGE), [filter, query])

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
  // Distances from an old position, or the middle of an area, are only a guide.
  const rough = area ? area.rough : !here
  const origin = useMemo<(Point & { accuracy: number }) | null>(
    () => (area ? { lat: area.lat, lng: area.lng, accuracy: 0 } : (here ?? last)),
    [area, here, last?.lat, last?.lng],
  )

  const areas = useMemo(() => areasOf(snap.places), [snap.places])
  const searching = query.trim() !== ''
  const shown = useMemo(
    () => snap.places.filter((p) => (searching ? matches(p, query) : PASS[filter](p))),
    [snap.places, filter, query, searching],
  )
  // By length of trip, then by the minutes shown beside each place.
  const near = useMemo(() => {
    if (!origin) return []
    const minutes = (n: { place: Place & Point; metres: number }) => {
      if (walks(n.metres, rough && n.metres < 500)) return walkMinutes(n.metres)
      const d = knownDrive(origin, n.place)
      return d ? Math.round(d.seconds / 60) : guessMinutes(n.metres)
    }
    return nearestFirst(shown, origin)
      .map((n) => ({ n, band: bandOf(n.metres), min: minutes(n) }))
      .sort((a, b) => a.band - b.band || a.min - b.min)
      .map((x) => x.n)
  }, [shown, origin, times, rough])
  const loose = useMemo(() => (origin ? shown.filter((p) => !hasLocation(p)) : shown), [shown, origin])
  // The map follows a search once the typing pauses.
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSettled(query.trim()), 500)
    return () => clearTimeout(t)
  }, [query])
  const picked = pickedId ? (snap.places.find((p) => p.ids.includes(pickedId)) ?? null) : null

  // Names typed into the sheet by hand. A short list of plainly new ones is taken in without a word.
  const inbox = useMemo(() => (snap.fresh.length ? sortInbox(snap.fresh, snap.places, snap.tabs) : []), [snap.fresh, snap.tabs])
  const taking = useRef(new Set<string>())
  useEffect(() => {
    if (mode !== 'sheet' || snap.loading || !inbox.length || inbox.length > QUIET) return
    const items = inbox.filter((r) => !r.same && !taking.current.has(`${r.item.tab}|${r.item.key}`)).map((r) => r.item)
    if (!items.length) return
    items.forEach((i) => taking.current.add(`${i.tab}|${i.key}`))
    void addFresh(items, backend, origin, () => {}).then((ops) => {
      store.changeAll(ops)
      setToast({ text: items.length === 1 ? `Added ${items[0].name} from your sheet` : `Added ${items.length} new places from your sheet` })
    })
  }, [inbox, snap.loading])

  // Driving times for what is on screen first.
  const visible = near.slice(0, count)
  const askFor = visible.map((n) => n.place.ids[0]).join()
  useEffect(() => {
    if (!origin || !visible.length || mode === 'preview') return
    let off = false
    const t = setTimeout(() => {
      void fetchDrives(origin, visible.map((n) => n.place)).then(() => off || setTimes((n) => n + 1), () => {})
    }, 250)
    return () => {
      off = true
      clearTimeout(t)
    }
  }, [askFor, origin?.lat.toFixed(3), origin?.lng.toFixed(3)])

  useEffect(() => {
    if (!picked || !hasLocation(picked) || !origin || mode === 'preview' || walks(distance(origin, picked), rough) || distance(origin, picked) > 400_000) return
    let off = false
    fetchRoute(origin, picked).then((r) => {
      if (!off && r) setRoute({ id: picked.ids[0], route: r })
    }, () => {})
    return () => {
      off = true
    }
  }, [picked?.ids[0], picked?.lat, picked?.lng, origin?.lat.toFixed(3), origin?.lng.toFixed(3)])

  // Swiping back leaves a place, as it would on any page.
  useEffect(() => {
    const back = () => setPickedId(null)
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])

  const openId = useCallback((id: string) => {
    input.current?.blur()
    setPickedId((old) => {
      if (old === null) {
        try {
          history.pushState({ dekat: 1 }, '')
        } catch {
          /* a locked-down frame */
        }
      }
      return id
    })
  }, [])
  const openPlace = useCallback((p: Place) => openId(p.ids[0]), [openId])
  const closePlace = useCallback(() => {
    if ((history.state as { dekat?: number } | null)?.dekat) history.back()
    else setPickedId(null)
  }, [])
  const closeForm = useCallback(() => setForm(null), [])

  /** Takes a place off the list. A row the app wrote is deleted; one typed by hand is only hidden. */
  function remove(p: Place) {
    if (p.addedInApp && backend.canRemove) {
      const row: NewRow = {
        id: p.ids[0], name: p.name, category: p.category, area: p.area, city: p.city, lat: p.lat ?? '', lng: p.lng ?? '', address: p.address, notes: p.notes,
        geo_confidence: p.confidence === 'none' ? 'skipped' : p.confidence, google_name: p.matchedName, place_id: p.placeId, source_link: p.link, cuisine: p.cuisine,
        primary_type: p.type, price_raw: p.price, visited: p.visited, visited_at: p.visitedAt, rating: p.stars || '',
      }
      store.change({ type: 'remove', id: p.ids[0] })
      setToast({ text: `Removed ${p.name}`, undo: () => store.change({ type: 'add', row }) })
    } else {
      store.change({ type: 'update', ids: p.ids, patch: { hidden: true } })
      setToast({ text: `Took ${p.name} off the list`, undo: () => store.change({ type: 'update', ids: p.ids, patch: { hidden: false } }) })
    }
    closePlace()
  }

  function patch(p: Place, change: Patch, done: string, undo: Patch | null) {
    store.change({ type: 'update', ids: p.ids, patch: change })
    setToast({ text: done, undo: undo ? () => store.change({ type: 'update', ids: p.ids, patch: undo }) : undefined })
  }

  const away = (p: Place & Point, metres: number): Away => ({ metres, rough: rough && metres < 500, drive: origin ? knownDrive(origin, p) : undefined })
  const noMap = !map

  const tags = Object.fromEntries(
    near.slice(0, TAGS).map(({ place, metres }) => {
      const { figure, unit } = priceOf(away(place, metres))
      return [place.ids[0], figure ? (unit.startsWith('min') || unit === 'drive' ? figure : `${figure} ${unit}`) : 'Here']
    }),
  )
  const sameTags = useRef(tags)
  if (JSON.stringify(sameTags.current) !== JSON.stringify(tags)) sameTags.current = tags
  const pickedTag = picked && hasLocation(picked) && origin ? priceOf(away(picked, distance(origin, picked))) : null
  const mapTags = useMemo(
    () => (picked && pickedTag?.figure ? { ...sameTags.current, [picked.ids[0]]: `${pickedTag.figure} ${pickedTag.unit.split(' ')[0]}` } : sameTags.current),
    [sameTags.current, picked, pickedTag?.figure, pickedTag?.unit],
  )

  const covered = useCallback(() => {
    const box = bar.current?.getBoundingClientRect()
    if (window.innerWidth >= 860) return { top: 0, right: 0, bottom: 0, left: (box?.right ?? 0) + 12 }
    const open = detail.ref.current ?? list.ref.current
    return { top: box?.bottom ?? 0, right: 0, bottom: hiddenBelow(open), left: 0 }
  }, [])

  function locate() {
    if (compass.supported && !compass.on) void compass.start()
    if (area) setArea(null)
    if (loc.status !== 'found') retry()
    setRecentre((n) => n + 1)
  }

  const onMap = useMemo(() => shown, [shown])
  const head = whereText()

  return (
    <div className={`shell fixed inset-0 overflow-hidden bg-panel ${noMap ? 'no-map' : ''}`}>
      {map && (
        <MapGuard onFail={() => setMap(false)}>
          <Suspense fallback={null}>
            <MapView
              dark={dark}
              places={onMap}
              tags={mapTags}
              me={origin}
              rough={rough}
              heading={compass.on ? compass.heading : null}
              picked={picked}
              route={route && picked && route.id === picked.ids[0] ? route.route.line : null}
              frame={`${recentre}|${filter}|${settled}`}
              covered={covered}
              onPick={openId}
              onFail={() => setMap(false)}
            />
          </Suspense>
        </MapGuard>
      )}

      <div ref={bar} role="search" className="top-bar absolute inset-x-0 top-0 z-20 flex gap-2.5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <label className="lift flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-[14px] bg-bg pl-4 focus-within:outline-3 focus-within:outline-me">
          <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
          <span className="sr-only">Search your list</span>
          <input
            ref={input}
            type="search"
            value={query}
            placeholder={snap.places.length ? `Search ${snap.places.length} places` : 'Search your places'}
            enterKeyHint="search"
            autoComplete="off"
            onFocus={() => {
              if (picked) closePlace()
              list.go('full')
            }}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
          />
          {searching && (
            <button type="button" aria-label="Clear the search" onClick={() => { setQuery(''); list.go('half') }} className="grid size-12 place-items-center rounded-full text-muted">
              <X className="size-5" />
            </button>
          )}
        </label>
        <RoundButton label="Settings" onClick={() => setForm('settings')} className="lift size-12 !rounded-[14px] bg-bg"><Settings2 className="size-5" /></RoundButton>
      </div>

      <Panel
        panel={list}
        fits={near[0]?.place.ids[0] ?? ''}
        hidden={picked !== null}
        label="Your places, nearest first"
        floating={gps && map && (
          <RoundButton label="Show where I am" onClick={locate} className={`lift size-12 bg-bg ${here && !area ? 'text-me' : 'text-muted'}`}>
            {here || loc.status === 'finding' ? <LocateFixed className="size-5.5" /> : <LocateOff className="size-5.5" />}
          </RoundButton>
        )}
      >
        <header className="on-board sticky top-0 z-10 rounded-t-sheet bg-board text-white">
          <Grabber onClick={() => list.go((list.ref.current?.scrollTop ?? 0) > 40 ? 'peek' : 'half')} />
          <div className="flex items-center justify-between gap-3 px-5 min-[860px]:pt-4">
            <h1 className="min-w-0 flex-1">
              <button type="button" onClick={() => (searching ? input.current?.focus() : setForm('area'))} className="block w-full py-0.5 text-left active:opacity-70">
                <span className="line-clamp-2 text-[1.4375rem] leading-[1.1] font-extrabold text-balance">
                  {searching ? `${shown.length} found` : head}
                  {!searching && <ChevronDown className="ml-0.5 inline-block size-5 align-[-0.1em]" strokeWidth={3} aria-hidden="true" />}
                </span>
                <span className="line-clamp-2 text-[1rem] leading-snug text-board-soft">{searching ? `for “${query.trim()}”` : whereDetail()}</span>
              </button>
            </h1>
            <Button look="main" className="shrink-0 !pr-4 !pl-3 text-[1.125rem]" onClick={() => setForm('add')}>
              <Plus className="size-5" strokeWidth={3} aria-hidden="true" /> Add
            </Button>
          </div>
          <div role="group" aria-label="What to show" className="no-bar flex overflow-x-auto px-3 pt-1 pb-2">
            {FILTERS.filter((f) => f.value === 'all' || f.value === filter || snap.places.some(PASS[f.value])).map((f) => {
              const on = filter === f.value && !searching
              return (
                <button
                  key={f.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setFilter(f.value)
                    setQuery('')
                  }}
                  className={`min-h-11 min-w-11 shrink-0 grow rounded-[10px] px-2.5 text-[1.0625rem] font-bold min-[860px]:grow-0 ${on ? 'bg-white text-[#80161f]' : 'text-white hover:bg-white/12 active:bg-white/20'}`}
                >
                  {f.label}
                </button>
              )
            })}
          </div>
        </header>

        <div className="pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {notice()}
          {near.length > 0 && origin && groups()}
          {near.length > count && <More onSeen={() => setCount((c) => c + PAGE)} />}
          {(origin || searching || filter === 'been') && near.length <= count && loose.length > 0 && (
            <section>
              {near.length > 0 && <Band label="No location yet" count={loose.length} />}
              <ul>{loose.slice(0, 120).map((p) => <PlaceRow key={p.ids[0]} place={p} away={null} onOpen={openPlace} />)}</ul>
            </section>
          )}
          {!near.length && !(loose.length && (origin || searching || filter === 'been')) && empty()}
        </div>
      </Panel>

      {picked && (
        <Panel key={picked.ids[0]} panel={detail} label={picked.name} fits={route?.id ?? ''}>
          <PlacePanel
            place={picked}
            backend={backend}
            origin={origin}
            areaName={!rough ? '' : area ? area.name : 'where you last were'}
            here={here}
            drive={origin && hasLocation(picked) ? knownDrive(origin, picked) : undefined}
            onClose={closePlace}
            onSay={(text) => setToast({ text })}
            onPatch={(change, done, undo) => patch(picked, change, done, undo)}
            onRemove={() => remove(picked)}
          />
        </Panel>
      )}

      {form === 'add' && (
        <AddSheet
          backend={backend}
          places={snap.places}
          knownAreas={areas.map((a) => a.name)}
          here={here}
          near={origin}
          startAs={filter === 'all' || filter === 'been' ? 'food' : filter}
          start={start}
          canPaste={mode !== 'preview'}
          onOpen={(p) => {
            closeForm()
            openPlace(p)
          }}
          onClose={closeForm}
          onSave={(row) => {
            store.change({ type: 'add', row })
            setToast({
              text: `Saved ${row.name}`,
              undo: backend.canRemove ? () => store.change({ type: 'remove', id: row.id }) : undefined,
            })
            closeForm()
          }}
        />
      )}
      {form === 'area' && (
        <AreaSheet
          areas={areas}
          canUseGps={gps}
          onGps={() => {
            setArea(null)
            if (loc.status !== 'found') retry()
            closeForm()
          }}
          onPick={(a) => {
            setArea(a)
            closeForm()
          }}
          onClose={closeForm}
        />
      )}
      {form === 'share' && <ShareSheet onClose={closeForm} />}
      {form === 'inbox' && (
        <InboxSheet
          fresh={snap.fresh}
          places={snap.places}
          tabs={snap.tabs}
          backend={backend}
          near={origin}
          onApply={(ops: Op[], added, joined) => {
            store.changeAll(ops)
            setToast({ text: [added && `Added ${added}`, joined && `matched ${joined}`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) || 'Done' })
            closeForm()
          }}
          onClose={closeForm}
        />
      )}
      {form === 'connect' && (
        <Sheet title="Connect my Google Sheet" onClose={closeForm}>
          <ConnectForm onConnect={onConnect} />
        </Sheet>
      )}
      {form === 'settings' && (
        <SettingsSheet
          mode={mode}
          theme={theme}
          onTheme={setTheme}
          status={listStatus()}
          waiting={snap.waiting}
          loading={snap.loading}
          onRead={() => void store.sync()}
          onImport={onImport}
          onConnect={() => setForm('connect')}
          onShare={() => setForm('share')}
          onPhone={onPhone}
          onDisconnect={onDisconnect}
          onClose={closeForm}
        />
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 px-3">
        {toast && (
          <div className="lift arrive pointer-events-auto mx-auto flex min-h-14 max-w-[28rem] items-center justify-between gap-3 rounded-ui bg-ink py-1 pr-2 pl-5 text-bg">
            <span className="line-clamp-2 font-bold">{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-ui px-3 font-extrabold underline underline-offset-4"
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
    </div>
  )

  // ---------------------------------------------------------------- pieces that read the state above

  function whereText(): string {
    if (area) return `Near ${area.name}`
    if (here || last) {
      const spot = here ?? last!
      const by = areas.map((a) => ({ a, m: distance(spot, a) })).sort((x, y) => x.m - y.m)[0]
      const name = by && by.m < 3_000 ? by.a.name : ''
      if (here) return name ? `Near ${name}` : 'Near you'
      return name ? `Last near ${name}` : 'Your last position'
    }
    if (gps && loc.status === 'finding') return 'Finding you…'
    return 'Where are you?'
  }

  function whereDetail(): string {
    if (area) return gps ? 'Tap to go back to your location' : 'Tap to change'
    if (here && here.accuracy > 500) return `Only accurate to ${formatDistance(here.accuracy)}. Turn on Precise Location`
    if (here) {
      const n = near.filter((x) => x.metres < 5_000).length
      return filter === 'been' ? `${shown.length} ${shown.length === 1 ? 'place' : 'places'} you have been to` : n ? `${n} within 5 km` : 'Nothing within 5 km'
    }
    if (gps && loc.status === 'finding') return last ? 'Checking where you are now' : 'Allow location when your phone asks'
    if (gps) return `${loc.status === 'off' ? 'Location is off' : 'No GPS signal'}${last ? `, last seen ${ago(last.at)}` : ''}`
    return 'Tap to choose an area'
  }

  /** The menu, under a heading for each length of trip. */
  function groups() {
    const flat = searching || filter === 'been'
    const rows = near.slice(0, count)
    const parts = new Map<number, typeof rows>()
    for (const n of rows) parts.set(bandOf(n.metres), [...(parts.get(bandOf(n.metres)) ?? []), n])
    return [...parts].map(([band, list], i) => (
      <section key={band}>
        <Band label={rough && band === 0 ? 'Under 1 km' : BANDS[band].label} count={near.filter((n) => bandOf(n.metres) === band).length} />
        <ul>
          {list.map((n, j) => (
            <PlaceRow key={n.place.ids[0]} place={n.place} away={away(n.place, n.metres)} lead={!flat && i + j === 0} onOpen={openPlace} />
          ))}
        </ul>
      </section>
    ))
  }

  function empty() {
    const title = 'text-[1.375rem] leading-tight font-extrabold'
    if (searching) return <p className="px-5 py-6 text-muted">Nothing on your list matches. Try an area or a type of food.</p>
    if (!snap.places.length) {
      return (
        <div className="px-5 py-6">
          <p className={title}>{snap.loading ? 'Reading your sheet…' : 'Your list is empty'}</p>
          {!snap.loading && <p className="mt-1.5 text-muted">Tap Add to save the first place.</p>}
        </div>
      )
    }
    if (!origin) {
      if (gps && loc.status === 'finding') return <p className="px-5 py-6 text-muted">Your nearest places show here in a few seconds.</p>
      return (
        <div className="px-5 py-5">
          <p className={title}>{!gps ? 'Pick where you are to see what is close' : loc.status === 'off' ? 'Turn on location to see what is close' : 'Could not find where you are'}</p>
          {gps && loc.status === 'off' && (
            <p className="mt-1.5 text-muted">
              On iPhone: Settings, Privacy &amp; Security, Location Services, Safari Websites, then “While Using the App”.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Button look="main" onClick={() => setForm('area')}>Choose an area</Button>
            {gps && <Button onClick={retry}>Try again</Button>}
          </div>
        </div>
      )
    }
    return <p className="px-5 py-6 text-muted">{filter === 'been' ? 'Places you mark as been show here.' : 'Nothing left here. You have been to all of these.'}</p>
  }

  function notice() {
    const { problem, waiting, readAt } = snap
    if (mode === 'sample') {
      return (
        <div className="border-b border-rule bg-panel px-5 py-4">
          <p className="text-[1.25rem] leading-tight font-extrabold">These are sample places</p>
          <p className="mt-1 mb-3 text-muted">Connect your Google Sheet to see your own.</p>
          <div className="flex flex-wrap gap-2.5">
            <Button className="!bg-ink !text-bg" onClick={() => setForm('connect')}>Connect my Google Sheet</Button>
            <ImportButton quiet onImport={onImport} />
          </div>
        </div>
      )
    }
    const ask = inbox.length > QUIET ? inbox.length : inbox.filter((r) => r.same).length
    const lines: string[] = []
    if (problem && mode === 'sheet') {
      if (problem.code === 'offline') lines.push(`Could not reach your sheet.${readAt ? ` Last read ${ago(readAt)}.` : ''}`)
      else if (problem.code === 'bad_key') lines.push('Your connect code no longer works. In your sheet, choose Dekat, then Connect a phone, for a new one.')
      else lines.push(problem.message)
    }
    if (problem && mode === 'preview') {
      lines.push(readAt ? `Google Sheets did not answer. Last read ${ago(readAt)}.` : 'Showing a saved copy of your list. Your live sheet did not answer.')
    }
    if (waiting > 0 && problem) lines.push(`${waiting} ${waiting === 1 ? 'change is' : 'changes are'} kept here and will be sent when it works again.`)
    if (!lines.length && !ask) return null
    return (
      <div role="status" className="space-y-1 border-b border-rule bg-panel px-5 py-1.5">
        {lines.map((l) => <p key={l} className="py-1.5">{l}</p>)}
        {ask > 0 && mode === 'sheet' && (
          <p className="flex items-center justify-between gap-3">
            <span className="font-bold">{ask} new {ask === 1 ? 'name' : 'names'} in your sheet</span>
            <Button look="quiet" className="-mr-4 shrink-0" onClick={() => setForm('inbox')}>Review</Button>
          </p>
        )}
      </div>
    )
  }

  function listStatus(): string {
    const n = snap.places.length
    const total = `${n} ${n === 1 ? 'place' : 'places'}`
    if (mode === 'sample') return 'Showing sample places.'
    if (mode === 'file') {
      return `${total}, from your list file.${snap.waiting ? ` ${snap.waiting} ${snap.waiting === 1 ? 'change' : 'changes'} on this phone will go to your sheet once it is connected.` : ' Connect your sheet to keep both in step.'}`
    }
    return snap.readAt ? `${total}, read from your sheet ${ago(snap.readAt)}.` : `${total}, from a saved copy.`
  }
}

function Band({ label, count }: { label: string; count: number }) {
  return (
    <h2 className="flex items-baseline justify-between px-5 pt-3 pb-0 text-[1.0625rem] leading-tight font-extrabold">
      {label} <span className="tnum text-[0.9375rem] font-normal text-muted">{count}</span>
    </h2>
  )
}

/** Adds the next page of rows as the end comes into view. */
function More({ onSeen }: { onSeen: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useRef(onSeen)
  seen.current = onSeen
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && seen.current(), { rootMargin: '600px' })
    if (ref.current) watch.observe(ref.current)
    return () => watch.disconnect()
  })
  return <div ref={ref} className="h-8" />
}

/** With no signal on the very first visit the map code cannot load. The list still works. */
class MapGuard extends Component<{ children: ReactNode; onFail: () => void }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch() {
    this.props.onFail()
  }
  render() {
    return this.state.broken ? null : this.props.children
  }
}
