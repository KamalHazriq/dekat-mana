import { LocateFixed, LocateOff, Plus, Search, Settings2, X } from 'lucide-react'
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AddSheet, hasDraft } from './components/AddSheet'
import { AreaSheet, type PickedArea } from './components/AreaSheet'
import { Grabber, hiddenBelow, Panel, usePanel } from './components/Panel'
import { ConnectForm } from './components/ConnectForm'
import { NearestCard, PlaceRow, walks, type Away } from './components/PlaceCard'
import { PlacePanel } from './components/PlacePanel'
import { ImportButton, SettingsSheet } from './components/SettingsSheet'
import { Button, RoundButton, Sheet } from './components/ui'
import type { Backend, Patch } from './data/backend'
import type { Connection } from './data/bridge'
import { fetchDrives, fetchRoute, knownDrive, type Route } from './data/routes'
import type { ListStore } from './data/store'
import { useCompass } from './hooks/useCompass'
import { useLocation } from './hooks/useLocation'
import { ago, load, save } from './lib/device'
import { distance, formatDistance, type Point } from './lib/geo'
import { areasOf, hasLocation, kindOf, matches, nearestFirst, type Cell, type Place } from './lib/places'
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
}

interface Toast {
  text: string
  undo?: () => void
}

type Filter = 'all' | 'food' | 'cafe' | 'activity' | 'been' | 'idea'
const FILTERS: { value: Filter; label: string; dot?: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'food', label: 'Food', dot: 'bg-food' },
  { value: 'cafe', label: 'Cafes', dot: 'bg-cafe' },
  { value: 'activity', label: 'Activities', dot: 'bg-activity' },
  { value: 'been', label: 'Been' },
  { value: 'idea', label: 'No location' },
]
const PASS: Record<Filter, (p: Place) => boolean> = {
  all: (p) => !p.visited && hasLocation(p),
  food: (p) => !p.visited && hasLocation(p) && p.category === 'food',
  cafe: (p) => !p.visited && hasLocation(p) && p.category === 'cafe',
  activity: (p) => !p.visited && hasLocation(p) && kindOf(p) === 'activity',
  been: (p) => p.visited,
  idea: (p) => !p.visited && !hasLocation(p),
}
const PAGE = 30
const OLD_FIX = 6 * 3600_000

export function App({ mode, backend, store, onConnect, onDisconnect, onImport, onPhone, hello }: Props) {
  const snap = useSyncExternalStore(store.subscribe, store.get)
  const gps = mode !== 'preview'
  const { state: loc, retry } = useLocation(gps)
  const compass = useCompass()
  const { choice: theme, setChoice: setTheme, dark } = useTheme()

  const [filter, setFilter] = useState<Filter>(() => load('filter', 'all'))
  const [area, setArea] = useState<PickedArea | null>(() => load('area', null))
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(PAGE)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [form, setForm] = useState<'add' | 'area' | 'settings' | 'connect' | null>(() => (hasDraft() ? 'add' : null))
  const [toast, setToast] = useState<Toast | null>(() => (hello ? { text: hello } : null))
  const [map, setMap] = useState(mode !== 'preview')
  const [recentre, setRecentre] = useState(0)
  const [route, setRoute] = useState<{ id: string; route: Route } | null>(null)
  const [, setTimes] = useState(0)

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
  const near = useMemo(() => (origin ? nearestFirst(shown, origin) : []), [shown, origin])
  const loose = useMemo(() => (origin ? shown.filter((p) => !hasLocation(p)) : shown), [shown, origin])
  // The map follows a search once the typing pauses.
  const [settled, setSettled] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setSettled(query.trim()), 500)
    return () => clearTimeout(t)
  }, [query])
  const picked = pickedId ? (snap.places.find((p) => p.ids.includes(pickedId)) ?? null) : null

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

  function patch(p: Place, change: Patch, done: string, undo: Patch | null) {
    store.change({ type: 'update', ids: p.ids, patch: change })
    setToast({ text: done, undo: undo ? () => store.change({ type: 'update', ids: p.ids, patch: undo }) : undefined })
  }

  const away = (p: Place & Point, metres: number): Away => ({ metres, rough: rough && metres < 500, drive: origin ? knownDrive(origin, p) : undefined })
  const noMap = !map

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

  const onMap = useMemo(() => (searching || filter !== 'all' ? shown : snap.places.filter(PASS.all)), [shown, snap.places, searching, filter])
  const head = whereText()

  return (
    <div className={`shell fixed inset-0 overflow-hidden bg-panel ${noMap ? 'no-map' : ''}`}>
      {map && (
        <MapGuard onFail={() => setMap(false)}>
          <Suspense fallback={null}>
            <MapView
              dark={dark}
              places={onMap}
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

      <div ref={bar} className="top-bar absolute inset-x-0 top-0 z-20 flex gap-2.5 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <label className="lift flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-bg pl-4 focus-within:outline-2 focus-within:outline-me">
          <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
          <span className="sr-only">Search your list</span>
          <input
            ref={input}
            type="search"
            value={query}
            placeholder={`Search ${snap.places.length || 'your'} places`}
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
        <RoundButton label="Settings" onClick={() => setForm('settings')} className="lift size-12 bg-bg"><Settings2 className="size-5" /></RoundButton>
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
        <header className="fade-under sticky top-0 z-10 rounded-t-sheet bg-bg">
          <Grabber onClick={() => list.go((list.ref.current?.scrollTop ?? 0) > 40 ? 'peek' : 'half')} />
          <div className="flex items-center justify-between gap-3 px-5 min-[860px]:pt-4">
            <h1 className="min-w-0 flex-1">
              <button type="button" onClick={() => setForm('area')} className="block w-full py-0.5 text-left active:opacity-70">
                <span className="line-clamp-2 text-[1.5rem] leading-[1.15] font-extrabold text-balance">{searching ? `${shown.length} found` : head}</span>
                <span className="line-clamp-1 text-[0.9375rem] text-muted">{searching ? `for “${query.trim()}”` : whereDetail()}</span>
              </button>
            </h1>
            <Button look="main" className="shrink-0 !rounded-full !pl-3.5" onClick={() => setForm('add')}>
              <Plus className="size-5" strokeWidth={3} aria-hidden="true" /> Add
            </Button>
          </div>
          <div role="group" aria-label="What to show" className="no-bar flex gap-2 overflow-x-auto px-5 pt-3 pb-3">
            {FILTERS.filter((f) => f.value === 'all' || f.value === filter || snap.places.some(PASS[f.value])).map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value && !searching}
                onClick={() => {
                  setFilter(f.value)
                  setQuery('')
                }}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full px-4 font-semibold ${filter === f.value && !searching ? 'bg-ink text-bg' : 'bg-panel active:bg-press'}`}
              >
                {f.dot && <span className={`size-2.5 rounded-full ${f.dot}`} aria-hidden="true" />}
                {f.label}
              </button>
            ))}
          </div>
        </header>

        <div className="px-5 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {notice()}
          {near.length > 0 && origin && (
            <>
              {!searching && filter !== 'been' && <div data-first><NearestCard place={near[0].place} away={away(near[0].place, near[0].metres)} onOpen={openPlace} /></div>}
              <ul className={searching || filter === 'been' ? '' : 'mt-3'}>
                {near.slice(searching || filter === 'been' ? 0 : 1, count).map((n) => (
                  <PlaceRow key={n.place.ids[0]} place={n.place} away={away(n.place, n.metres)} onOpen={openPlace} />
                ))}
              </ul>
            </>
          )}
          {near.length > count && <More onSeen={() => setCount((c) => c + PAGE)} />}
          {(origin || searching || filter === 'been' || filter === 'idea') && near.length <= count && loose.length > 0 && (
            <ul>
              {loose.slice(0, 80).map((p) => <PlaceRow key={p.ids[0]} place={p} away={null} onOpen={openPlace} />)}
            </ul>
          )}
          {!near.length && !(loose.length && (origin || searching || filter === 'been' || filter === 'idea')) && empty()}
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
            onRemove={() => {
              store.change({ type: 'remove', id: picked.ids[0] })
              setToast({ text: `Removed ${picked.name}` })
              closePlace()
            }}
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
          startAs={filter === 'activity' || filter === 'cafe' ? filter : 'food'}
          canPaste={mode !== 'preview'}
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
          onPhone={onPhone}
          onDisconnect={onDisconnect}
          onClose={closeForm}
        />
      )}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 px-3">
        {toast && (
          <div className="lift arrive pointer-events-auto mx-auto flex min-h-14 max-w-[28rem] items-center justify-between gap-3 rounded-[18px] bg-ink py-1 pr-2 pl-5 text-bg">
            <span className="line-clamp-2 font-semibold">{toast.text}</span>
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
      return filter === 'been' || filter === 'idea' ? `${shown.length} ${shown.length === 1 ? 'place' : 'places'}` : n ? `${n} within 5 km` : 'Nothing within 5 km'
    }
    if (gps && loc.status === 'finding') return last ? 'Checking where you are now' : 'Allow location when your phone asks'
    if (gps) return `${loc.status === 'off' ? 'Location is off' : 'No GPS signal'}${last ? `, last seen ${ago(last.at)}` : ''}`
    return 'Tap to choose an area'
  }

  function empty() {
    const title = 'text-[1.25rem] leading-tight font-bold'
    if (searching) return <p className="py-6 text-muted">Nothing on your list matches. Try an area or a type of food.</p>
    if (!snap.places.length) {
      return (
        <div className="py-6">
          <p className={title}>{snap.loading ? 'Reading your sheet…' : 'Your list is empty'}</p>
          {!snap.loading && <p className="mt-1.5 text-muted">Tap Add to save the first place.</p>}
        </div>
      )
    }
    if (!origin) {
      if (gps && loc.status === 'finding') return <p className="py-6 text-muted">Your nearest places show here in a few seconds.</p>
      return (
        <div className="py-5">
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
    return <p className="py-6 text-muted">{filter === 'been' ? 'Places you mark as been show here.' : 'Nothing left here. You have been to all of these.'}</p>
  }

  function notice() {
    const { problem, waiting, readAt } = snap
    if (mode === 'sample') {
      return (
        <div className="mb-4 rounded-[20px] bg-panel p-4">
          <p className="font-bold">These are sample places</p>
          <p className="mt-0.5 mb-3 text-[0.9375rem] text-muted">Connect your Google Sheet to see your own.</p>
          <div className="space-y-2.5">
            <Button look="main" className="w-full" onClick={() => setForm('connect')}>Connect my Google Sheet</Button>
            <ImportButton main={false} onImport={onImport} />
          </div>
        </div>
      )
    }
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
    if (!lines.length) return null
    return (
      <div role="status" className="mb-4 rounded-[20px] bg-panel px-4 py-3 text-[0.9375rem]">
        {lines.map((l) => <p key={l}>{l}</p>)}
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
