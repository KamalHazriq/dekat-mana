import { ChevronDown, Dices, Layers, LocateFixed, LocateOff, MapPin, Minus, Plus, Route as RouteIcon, Search, Settings2, Star, Users, X } from 'lucide-react'
import { Component, lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AreaSheet, type PickedArea } from './components/AreaSheet'
import { addFresh, InboxSheet } from './components/InboxSheet'
import { BeenRow } from './components/BeenRow'
import { DayOutSheet } from './components/DayOutSheet'
import { DecideSheet, type Option } from './components/DecideSheet'
import { Discover, SwipeSheet } from './components/Discover'
import { Elsewhere } from './components/Elsewhere'
import { FindPanel } from './components/FindPanel'
import { FoodRow, type FoodPick } from './components/FoodRow'
import { FoodRun } from './components/FoodRun'
import { IdeasRun } from './components/IdeasRun'
import { InsightsWaiting } from './components/InsightsWaiting'
import { Grabber, Grip, hiddenBelow, Panel, usePanel } from './components/Panel'
import { RateRun } from './components/RateRun'
import { SearchIdeas } from './components/SearchIdeas'
import { Compass } from './components/Way'
import { Tabs, type Tab } from './components/Tabs'
import { PlanSheet, VisitSheet } from './components/VisitSheet'
import { ConnectForm } from './components/ConnectForm'
import { minutesAway, PlaceRow, priceOf, type Away } from './components/PlaceCard'
import { pointing } from './map/hot'
import type { MapProps } from './map/MapView'
import { sameTags, tagOf, type Tags } from './map/tags'
import { AddSheet, hasDraft } from './components/PlaceForm'
import { PeopleSheet } from './components/PeopleSheet'
import { PinGuide, PinMark } from './components/PinGuide'
import { PlacePanel } from './components/PlacePanel'
import { ParcelSheet, say, SendSheet } from './components/SendSheet'
import { DropsSheet, type Asking } from './components/DropsSheet'
import { DropsStrip } from './components/DropsStrip'
import { ShareSheet } from './components/ShareSheet'
import { ImportButton, SettingsSheet } from './components/SettingsSheet'
import { TogetherSheet } from './components/TogetherSheet'
import { Band, Button, RoundButton, Sheet } from './components/ui'
import { WithOthers } from './components/WithOthers'
import type { Backend, NewRow, Op, Patch } from './data/backend'
import type { Connection } from './data/bridge'
import { isFind, rowOf, TOPICS, type Find, type Topic } from './data/finds'
import { keepDirectory, townNear } from './data/directory'
import { useDrops } from './data/drops'
import { sortInbox } from './data/inbox'
import { copyPicture, ownPhoto, picturesAround, usePicture } from './data/pictures'
import { fetchDrives, fetchRoute, guessMinutes, hasNoRoad, knownDrive, wantsDrive, type Route } from './data/routes'
import type { ListStore } from './data/store'
import { BESIDE, useBeside } from './hooks/useBeside'
import { useCompass } from './hooks/useCompass'
import { Hours, useClock } from './hooks/useHours'
import { useLocation } from './hooks/useLocation'
import { useAround, useTrending } from './hooks/useTrending'
import { ago, keepStorage, load, save } from './lib/device'
import { BANDS, bandOf, bearing, distance, formatDistance, walkMinutes, walks, type Point } from './lib/geo'
import { sameName } from './lib/match'
import { foodOf, foodsIn, type Food } from './lib/foods'
import { placeless } from './lib/ideas'
import type { Sort } from './lib/kinds'
import { useBack } from './lib/layers'
import { rowFrom, type Arrival } from './lib/pack'
import { areasOf, findDuplicate, hasLocation, matches, nearestFirst, type Cell, type Place } from './lib/places'
import { dropSecondTap } from './lib/taps'
import { useTheme } from './lib/theme'
import { busyAt } from './lib/traffic'
import { endTrip, tripsToAsk } from './lib/trips'
import { keepSearch } from './lib/searches'
import { byMonth, byStars, dayKey, sayDay, soon, taste, there, trendedIn } from './lib/visits'

const MapView = lazy(() => styled().then(() => import('./map/MapView')))
/** The map has a stylesheet of its own. Asked for before the app's is in use, Safari uses neither until both are there, so the map waits for it: up to a minute, in case it never comes. */
async function styled() {
  const own = document.querySelector<HTMLLinkElement>('link[rel=stylesheet]')
  for (let i = 0; own && !own.sheet && i < 1200; i++) await new Promise((ok) => setTimeout(ok, 50))
  // Asking for a style puts them all in use.
  void getComputedStyle(document.body).display
}
/** A page of its own, so the list does not wait for it. */
const Insights = lazy(() => import('./components/Insights'))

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
  /** What a friend's link brought. */
  arrival: Arrival | null
  onArrived: () => void
  /** Opens a link that was pasted. Gives back what is wrong with it. */
  onLink: (text: string) => Promise<string>
  /** Starts a list of one's own on this phone with these places. */
  onBegin: (rows: NewRow[]) => void
  /** The address that opens this list for somebody else. */
  linkFor: (key: string, owner: string) => string
  /** Whose list this is, when it is a friend's. */
  guestOf: string | null
  onHome: () => void
}

interface Toast {
  text: string
  undo?: () => void
  /** The place just visited, when it has no photo of one's own yet. */
  photo?: string
  /** Which visit it is about, for what is said about its photo later. */
  visit?: symbol
  /** A photo for it is being chosen or saved, so it waits. While one is saved, no other can be chosen. */
  hold?: 'choosing' | 'saving'
}

type Filter = 'all' | 'food' | 'cafe' | 'activity' | 'date'
const FILTERS: { value: Filter; label: ReactNode }[] = [
  { value: 'all', label: 'All' },
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'Cafes' },
  { value: 'activity', label: 'Activities' },
  { value: 'date', label: <>Date<span className="max-[359px]:hidden"> idea</span>s</> },
]
const PASS: Record<Filter, (p: Place) => boolean> = {
  all: (p) => !p.visited,
  food: (p) => !p.visited && p.category === 'food',
  cafe: (p) => !p.visited && p.category === 'cafe',
  activity: (p) => !p.visited && p.category === 'activity',
  date: (p) => !p.visited && (p.category === 'date' || p.category === 'travel'),
}
const TAB = (t: string): Tab => (t === 'new' || t === 'insights' || t === 'been' ? t : 'near')
const NOUN: Record<Topic, [one: string, many: string]> = { food: ['place to eat', 'places to eat'], cafe: ['cafe', 'cafes'], activity: ['thing to do', 'things to do'], date: ['idea for a date', 'ideas for a date'] }
/** A few new names in the sheet are added without asking. More than that, or a possible double, is shown first. */
const QUIET = 8
const PAGE = 30
/** How many minutes count as in reach, on Insights. */
const LIMITS = [10, 20, 30, 45, 60]
/** One question to the road service holds 40 places. The rest of a long list is guessed from the distance. */
const ASKED = 40
const OLD_FIX = 6 * 3600_000
/** Farther than this nobody drives, so the road service is not asked. */
const TOO_FAR = 400_000
/** Changes are waiting that the phone could not keep. Only a list that is connected can still send them. */
const NO_ROOM = 'This phone has no room to keep your last changes.'
const NO_ROOM_ALONE = `${NO_ROOM} Make room on the phone, or they are gone once Dekat is closed.`
const NO_ROOM_SENDING = `${NO_ROOM} Leave Dekat open until they are sent, or make room on the phone.`
/** The same when nothing is full, but a second window shows another list. */
const MOVED = 'Dekat shows another list in a second window, so your last changes here are not kept.'
const MOVED_ALONE = `${MOVED} They are gone once this window is closed.`
const MOVED_SENDING = `${MOVED} Leave this window open until they are sent.`

export function App({ mode, backend, store, onConnect, onDisconnect, onImport, onPhone, hello, start, arrival, onArrived, onLink, onBegin, linkFor, guestOf, onHome }: Props) {
  const snap = useSyncExternalStore(store.subscribe, store.get)
  const gps = mode !== 'preview'
  const { state: loc, retry } = useLocation(gps)
  const compass = useCompass()
  const look = useTheme()
  const { dark } = look

  const [tab, setTab] = useState<Tab>(() => TAB(load('tab', 'near')))
  const [filter, setFilter] = useState<Filter>(() => (((f) => (f in PASS ? f : 'all')) as (f: string) => Filter)(load('filter', 'all')))
  const [topic, setTopic] = useState<Topic>(() => ((t: Topic) => (TOPICS.includes(t) ? t : 'food'))(load('topic', 'food')))
  const [food, setFood] = useState<FoodPick>('')
  const [order, setOrder] = useState<'latest' | 'best'>('latest')
  const [limit, setLimit] = useState(() => ((n: number) => (LIMITS.includes(n) ? n : 20))(load('limit', 20)))
  const [area, setArea] = useState<PickedArea | null>(() => load('area', null))
  const [typed, setQuery] = useState('')
  /** What is searched for. It may be a letter behind the box, so the letters never wait for the list. */
  const query = useDeferredValue(typed)
  const [count, setCount] = useState(PAGE)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [form, setForm] = useState<'add' | 'area' | 'settings' | 'connect' | 'inbox' | 'share' | 'decide' | 'swipe' | 'rate' | 'foods' | 'ideas' | 'others' | 'together' | 'dayout' | 'send' | 'people' | 'drops' | null>(() => (start || hasDraft() ? 'add' : null))
  const [toast, setToast] = useState<Toast | null>(() => (hello ? { text: hello } : null))
  const [map, setMap] = useState(mode !== 'preview')
  const [recentre, setRecentre] = useState(0)
  const [route, setRoute] = useState<{ id: string; route: Route } | null>(null)
  const [times, setTimes] = useState(0)
  /** The place whose visit or plan is being written down. */
  const [, wakeUp] = useState(0)
  const [visiting, setVisiting] = useState<string | null>(null)
  /** Whether that is one more visit to a place already in the diary. */
  const [again, setAgain] = useState(false)
  /** The search box was tapped and nothing is typed yet. */
  const [asking, setAsking] = useState(false)
  /** A place that is not on the list, which they say they have been to. */
  const [told, setTold] = useState<Find | null>(null)
  const toldId = useRef('')
  /** For the photo that can be added from the message after a visit. */
  const photoFile = useRef<HTMLInputElement>(null)
  const pictured = useRef<Toast | null>(null)
  const message = useRef<HTMLDivElement>(null)
  const lastVisit = useRef<symbol>(undefined)
  const [allPlans, setAllPlans] = useState(false)
  /** Places planned for the same day, to be put in order. */
  const [outing, setOuting] = useState<{ day: string; ids: string[] } | null>(null)
  const [planning, setPlanning] = useState<string | null>(null)
  /** Results of a search that are not on the list. */
  const [extra, setExtra] = useState<Find[]>([])

  const beside = useBeside()
  /** Where Insights goes when the list stands beside it. */
  const [stage, setStage] = useState<HTMLElement | null>(null)

  const list = usePanel()
  const detail = usePanel()
  const input = useRef<HTMLInputElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => save('tab', tab), [tab])
  useEffect(() => save('filter', filter), [filter])
  useEffect(() => save('topic', topic), [topic])
  useEffect(() => save('area', area), [area])
  useEffect(() => save('limit', limit), [limit])
  useEffect(() => setCount(PAGE), [tab, filter, query, food])

  // Read the sheet on opening, on coming back to the app, and when the signal returns.
  useEffect(() => {
    void store.sync()
    const wake = () => {
      // A trip may have become old enough to ask about.
      wakeUp((n) => n + 1)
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
    // Whoever has reached Undo by key keeps the message until they move on.
    const away = () => { if (message.current?.querySelector(':focus-visible')) t = setTimeout(away, 1000); else setToast(null) }
    let t = setTimeout(away, toast.hold ? 60_000 : toast.undo ? 7000 : 4000)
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
  useEffect(() => {
    if (snap.waiting) keepStorage()
  }, [snap.waiting])
  const searching = query.trim() !== ''
  useEffect(() => { if (!searching) setExtra([]) }, [searching])
  /** The town around them, from the directory, for where their own list has no area. Reading the directory is work, so only Discover asks. */
  const [town, setTown] = useState<{ name: string; at: Point } | null>(null)
  const spotKey = origin ? `${origin.lat.toFixed(2)},${origin.lng.toFixed(2)}` : ''
  useEffect(() => {
    if (!origin || tab !== 'new') return
    let off = false
    void townNear(origin).then((name) => off || setTown({ name, at: { lat: origin.lat, lng: origin.lng } }), () => {})
    return () => {
      off = true
    }
  }, [spotKey, tab === 'new'])
  useEffect(() => picturesAround(origin), [spotKey])
  /** What the directory has around them is fetched in a quiet moment, and only kept, for searching with no signal. */
  useEffect(() => {
    if (!origin || mode === 'preview') return
    const t = setTimeout(() => void keepDirectory(origin).catch(() => {}), 10_000)
    return () => clearTimeout(t)
  }, [spotKey])
  const areaNow = useMemo(() => {
    // A spot typed in as numbers has no name, so it is called after what is around it.
    if (area?.rough) return area.name
    const spot = origin
    const by = spot && areas.map((a) => ({ a, m: distance(spot, a) })).sort((x, y) => x.m - y.m)[0]
    return by && by.m < 15_000 ? by.a.name : spot && town && distance(spot, town.at) < 15_000 ? town.name : ''
  }, [area, spotKey, areas, town])
  const said = useCallback((t: Topic, n: number) => setToast({ text: `Found ${n} ${NOUN[t][n === 1 ? 0 : 1]}` }), [])
  const trend = useTrending({ backend, near: origin, finding: !origin && gps && loc.status === 'finding', area: areaNow, open: tab === 'new', onDone: said })
  const { finds } = trend.shelf[topic]
  const newFinds = useMemo(() => finds.filter((f) => !trend.passed.includes(f.ids[0])), [finds, trend.passed])
  /** What else there is around them, which nobody picked. */
  const picks = trend.shelf[topic].look
  // At another area it is what is around its middle, unless there is a whole list of what people talk about.
  const around = useAround(topic, trend.there ? (!picks || picks.sights ? trend.there.middle : null) : origin, tab === 'new')
  const others = useMemo(() => around.finds.filter((f) => !finds.some((x) => sameName(x.name, f.name) && hasLocation(x) && hasLocation(f) && distance(x, f) < 500)), [around.finds, finds])
  const newOthers = useMemo(() => others.filter((f) => !trend.passed.includes(f.ids[0])), [others, trend.passed])
  /** Places to eat can be narrowed to one kind of food. */
  const eating = tab === 'near' && !searching && (filter === 'food' || filter === 'cafe')
  const isFood = (p: Place) => !food || !eating || (foodOf(p) || 'other') === food
  const shown = useMemo<Place[]>(
    () => (searching ? snap.places.filter((p) => matches(p, query)) : tab === 'new' ? [...newFinds, ...newOthers] : tab === 'been' ? snap.places.filter((p) => p.visited) : tab === 'insights' ? snap.places.filter(PASS.all) : snap.places.filter((p) => PASS[filter](p) && isFood(p))),
    [snap.places, newFinds, newOthers, tab, filter, query, searching, food],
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
  // Scrolling the results puts the keyboard away, or it would cover half of them.
  useEffect(() => {
    const drag = (e: TouchEvent) => {
      if (document.activeElement === input.current && !bar.current?.contains(e.target as Node)) input.current?.blur()
    }
    document.addEventListener('touchmove', drag, { passive: true })
    return () => document.removeEventListener('touchmove', drag)
  }, [])
  const picked = pickedId ? (snap.places.find((p) => p.ids.includes(pickedId)) ?? [...finds, ...around.finds, ...extra].find((f) => f.ids[0] === pickedId) ?? null) : null
  const byId = (id: string | null) => (id ? snap.places.find((p) => p.ids.includes(id)) : undefined)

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

  // Links shared from other apps while Dekat was closed.
  const links = useDrops(store, backend, mode === 'sheet' && guestOf === null)
  /** The one of them that is being saved through the form. */
  const [typing, setTyping] = useState<Asking | null>(null)
  /** What brings back the links that were thrown away the last time their sheet was open. */
  const thrown = useRef<(() => void)[]>([])
  if (links.box) {
    links.box.near = origin
    links.box.areas = areas.map((a) => a.name)
    links.box.onAdded = (added) => setToast({
      text: added.length === 1 ? `Added ${added[0].name} from your link` : `Added ${added.length} places from your links`,
      undo: () => added.forEach((s) => links.box?.undo(s)),
    })
  }

  // Driving times for what is on screen first.
  const visible: { place: Place & Point }[] = [...extra.flatMap((f) => (hasLocation(f) ? [{ place: f as Find & Point }] : [])), ...near.slice(0, tab === 'insights' && !searching ? ASKED : count)]
  const askFor = visible.map((n) => n.place.ids[0]).join()
  useEffect(() => {
    const reach = (n: { place: Place & Point }) => !origin || !isFind(n.place) || distance(origin, n.place) < TOO_FAR
    if (!origin || mode === 'preview' || !visible.some((n) => reach(n) && wantsDrive(origin, n.place))) return
    // Once it has to be asked, the question is filled up with those that come next. A drive that is longer than its guess moves
    // down and lets another up, and that one would need a question of its own.
    // The answer counts even if the list has moved on by then: it will not be asked for twice.
    const t = setTimeout(() => void fetchDrives(origin, [...visible, ...near].filter(reach).map((n) => n.place)).then(() => setTimes((n) => n + 1), () => {}), 250)
    return () => clearTimeout(t)
  }, [askFor, origin?.lat.toFixed(3), origin?.lng.toFixed(3)])

  useEffect(() => {
    if (!picked || !hasLocation(picked) || !origin || mode === 'preview' || walks(distance(origin, picked), rough) || distance(origin, picked) > TOO_FAR) return
    let off = false
    fetchRoute(origin, picked).then((r) => {
      if (!off && r) setRoute({ id: picked.ids[0], route: r })
    }, () => {})
    return () => {
      off = true
    }
  }, [picked?.ids[0], picked?.lat, picked?.lng, origin?.lat.toFixed(3), origin?.lng.toFixed(3)])

  // Swiping back leaves a place, as it would on any page.
  useBack(pickedId !== null, () => setPickedId(null))

  const openId = useCallback((id: string) => {
    if (document.activeElement !== document.body) opener.current ??= document.activeElement
    input.current?.blur()
    setAsking(false)
    dropSecondTap()
    setPickedId(id)
  }, [])
  // Focus goes to the place that opened, and back to where it was, for anyone using keys or a screen reader.
  const opener = useRef<Element | null>(null)
  useEffect(() => {
    if (pickedId === null) {
      if (document.activeElement === document.body && opener.current?.isConnected) (opener.current as HTMLElement).focus({ preventScroll: true })
      opener.current = null
      return
    }
    detail.ref.current?.querySelector('h2')?.focus({ preventScroll: true })
    const press = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) closePlace()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [pickedId])
  const openPlace = useCallback((p: Place) => openId(p.ids[0]), [openId])
  const closePlace = useCallback(() => setPickedId(null), [])
  const closeForm = useCallback(() => { setForm(null); setTyping(null) }, [])
  const dropMap = useCallback(() => setMap(false), [])

  /** What the form gives: one place, or the places of one post. */
  function saveNew(rows: NewRow[]) {
    store.changeAll(rows.map((row) => ({ type: 'add', row })))
    const link = typing && links.box?.typed(typing, rows)
    // The other links wait on their sheet, and it says there what this one became, with Undo.
    if (link?.more) {
      setTyping(null)
      return setForm('drops')
    }
    setToast({
      text: rows.length === 1 ? `Saved ${rows[0].name}` : `Saved ${rows.length} places`,
      undo: backend.canRemove ? () => { store.changeAll(rows.map((row) => ({ type: 'remove', id: row.id }))); link?.back() } : undefined,
    })
    closeForm()
  }
  const rate = useCallback((p: Place) => setVisiting(p.ids[0]), [])

  function show(t: Tab) {
    if (picked) closePlace()
    setQuery('')
    setAsking(false)
    // The same tab again goes back to the top, as it does everywhere else.
    const rest = t === 'insights' ? 'full' : 'half'
    if (t === tab && !searching) list.go(rest)
    else {
      setTab(t)
      requestAnimationFrame(() => list.go(rest, false))
    }
  }

  /** Another filter starts with every kind of food, unless one is asked for with it. */
  function choose(f: Filter, kind: FoodPick = '') {
    if (f !== filter || kind) setFood(kind)
    setFilter(f)
  }
  /** What the pins mean is told once. Settings has it for later. */
  const [guide, setGuide] = useState(() => !load('guide', false))
  const learned = () => { save('guide', true); setGuide(false) }
  const seeKind = useCallback((sort: Exclude<Filter, 'all'>, kind: Food | '') => {
    setFood(kind)
    setFilter(sort)
    setTab('near')
    requestAnimationFrame(() => list.go('half', false))
  }, [])
  /** Up to four that lie close together, for today or, once the evening is well on, for tomorrow. */
  const seeDayOut = useCallback((places: Place[]) => {
    const [today, tomorrow] = soon()
    setOuting({ day: (there().getHours() >= 20 ? tomorrow : today).day, ids: places.slice(0, 4).map((p) => p.ids[0]) })
    setForm('dayout')
  }, [])
  const seeRates = useCallback(() => setForm('rate'), [])
  const seeIdeas = useCallback(() => setForm('ideas'), [])
  const seeFoods = useCallback(() => setForm('foods'), [])

  const onList = (f: Find) => findDuplicate(snap.places, f.name, f.placeId)
  /** Puts it on the list, or straight into the diary when they have been. Gives back its new id. */
  function saveFind(f: Find, visit?: Patch, bare = false): string {
    const row = { ...rowOf(f), ...visit } as NewRow
    store.change({ type: 'add', row })
    void copyPicture(f.ids[0], row.id)
    lastVisit.current = Symbol()
    setToast({ text: visit ? `${row.name} is in your diary` : `Saved ${row.name}`, undo: backend.canRemove ? () => store.change({ type: 'remove', id: row.id }) : undefined, photo: bare ? row.id : undefined, visit: lastVisit.current })
    // The page turns into the place's own.
    if (pickedId === f.ids[0]) setPickedId(row.id)
    return row.id
  }

  /** Takes a place off the list. A row the app wrote is deleted; one typed by hand is only hidden. */
  function remove(p: Place) {
    // One that was saved twice has two rows, and taking away one of them would leave the other.
    if (p.addedInApp && p.ids.length === 1 && backend.canRemove) {
      const row: NewRow = {
        id: p.ids[0], name: p.name, category: p.category, area: p.area, city: p.city, lat: p.lat ?? '', lng: p.lng ?? '', address: p.address, notes: p.notes,
        geo_confidence: p.confidence === 'none' ? 'skipped' : p.confidence, google_name: p.matchedName, place_id: p.placeId, source_link: p.link, cuisine: p.cuisine,
        primary_type: p.type, google_rating: p.googleRating ?? '', google_reviews: p.googleReviews ?? '', price_raw: p.price, visited: p.visited, visited_at: p.visitedAt, earlier_visits: p.earlier.join(', '), rating: p.stars || '', review: p.review, plan_at: p.planAt, hours: p.hours,
      }
      store.change({ type: 'remove', id: p.ids[0] })
      setToast({ text: `Removed ${p.name}`, undo: () => store.change({ type: 'add', row }) })
    } else {
      store.change({ type: 'update', ids: p.ids, patch: { hidden: true } })
      setToast({ text: `Took ${p.name} off the list`, undo: () => store.change({ type: 'update', ids: p.ids, patch: { hidden: false } }) })
    }
    closePlace()
  }

  function patch(p: Place, change: Patch, done: string, undo: Patch | null, bare = false) {
    store.change({ type: 'update', ids: p.ids, patch: change })
    lastVisit.current = Symbol()
    setToast({ text: done, undo: undo ? () => store.change({ type: 'update', ids: p.ids, patch: undo }) : undefined, photo: bare ? p.ids[0] : undefined, visit: lastVisit.current })
  }

  /**
   * Keeps the photo of a visit. What became of it goes into the message about that visit, as long as it is there. A message that
   * was undone, replaced or has gone by then never comes back, and its Undo neither.
   */
  function keepPhoto(id: string, f: File, visit = lastVisit.current) {
    void ownPhoto(id, f).then(
      () => setToast((now) => (now?.photo && now.visit === visit ? { text: 'Visit and photo saved', undo: now.undo, visit } : now)),
      () => setToast((now) => (now && now.visit === visit ? { text: 'Visit saved, but not the photo', undo: now.undo, photo: id, visit } : now ? { ...now, text: `${now.text}. The earlier photo was not saved` } : { text: 'That photo could not be saved' })),
    )
  }

  const away = (p: Place & Point, metres: number): Away => ({ metres, rough: rough && metres < 500, ...(origin && { drive: isFind(p) && metres >= TOO_FAR ? undefined : knownDrive(origin, p), bearing: bearing(origin, p) }) })
  const awayOf = (p: Place): Away | null => (origin && hasLocation(p) ? away(p, distance(origin, p)) : null)
  const options = (): Option[] => (origin ? nearestFirst(snap.places.filter(PASS.all), origin) : []).flatMap(({ place, metres }) => {
    const a = away(place, metres)
    return place.confidence === 'low' ? [] : [{ place, away: a, minutes: minutesAway(a), cut: !a.drive && !walks(metres, a.rough) && hasNoRoad(origin!, place) }]
  })
  function ahead(places: Place[]) {
    if (origin && places.length && navigator.onLine) void fetchDrives(origin, places.filter(hasLocation)).then(() => setTimes((n) => n + 1), () => {})
  }
  /** Everything still to go to, nearest first, for choosing a few. */
  const items = () => {
    const rest = snap.places.filter(PASS.all)
    return origin ? [...nearestFirst(rest, origin).map(({ place, metres }) => ({ place, away: away(place, metres) })), ...rest.filter((p) => !hasLocation(p)).map((place) => ({ place, away: null }))] : rest.map((place) => ({ place, away: null }))
  }
  const noMap = !map
  const zoomer = useRef<((by: number) => void) | null>(null)
  // Without the map there is no gap above the list, so it must not stay scrolled past where the gap was.
  useEffect(() => {
    if (noMap) list.go('half', false)
  }, [noMap])

  const onMap = useMemo(() => (extra.length ? [...shown, ...extra] : shown), [shown, extra])
  const clock = useClock(useMemo(() => [...snap.places, ...newFinds, ...extra], [snap.places, newFinds, extra]))
  // Somewhere they have been is worth its stars. Everywhere else it is how long it takes, for as many as the map has room for.
  const diaryMap = tab === 'been' && !searching
  const drawnTags = useRef<Tags>(new Map())
  // In some states the week is a day ahead, and their roads fill at other hours.
  const busy = `${busyAt(clock.now)} ${busyAt(clock.now, { share: 1, early: true })}`
  const tags = useMemo<Tags>(() => {
    const next: Tags = diaryMap
      ? new Map(shown.filter((p) => p.stars).sort((a, b) => b.stars - a.stars).map((p) => [p.ids[0], { says: `★ ${p.stars}` }]))
      // By distance and not by minutes, or an answer that is longer than its guess would hand the tag to a neighbour without one.
      : new Map((origin ? nearestFirst(onMap, origin).sort((a, b) => Number(newFinds.includes(b.place as Place as Find)) - Number(newFinds.includes(a.place as Place as Find))) : []).map(({ place, metres }) => [place.ids[0], tagOf(priceOf(away(place, metres)))]))
    return sameTags(drawnTags.current, next) ? drawnTags.current : (drawnTags.current = next)
  }, [diaryMap, shown, onMap, origin, rough, times, busy, newFinds])
  const pickedPrice = picked && hasLocation(picked) && origin ? priceOf(away(picked, distance(origin, picked))) : null
  const pickedTag = useMemo(() => (pickedPrice?.figure ? tagOf(pickedPrice) : null), [pickedPrice?.figure, pickedPrice?.unit, pickedPrice?.far])

  /** The map has come to rest and shows a tag for these. Those whose drive nobody has worked out are asked for, in one question. */
  const askSeen = useRef<MapProps['onSeen']>(() => null)
  askSeen.current = (on, tagged) => {
    if (!origin || diaryMap || mode === 'preview' || !navigator.onLine) return null
    const wanting = new Map(onMap.flatMap((p) => {
      if (!hasLocation(p) || !on(p) || knownDrive(origin, p) || hasNoRoad(origin, p)) return []
      const metres = distance(origin, p)
      return walks(metres, rough && metres < 500) || metres >= TOO_FAR ? [] : [[p.ids[0], p] as const]
    }))
    if (!wanting.size) return null
    const ask = tagged().flatMap((id) => wanting.get(id) ?? [])
    if (!ask.length) return null
    return fetchDrives(origin, ask.slice(0, ASKED)).then(() => {
      setTimes((n) => n + 1)
      return true
    }, () => false)
  }
  const onSeen = useCallback<MapProps['onSeen']>((on, tagged) => askSeen.current(on, tagged), [])

  const measure = useRef(awayOf)
  measure.current = awayOf
  const costOf = useCallback((p: Place) => {
    const a = measure.current(p)
    return a && priceOf(a)
  }, [])

  const covered = useCallback(() => {
    const box = bar.current?.getBoundingClientRect()
    if (matchMedia(BESIDE).matches) {
      // With very large letters the search, with the credits under it, and the pages stand over the map. See [data-low] in index.css.
      const over = document.documentElement.hasAttribute('data-low')
      const tabs = over && document.querySelector('.tabs')?.getBoundingClientRect()
      return { top: over ? (bar.current?.firstElementChild?.getBoundingClientRect().bottom ?? 0) + 32 : 0, right: 0, bottom: tabs ? window.innerHeight - tabs.top : 0, left: (box?.right ?? 0) + 12 }
    }
    const open = detail.ref.current ?? list.ref.current
    return { top: box?.bottom ?? 0, right: 0, bottom: hiddenBelow(open), left: 0 }
  }, [])

  function locate() {
    trend.go('')
    if (compass.supported && !compass.on) void compass.start()
    if (area) setArea(null)
    if (loc.status !== 'found') retry()
    setRecentre((n) => n + 1)
  }

  const head = whereText()
  // Without a position Insights has no board of its own to join to the header.
  const page = searching || (tab === 'insights' && !origin) ? undefined : tab
  /** The dashboard has the place of the map. */
  const staged = beside && tab === 'insights' && !searching && !picked

  return (
    // Left and right only mean something from where the phone really is.
    <Compass.Provider value={here && !area ? compass : null}>
    <Hours.Provider value={clock}>
    <div data-page={page} className={`shell fixed inset-0 overflow-hidden bg-panel ${noMap ? 'no-map' : ''}`}>
      {map && (
        <MapGuard onFail={() => setMap(false)}>
          <Suspense fallback={null}>
            {/* Insights covers the map on a laptop, and keys should not go where nobody can see them. */}
            <div className="contents" inert={staged}><MapView
              dark={dark}
              colour={look.colour}
              places={onMap}
              tags={tags}
              pickedTag={pickedTag}
              onSeen={onSeen}
              costOf={costOf}
              wide={diaryMap}
              first={tab === 'new' && !searching && newFinds.length ? newFinds : undefined}
              trip={tab === 'new' && !searching && trend.there !== undefined}
              me={origin}
              rough={rough}
              compass={compass.on}
              picked={picked}
              route={route && picked && route.id === picked.ids[0] ? route.route.line : null}
              frame={`${recentre}|${tab}|${tab === 'new' ? `${topic}${newFinds.length > 0}${newOthers.length > 0}${trend.there?.name ?? ''}` : filter + food}|${settled}|${searching ? (near[0]?.place ?? extra[0])?.ids[0] ?? '' : ''}`}
              covered={covered}
              onPick={openId}
              onFail={dropMap}
              zoomer={zoomer}
            /></div>
          </Suspense>
        </MapGuard>
      )}

      {/* A place that is open has the map. The page waits behind it and keeps its place. */}
      {beside && tab === 'insights' && !searching && <div ref={setStage} role="region" aria-label="Your list as a whole" className={`stage ${picked ? 'invisible' : ''}`} />}

      <div ref={bar} role="search" className="top-bar absolute inset-x-0 top-0 z-20 flex gap-2.5 px-3 pt-[max(min(0.75rem,16px),env(safe-area-inset-top))]">
        <label className="floats flex h-[min(3rem,60px)] min-w-0 flex-1 items-center gap-2.5 rounded-full pl-4.5 focus-within:outline-3 focus-within:outline-me">
          <Search className="size-5 shrink-0 text-muted" aria-hidden="true" />
          <span className="sr-only">Search your list and beyond</span>
          <input
            ref={input}
            type="search"
            value={typed}
            placeholder="Search any place"
            enterKeyHint="search"
            autoComplete="off"
            onFocus={() => {
              if (picked) closePlace()
              setAsking(true)
              list.go('full')
            }}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
          />
          {searching && (
            <button type="button" aria-label="Clear the search" onClick={() => { setQuery(''); setAsking(false); list.go('half') }} className="grid size-[min(3rem,56px)] shrink-0 place-items-center rounded-full text-muted">
              <X className="size-5" />
            </button>
          )}
        </label>
        <RoundButton label="Plan and share" onClick={() => setForm('others')} className="floats size-[min(3rem,56px)]"><Users className="size-5" /></RoundButton>
        <RoundButton label="Settings" onClick={() => setForm('settings')} className="floats size-[min(3rem,56px)]"><Settings2 className="size-5" /></RoundButton>
      </div>

      <Panel
        panel={list}
        start={tab === 'insights' ? 'full' : 'half'}
        fits={`${tab}${searching}${near[0]?.place.ids[0] ?? ''}`}
        hidden={picked !== null}
        overTabs
        label={searching ? 'Search results' : tab === 'new' ? 'Trending places' : tab === 'been' ? 'Places you have been to' : tab === 'insights' ? 'Insights' : 'Your places, nearest first'}
        floating={map && !staged && (<>
          {/* Two fingers do this on a phone. A mouse without a wheel and a keyboard have nothing else. */}
          <RoundButton label="Zoom in" onClick={() => zoomer.current?.(1)} className="floats hidden size-[min(3rem,56px)] text-muted any-pointer-fine:beside:grid"><Plus className="size-5.5" /></RoundButton>
          <RoundButton label="Zoom out" onClick={() => zoomer.current?.(-1)} className="floats hidden size-[min(3rem,56px)] text-muted any-pointer-fine:beside:grid"><Minus className="size-5.5" /></RoundButton>
          {gps && <RoundButton label="Show where I am" onClick={locate} className={`floats size-[min(3rem,56px)] ${here && !area ? 'text-me' : 'text-muted'}`}>
            {here || loc.status === 'finding' ? <LocateFixed className="size-5.5" /> : <LocateOff className="size-5.5" />}
          </RoundButton>}
        </>)}
        head={
          <header className="board-head on-board sticky top-0 z-10 mx-1.5 rounded-card bg-board text-white">
            <Grip>
              <Grabber onClick={() => { setAsking(false); list.go((list.ref.current?.scrollTop ?? 0) > 40 ? 'peek' : 'half') }} />
              <div className="flex flex-wrap items-center justify-between gap-x-3 px-4 beside:pt-4">
                {/* With very large text the button goes under the name instead of squeezing it. */}
                <h1 className="min-w-0 flex-1 basis-36 text-[1.4375rem]">
                  <button type="button" onClick={() => (searching ? input.current?.focus() : tab === 'been' ? list.go('half') : setForm('area'))} className="block w-full py-0.5 text-left active:opacity-70">
                    <span className="line-clamp-2 leading-[1.1] font-extrabold text-balance">
                      {searching ? (shown.length ? `${shown.length} on your list` : extra.length ? `${extra.length} ${extra.length === 1 ? 'place' : 'places'} to save` : 'Nothing on your list') : head}
                      {!searching && tab !== 'been' && <ChevronDown className="ml-0.5 inline-block size-5 align-[-0.1em]" strokeWidth={3} aria-hidden="true" />}
                    </span>
                    <span data-wrong={(!searching && !!whereWrong() && whereDetail() === whereWrong()) || undefined} className="line-clamp-2 text-[1rem] leading-snug text-board-soft">{searching ? `for “${query.trim()}”${shown.length || !extra.length ? '' : ', none on your list yet'}` : whereDetail()}</span>
                  </button>
                </h1>
                {headButton()}
              </div>
              {chips()}
            </Grip>
          </header>
        }
      >
        <div className="pb-6" {...pointing}>
          {asking && !searching && <SearchIdeas onPick={(words) => { setQuery(words); input.current?.blur() }} />}
          {searching ? results() : tab === 'new' ? discover() : tab === 'been' ? diary() : tab === 'insights' ? insights() : nearby()}
        </div>
      </Panel>

      {picked && (
        <Panel key={picked.ids[0]} panel={detail} label={picked.name} fits={route?.id ?? ''}>
          {isFind(picked) ? (
            <FindPanel
              find={picked}
              origin={origin}
              rough={rough}
              drive={origin && hasLocation(picked) ? knownDrive(origin, picked) : undefined}
              onSave={() => saveFind(picked)}
              onVisit={() => setTold(picked)}
              onSay={(text) => setToast({ text })}
              onPass={picked.source || around.finds.includes(picked) ? () => { trend.pass([picked.ids[0]]); closePlace() } : undefined}
              onClose={closePlace}
            />
          ) : <PlacePanel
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
            onVisit={() => setVisiting(picked.ids[0])}
            onAgain={() => { setAgain(true); setVisiting(picked.ids[0]) }}
            onPlan={() => setPlanning(picked.ids[0])}
          />}
        </Panel>
      )}

      {!picked && <Tabs tab={tab} onTab={show} onAdd={() => setForm('add')} />}

      {form === 'decide' && (
        <DecideSheet
          options={options()}
          rated={snap.places.filter((p) => p.stars > 0)}
          kind={eating && food && food !== 'other' ? `is:${food}` : filter}
          onAhead={ahead}
          onOpen={(p) => { closeForm(); openPlace(p) }}
          onPlan={(p) => { closeForm(); setPlanning(p.ids[0]) }}
          onClose={closeForm}
        />
      )}
      {form === 'swipe' && (
        <SwipeSheet
          finds={[...shownFinds(newFinds), ...shownFinds(newOthers)].filter((f) => !onList(f))}
          noun={NOUN[topic][1]}
          awayOf={awayOf}
          onSave={saveFind}
          onPass={(f) => trend.pass([f.ids[0]])}
          onClose={closeForm}
        />
      )}
      {form === 'rate' && (
        <RateRun
          places={snap.places.filter((p) => p.visited && !p.stars)}
          onRate={(p, change) => store.change({ type: 'update', ids: p.ids, patch: change })}
          onClose={closeForm}
        />
      )}
      {form === 'foods' && (
        <FoodRun
          places={snap.places.filter((p) => PASS[tab === 'insights' ? 'all' : filter](p) && !foodOf(p) && (p.category === 'food' || p.category === 'cafe'))}
          onSay={(p, change) => store.change({ type: 'update', ids: p.ids, patch: change })}
          onClose={() => { setForm(null); setFood('') }}
        />
      )}
      {form === 'ideas' && (
        <IdeasRun
          places={placeless(snap.places)} backend={backend} here={here} near={origin}
          onSay={(p, change) => store.change({ type: 'update', ids: p.ids, patch: change })}
          onClose={closeForm}
        />
      )}
      {form === 'others' && (
        <WithOthers
          guestOf={guestOf} canShare={mode === 'sheet' && guestOf === null} onHome={onHome}
          onDo={(d) => {
            setOuting(null)
            if ((d === 'dayout' || d === 'together') && !origin) return setForm('area')
            setForm(d)
          }}
          onLink={async (text) => { const wrong = await onLink(text); if (!wrong) closeForm(); return wrong }}
          onClose={closeForm}
        />
      )}
      {(form === 'together' || arrival?.type === 'round') && (
        <TogetherSheet
          key={arrival ? 'sent' : 'own'}
          options={options()} round={arrival?.type === 'round' ? arrival.round : null} awayOf={awayOf}
          onAhead={ahead}
          mineOf={(p) => byId(p.ids[0]) ?? findDuplicate(snap.places, p.name, '')}
          onOpen={(p) => { closeForm(); onArrived(); openPlace(p) }}
          onSay={(text) => setToast({ text })}
          onClose={() => { closeForm(); onArrived() }}
        />
      )}
      {arrival?.type === 'list' && (
        <ParcelSheet
          parcel={arrival.parcel} awayOf={awayOf} onAhead={ahead} has={(p) => mode !== 'sample' && Boolean(findDuplicate(snap.places, p.name, ''))}
          onSave={(sent) => {
            const rows = sent.map((s) => rowFrom(s, arrival.parcel.from))
            onArrived()
            // Sample places are nobody's list, so theirs begins here.
            if (mode === 'sample') return onBegin(rows)
            store.changeAll(rows.map((row) => ({ type: 'add', row })))
            setToast({ text: `Saved ${rows.length === 1 ? rows[0].name : say(rows.length)}`, undo: backend.canRemove ? () => store.changeAll(rows.map((row) => ({ type: 'remove', id: row.id }))) : undefined })
          }}
          onClose={onArrived}
        />
      )}
      {form === 'send' && <SendSheet items={items()} onSay={(text) => setToast({ text })} onClose={closeForm} />}
      {form === 'people' && <PeopleSheet backend={backend} linkFor={linkFor} onSay={(text) => setToast({ text })} onClose={closeForm} />}
      {form === 'dayout' && origin && (
        <DayOutSheet
          items={items().filter((i) => hasLocation(i.place) && i.place.confidence !== 'low')} start={outing} origin={origin}
          onSave={(places, day) => {
            const old = places.map((p) => ({ ids: p.ids, plan: p.planAt }))
            store.changeAll(places.map((p) => ({ type: 'update', ids: p.ids, patch: { plan_at: day } })))
            setToast({ text: `Planned for ${sayDay(day, there()).replace(/^on /, '')}`, undo: () => store.changeAll(old.map((o) => ({ type: 'update', ids: o.ids, patch: { plan_at: o.plan } }))) })
            closeForm()
          }}
          onSay={(text) => setToast({ text })}
          onOpen={(p) => { closeForm(); openPlace(p) }}
          onClose={closeForm}
        />
      )}
      {told && (
        <VisitSheet
          place={told} photo="" onNever={() => {}} onClose={() => setTold(null)}
          onSave={(visit, _undo, pictured) => (toldId.current = saveFind(told, visit, !pictured))}
          onPhoto={(f) => keepPhoto(toldId.current, f)}
        />
      )}
      {byId(visiting) && <Visit place={byId(visiting)!} again={again} onDone={() => { setVisiting(null); setAgain(false) }} onPatch={patch} onPhoto={keepPhoto} />}
      {byId(planning) && (
        <PlanSheet
          place={byId(planning)!}
          onSave={(day) => patch(byId(planning)!, { plan_at: day }, day ? `Planned for ${sayDay(day, there()).replace(/^on /, '')}` : 'Plan removed', { plan_at: byId(planning)!.planAt })}
          onClose={() => setPlanning(null)}
        />
      )}

      {form === 'add' && (
        <AddSheet
          backend={backend}
          places={snap.places}
          knownAreas={areas.map((a) => a.name)}
          here={here}
          near={origin}
          startAs={filter === 'all' ? 'food' : filter}
          key={typing?.drop.id}
          start={typing?.drop.link ?? start}
          byHand={Boolean(typing)}
          canPaste={mode !== 'preview'}
          onOpen={(p) => {
            closeForm()
            openPlace(p)
          }}
          // Whoever came from the shared links goes back to the others that wait.
          onClose={typing ? () => { setTyping(null); setForm('drops') } : closeForm}
          onSave={(row) => saveNew([row])}
          onSaveAll={saveNew}
        />
      )}
      {form === 'area' && (
        <AreaSheet
          areas={areas}
          canUseGps={gps}
          onGps={() => {
            setArea(null)
            trend.go('')
            if (loc.status !== 'found') retry()
            closeForm()
          }}
          onPick={(a) => {
            setArea(a)
            trend.go('')
            closeForm()
          }}
          onClose={closeForm}
        />
      )}
      {form === 'share' && <ShareSheet onAddress={mode === 'sheet' && guestOf === null ? backend.dropAddress : undefined} onClose={closeForm} />}
      {form === 'drops' && links.box && (
        <DropsSheet
          reading={links.reading}
          asking={links.asking}
          settled={links.settled}
          near={origin}
          onAdd={(a, picks) => void links.box?.add(a, picks)}
          onType={(a) => { setTyping(a); setForm('add') }}
          // The sheet says so for all of them at once, when it closes.
          onSkip={(a) => {
            const back = links.box?.skip(a)
            if (back) thrown.current.push(back)
            const all = thrown.current
            setToast({ text: all.length === 1 ? 'Link thrown away' : `${all.length} links thrown away`, undo: () => all.forEach((b) => b()) })
          }}
          onUndo={(s) => links.box?.undo(s)}
          onOpen={(id) => { const p = byId(id); if (p) { links.box?.told(); closeForm(); openPlace(p) } }}
          onClose={() => { links.box?.told(); closeForm() }}
        />
      )}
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
          guest={guestOf !== null}
          onHome={onHome}
          look={look}
          status={listStatus()}
          waiting={snap.waiting}
          loading={snap.loading}
          onRead={() => void store.sync()}
          onImport={onImport}
          onConnect={() => setForm('connect')}
          onShare={() => setForm('share')}
          onPhone={onPhone}
          onDisconnect={() => { save('searches', null); onDisconnect() }}
          search={trend.search}
          onKind={(s) => { closeForm(); closePlace(); setQuery(''); setAsking(false); seeKind(s, '') }}
          onClose={closeForm}
        />
      )}

      <input
        ref={photoFile} type="file" accept="image/*" className="hidden" aria-label="Photo of the last visit"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          const about = pictured.current
          if (!f || !about?.photo) return
          setToast((now) => (now && now.visit === about.visit ? { ...now, hold: 'saving' } : now))
          keepPhoto(about.photo, f, about.visit)
        }}
      />
      <div ref={message} aria-live="polite" className={`pointer-events-none fixed inset-x-0 z-30 px-3 beside:right-auto beside:left-(--side) beside:w-(--side-width) ${picked ? 'bottom-[max(1.25rem,env(safe-area-inset-bottom))]' : 'bottom-[calc(var(--tabs)+0.75rem)]'}`}>
        {toast && (
          <div className="lift arrive mx-auto flex min-h-[min(3.5rem,60px)] max-w-[28rem] flex-wrap items-center justify-end gap-x-1 rounded-ui bg-ink py-1 pr-2 pl-5 text-bg">
            <span className="mr-2 line-clamp-2 min-w-24 flex-1 font-bold">{toast.text}</span>
            {toast.photo && toast.hold !== 'saving' && (
              <button
                type="button"
                className="pointer-events-auto min-h-[max(44px,2rem)] shrink-0 rounded-ui px-2.5 font-extrabold underline underline-offset-4"
                onClick={() => {
                  pictured.current = toast
                  setToast({ ...toast, hold: 'choosing' })
                  photoFile.current!.oncancel = () => setToast((now) => (now && now.visit === toast.visit ? { ...now, hold: undefined } : now))
                  photoFile.current!.click()
                }}
              >
                Add photo
              </button>
            )}
            {toast.undo && (
              <button
                type="button"
                className="pointer-events-auto min-h-[max(44px,2rem)] shrink-0 rounded-ui px-2.5 font-extrabold underline underline-offset-4"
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
    </Hours.Provider>
    </Compass.Provider>
  )

  // ---------------------------------------------------------------- pieces that read the state above

  function whereText(): string {
    if (tab === 'been') return !shown.length ? 'Nowhere yet' : `Been to ${shown.length} ${shown.length === 1 ? 'place' : 'places'}`
    if (tab === 'new') {
      const { look, mine } = trend.shelf[topic]
      const name = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
      if (trend.there) return name(trend.there.area)
      if (look?.sights && origin) return 'Worth a trip'
      if (look && origin) return trendedIn(look.at) || (mine ? `Trending near ${look.area}` : 'Trending now')
      if (gps && !origin && loc.status === 'finding') return 'Finding you…'
      // Without a position a list can only be for its own area, and says so.
      if (look) return name(look.area)
      if (!origin) return 'Where are you?'
      return areaNow ? `Near ${areaNow}` : area ? `Near ${area.name}` : 'Near you'
    }
    const from = tab === 'insights'
    if (area) return `${from ? 'From' : 'Near'} ${area.name}`
    if (here || last) {
      const spot = here ?? last!
      const by = areas.map((a) => ({ a, m: distance(spot, a) })).sort((x, y) => x.m - y.m)[0]
      const name = by && by.m < 3_000 ? by.a.name : ''
      if (from) return name ? `From ${name}` : here ? 'From where you are' : 'From your last position'
      if (here) return name ? `Near ${name}` : 'Near you'
      return name ? `Last near ${name}` : 'Your last position'
    }
    if (gps && loc.status === 'finding') return 'Finding you…'
    return 'Where are you?'
  }

  /** Why the minutes may be wrong, or ''. This is never left out for want of room. See [data-wrong] in index.css. */
  function whereWrong(): string {
    if (area) return ''
    if (here) return here.accuracy > 500 ? `Only accurate to ${formatDistance(here.accuracy)}. Turn on Precise Location` : ''
    if (!gps || loc.status === 'finding') return ''
    return `${loc.status === 'off' ? 'Location is off' : 'No GPS signal'}${last ? `, last seen ${ago(last.at)}` : ''}`
  }

  function whereDetail(): string {
    if (tab === 'been') {
      const month = shown.filter((p) => p.visitedAt.startsWith(dayKey().slice(0, 7))).length
      return (order === 'best' && taste(shown)) || (month ? `${month} this month` : 'Your diary')
    }
    if (tab === 'new') {
      const { look, mine } = trend.shelf[topic]
      const n = `${newFinds.length} ${NOUN[topic][newFinds.length === 1 ? 0 : 1]}`
      const fresh = newFinds.filter((f) => !f.before).length
      // Without a list, or without a position, it matters more how sure it is where they are.
      if ((!look || !origin) && !trend.there && whereWrong()) return whereWrong()
      if (!look) {
        if (!origin && !trend.there) return gps && loc.status === 'finding' ? 'Allow location when your phone asks' : 'Tap to choose an area'
        return newOthers.length ? `${newOthers.length} ${NOUN[topic][newOthers.length === 1 ? 0 : 1].replace('ideas for', 'places for').replace('idea for', 'place for')} nearby` : around.state === 'loading' ? 'Looking around' : 'Tap to choose an area'
      }
      if (fresh < newFinds.length) return `${fresh} new, ${newFinds.length - fresh} from before`
      if (!newFinds.length) return ''
      if (look.sights) return trend.there || !origin ? `${n}, worth a trip` : `${n} around ${look.area}`
      const past = trendedIn(look.at)
      // The name of the area stands above, so the month goes here.
      if (trend.there || !origin) return `${n}, ${past ? past.replace('T', 't') : 'trending now'}`
      return mine ? (past ? `${n} near ${look.area}` : n) : past ? n : `${n}, found ${sayDay(dayKey(new Date(look.at)))}`
    }
    if (tab === 'insights' && origin) {
      const been = snap.places.filter((p) => p.visited).length
      return `${shown.length} to go${been ? `, ${been} been` : ''}`
    }
    if (area) return gps ? 'Tap to go back to your location' : 'Tap to change'
    if (whereWrong()) return whereWrong()
    if (here) {
      const n = near.filter((x) => x.metres < 5_000).length
      return n ? `${n} within 5 km` : 'Nothing within 5 km'
    }
    if (gps && loc.status === 'finding') return last ? 'Checking where you are now' : 'Allow location when your phone asks'
    return 'Tap to choose an area'
  }

  /** The one lively thing each page can do: choose for you, go through the finds, or rate what is unrated. */
  function headButton() {
    const look = 'on-board flex min-h-12 max-w-full shrink-0 items-center gap-2 rounded-ui bg-board-lift pr-4 pl-3.5 text-[1.0625rem] font-bold text-white hover:brightness-90 active:scale-[0.97] motion-safe:transition-transform'
    if (searching) return null
    if (tab === 'insights') return near.length > 1 && <button type="button" className={look} onClick={() => { setOuting(null); setForm('dayout') }}><RouteIcon className="size-5.5" aria-hidden="true" /> <span>Plan<span className="max-[359px]:sr-only"> a day</span></span></button>
    if (tab === 'near') return near.length > 2 && <button type="button" className={look} onClick={() => setForm('decide')}><Dices className="size-5.5" aria-hidden="true" /> <span>Pick<span className="max-[359px]:sr-only"> for me</span></span></button>
    if (tab === 'new') return [...newFinds, ...newOthers].some((f) => !onList(f)) && <button type="button" className={look} onClick={() => setForm('swipe')}><Layers className="size-5.5" aria-hidden="true" /> Swipe</button>
    const unrated = shown.filter((p) => !p.stars).length
    return unrated > 0 && <button type="button" className={look} onClick={() => setForm('rate')}><Star className="size-5.5" aria-hidden="true" /> Rate {unrated}</button>
  }

  function chips() {
    const row = <T extends string>(label: string, options: { value: T; label: ReactNode }[], value: T, set: (v: T) => void, pins = false) => (
      <div role="group" aria-label={label} className="flex flex-wrap px-2 pt-1 pb-2">
        {options.map((o) => {
          const on = value === o.value && !searching
          return (
            <button
              key={o.value} type="button" aria-pressed={on} onClick={() => { set(o.value); setQuery('') }}
              className={`min-h-11 min-w-11 grow rounded-[14px] font-bold beside:grow-0 ${pins ? 'grid justify-items-center gap-0.5 px-1.5 py-1 text-[1rem] leading-tight' : 'px-2.5 text-[1.0625rem]'} ${on ? 'bg-white text-board-ink' : 'text-white hover:bg-white/12 active:bg-white/20'}`}
            >
              {pins && (o.value === 'all' ? <span className="grid size-6 place-items-center" aria-hidden="true"><MapPin className="size-5.5" strokeWidth={2.4} /></span> : <PinMark sort={o.value as Sort} className="size-6" />)}
              <span>{o.label}</span>
            </button>
          )
        })}
      </div>
    )
    if (searching) return <div className="h-2" />
    if (tab === 'new') return row('What to show', FILTERS.filter((f): f is { value: Topic; label: ReactNode } => f.value !== 'all'), topic, setTopic, true)
    if (tab === 'been' && !shown.length) return <div className="h-2" />
    if (tab === 'been') return row('Order', [{ value: 'latest', label: 'Latest' }, { value: 'best', label: 'Best rated' }], order, setOrder)
    if (tab === 'insights') return origin ? row('How far', LIMITS.map((n) => ({ value: String(n), label: n === 60 ? '1 h' : <>{n}<span className="max-[359px]:sr-only"> min</span></> })), String(limit), (v) => setLimit(Number(v))) : <div className="h-2" />
    return row('What to show', FILTERS.filter((f) => f.value === 'all' || f.value === filter || snap.places.some(PASS[f.value])), filter, choose, true)
  }

  function nearby() {
    return (
      <>
        {/* The box is there before its words, or a screen reader does not say them. */}
        <div role="status">{notice()}</div>
        {guide && snap.places.length > 0 && (
          <div data-first className="card mx-2 mt-2 px-4 pt-3 pb-1"><PinGuide onSee={(s) => { choose(s); learned() }} onDone={learned} /></div>
        )}
        {plans()}
        {kinds()}
        {near.length > 0 && origin && groups()}
        {near.length > count && <More onSeen={() => setCount((c) => c + PAGE)} />}
        {origin && near.length <= count && noPin()}
        {!near.length && !(loose.length && origin) && empty()}
      </>
    )
  }

  /** The list as a whole. Without a position it still knows what is saved and what was done. */
  function insights() {
    return (
      <>
        {(!origin || !snap.places.length) && empty()}
        <MapGuard onFail={() => setToast({ text: 'That page could not be opened. Try again when there is signal' })}>
          <Suspense fallback={origin && <InsightsWaiting stage={stage} beside={beside} />}>
            <Insights
              places={snap.places} origin={origin} rough={rough} limit={limit} drives={times} look={`${look.colour}${dark}${look.glass}`} stage={stage} beside={beside}
              onOpen={openPlace} onKind={seeKind} onDayOut={seeDayOut} onRate={seeRates} onIdeas={seeIdeas} onFoods={seeFoods}
            />
          </Suspense>
        </MapGuard>
      </>
    )
  }

  /** The kinds of food, once there is more than one to choose from. */
  function kinds() {
    if (!eating) return null
    const all = snap.places.filter(PASS[filter])
    const known = foodsIn(all)
    const unknown = all.length - known.reduce((n, k) => n + k.count, 0)
    return known.length + (unknown ? 1 : 0) > 1 && <FoodRow kinds={known} unknown={unknown} value={food} onChange={(f) => { setFood(f); list.go('half', false) }} onSort={() => setForm('foods')} />
  }

  function noPin() {
    const ask = searching ? 0 : placeless(loose).length
    const part = (label: string, places: Place[], more?: ReactNode) => places.length > 0 && (
      <section key={label}>
        {(near.length > 0 || label === 'Anywhere') && <Band label={label} count={places.length} />}
        {more}
        <ul className="card mx-2 mt-2 overflow-clip">{places.slice(0, 120).map((p) => <PlaceRow key={p.ids[0]} place={p} away={null} onOpen={openPlace} />)}</ul>
      </section>
    )
    return (
      <>
        {part('No location yet', loose.filter((p) => !p.anywhere), ask > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2">
            <p className="min-w-0 flex-1 basis-48 leading-snug text-muted">Say where, and they join the list by distance.</p>
            <Button className="min-h-11" onClick={() => setForm('ideas')}>{ask === 1 ? 'Choose a place' : 'Choose places'}</Button>
          </div>
        ))}
        {part('Anywhere', loose.filter((p) => p.anywhere))}
      </>
    )
  }

  function results() {
    return (
      <>
        {near.length > 0 && groups()}
        {near.length > count && <More onSeen={() => setCount((c) => c + PAGE)} />}
        {near.length <= count && noPin()}
        <Elsewhere query={query} alone={!shown.length} places={snap.places} backend={backend} near={origin} awayOf={awayOf} onFound={setExtra} onOpen={(f) => { keepSearch(query); openPlace(f) }} onSave={(f) => { keepSearch(query); saveFind(f) }} />
      </>
    )
  }

  /** Some of what is on Discover, in the order of the list. */
  function shownFinds(of: Find[]): Find[] {
    const all = [...near.map((n) => n.place), ...loose].filter(isFind).filter((f) => of.includes(f))
    return [...all.filter((f) => !f.before), ...all.filter((f) => f.before)]
  }

  function discover() {
    return (
      <Discover
        topic={topic}
        trend={trend}
        finds={shownFinds(newFinds)}
        around={around}
        others={trend.there ? newOthers : shownFinds(newOthers)}
        gone={[...finds, ...others].filter((f) => trend.passed.includes(f.ids[0]))}
        area={trend.there?.name ?? areaNow}
        nearWhat={trend.there ? trend.there.name : area ? area.name : here ? 'you' : 'where you last were'}
        place={origin ? 'known' : gps && loc.status === 'finding' ? 'finding' : 'unknown'}
        onArea={() => setForm('area')}
        onRetry={gps ? retry : undefined}
        connected={mode === 'sheet'}
        guest={guestOf !== null}
        awayOf={awayOf}
        from={origin}
        savedAs={onList}
        onOpen={(f) => openPlace(onList(f) ?? f)}
        onSave={saveFind}
        onConnect={() => setForm('connect')}
      />
    )
  }

  function diary() {
    if (!shown.length) {
      return (
        <div className="px-5 py-6">
          <p className="text-[1.375rem] leading-tight font-extrabold">Nothing here yet</p>
          <p className="mt-1.5 text-muted">After you have been somewhere, open it and tap “I’ve been”. Your stars and the day are kept here.</p>
        </div>
      )
    }
    const line = (p: Place) => <BeenRow key={p.ids[0]} place={p} onOpen={openPlace} onRate={rate} />
    const groups = (order === 'best' ? byStars : byMonth)(shown).map((m) => (
      <section key={m.label}>
        <Band label={m.label} count={m.places.length} />
        <ul className="card mx-2 mt-2 overflow-clip">{m.places.map(line)}</ul>
      </section>
    ))
    if (order === 'latest' || shown.some((p) => p.stars)) return groups
    return (
      <>
        <p className="card mx-2 mt-2 px-4 py-4 text-[1.0625rem] leading-snug">Your favourites line up here, best first. Tap <b>Rate {shown.length}</b> above to begin.</p>
        {groups}
      </>
    )
  }

  /** What is planned, and once the day has passed, how it was. */
  function plans() {
    const today = dayKey(there())
    // Directions were opened a while ago, so they have probably been.
    const trips = tripsToAsk().flatMap((t) => {
      const p = byId(t.id)
      const day = dayKey(new Date(t.at))
      return p && (p.visited ? p.visitedAt < day : !(p.planAt && p.planAt < today)) ? [{ p, day }] : []
    })
    const all = snap.places.filter((p) => p.planAt && !p.visited).sort((a, b) => a.planAt.localeCompare(b.planAt))
    const over = all.filter((p) => p.planAt < today).reverse()
    // One question at a time, so the list itself stays on the first screen. Answering brings the next.
    const asks = [...trips, ...over.map((p) => ({ p, day: p.planAt }))].slice(0, 1)
    const next = all.filter((p) => p.planAt >= today && !trips.some((t) => t.p === p))
    const room = asks.length ? 1 : 2
    // A line saying there is one more takes as much room as the one more.
    const shown = allPlans || next.length === room + 1 ? next : next.slice(0, room)
    if (!asks.length && !next.length) return null
    // Two or more on one day are worth putting in order.
    const outings = [...new Set(shown.map((p) => p.planAt))].flatMap((day): [string, string[]][] => {
      const ids = next.filter((p) => p.planAt === day && hasLocation(p)).map((p) => p.ids[0])
      return origin && ids.length > 1 && ids.length <= 4 ? [[day, ids]] : []
    })
    return (
      <section aria-label="Your plans" className="@container card mx-2 mt-2 py-1.5">
        {asks.map(({ p, day }) => (
          <div key={p.ids[0]} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
            <p className="min-w-0 flex-1 basis-48 leading-snug">Did you go to <b>{p.name}</b> {p.visited ? 'again ' : ''}{sayDay(day)}?</p>
            <span className="flex gap-2 @max-[15rem]:w-full">
              <Button className="min-h-11 !bg-ink !text-bg @max-[15rem]:flex-1 @max-[15rem]:px-2" onClick={() => { setAgain(p.visited); setVisiting(p.ids[0]) }}>Yes</Button>
              <Button className="min-h-11 !bg-press @max-[15rem]:flex-1 @max-[15rem]:px-2" onClick={() => { endTrip(p.ids); if (p.planAt === day) patch(p, { plan_at: '' }, 'Back on your wishlist', { plan_at: p.planAt }); else wakeUp((n) => n + 1) }}>No</Button>
            </span>
          </div>
        ))}
        {shown.map((p) => (
          <button key={p.ids[0]} type="button" onClick={() => openPlace(p)} className="flex min-h-11 w-full flex-wrap items-center gap-x-3 px-4 py-1 text-left active:opacity-60">
            <b>{sayDay(p.planAt, there()).replace(/^on /, '').replace(/^./, (c) => c.toUpperCase())}</b>
            <span className="line-clamp-1 min-w-0 flex-1 basis-32 @max-[15rem]:line-clamp-5 @max-[15rem]:basis-full">{p.name}</span>
          </button>
        ))}
        {outings.map(([day, ids]) => (
          <button key={day} type="button" onClick={() => { setOuting({ day, ids }); setForm('dayout') }} className="min-h-11 px-4 text-left font-bold underline decoration-muted underline-offset-4 active:opacity-60">
            Put {sayDay(day, there()).replace(/^on /, '')} in order
          </button>
        ))}
        {next.length > room + 1 && (
          <button type="button" aria-expanded={allPlans} onClick={() => setAllPlans(!allPlans)} className="min-h-11 px-4 text-left font-bold underline decoration-muted underline-offset-4 active:opacity-60">
            {allPlans ? 'Show fewer plans' : `${next.length - room} more plans`}
          </button>
        )}
      </section>
    )
  }

  /** The menu, under a heading for each length of trip. */
  function groups() {
    const flat = searching
    const rows = near.slice(0, count)
    const parts = new Map<number, typeof rows>()
    for (const n of rows) parts.set(bandOf(n.metres), [...(parts.get(bandOf(n.metres)) ?? []), n])
    return [...parts].map(([band, list], i) => (
      <section key={band}>
        <Band label={rough && band === 0 ? 'Under 1 km' : BANDS[band].label} count={near.filter((n) => bandOf(n.metres) === band).length} />
        <ul className="card mx-2 mt-2 overflow-clip">
          {list.map((n, j) => (
            <PlaceRow key={n.place.ids[0]} place={n.place} away={away(n.place, n.metres)} lead={!flat && i + j === 0} onOpen={openPlace} />
          ))}
        </ul>
      </section>
    ))
  }

  function empty() {
    const title = 'text-[1.375rem] leading-tight font-extrabold'
    if (!snap.places.length) {
      if (guestOf !== null && snap.problem) return null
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
    return <p className="px-5 py-6 text-muted">Nothing left here. You have been to all of these.</p>
  }

  function notice() {
    const { problem, waiting, readAt, unkept, moved } = snap
    if (mode === 'sample') {
      const mine = snap.places.filter((p) => p.addedInApp).length
      return (
        <div className="border-b border-rule bg-panel px-5 py-4">
          <p className="text-[1.25rem] leading-tight font-extrabold">These are sample places</p>
          <p className="mt-1 mb-3 text-muted">Connect your Google Sheet to see your own.{unkept ? <b className="mt-1 block text-ink">{moved ? MOVED_ALONE : NO_ROOM_ALONE}</b> : mine > 0 && ` The ${mine === 1 ? 'place' : `${mine} places`} you saved ${mine === 1 ? 'is' : 'are'} kept on this phone, and will go to your sheet.`}</p>
          <div className="flex flex-wrap gap-2.5">
            <Button className="!bg-ink !text-bg" onClick={() => setForm('connect')}>Connect my Google Sheet</Button>
            <ImportButton quiet onImport={onImport} />
          </div>
        </div>
      )
    }
    const ask = inbox.length > QUIET ? inbox.length : inbox.filter((r) => r.same).length
    const lines: string[] = unkept ? [mode === 'file' ? (moved ? MOVED_ALONE : NO_ROOM_ALONE) : moved ? MOVED_SENDING : NO_ROOM_SENDING] : []
    if (problem && mode === 'sheet') {
      const whose = guestOf === null ? 'your sheet' : `${guestOf || 'your friend'}’s list`
      if (problem.code === 'offline') lines.push(`Could not reach ${whose}.${readAt ? ` Last read ${ago(readAt)}.` : ''}`)
      else if (problem.code === 'bad_key' && guestOf !== null) lines.push(`${guestOf || 'Your friend'} no longer shares this list with you.`)
      else if (problem.code === 'bad_key') lines.push('Your connect code no longer works. In your sheet, choose Dekat, then Connect a phone, for a new one.')
      else lines.push(problem.message)
    }
    if (problem && mode === 'preview') {
      lines.push(readAt ? `Google Sheets did not answer. Last read ${ago(readAt)}.` : 'Showing a saved copy of your list. Your live sheet did not answer.')
    }
    if (waiting > 0 && problem && !unkept) lines.push(`${waiting} ${waiting === 1 ? 'change is' : 'changes are'} kept here and will be sent when it works again.`)
    const shared = links.reading + links.asking.length + links.settled.length > 0
    if (!lines.length && !ask && !shared) return null
    const out = guestOf !== null && problem?.code === 'bad_key'
    return (
      <div className="space-y-1 border-b border-rule bg-panel px-5 py-1.5">
        {lines.map((l) => <p key={l} className="py-1.5">{l}</p>)}
        {out && <Button className="mb-2 !bg-ink !text-bg" onClick={onHome}>Back to my own list</Button>}
        <DropsStrip reading={links.reading} asking={links.asking.length} settled={links.settled.length} before={links.settled.filter((s) => s.before).length} onOpen={() => { thrown.current = []; setForm('drops') }} />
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
      if (snap.unkept) return `${total}. ${snap.moved ? MOVED : NO_ROOM}`
      return `${total}, kept on this phone.${snap.waiting ? ` ${snap.waiting} ${snap.waiting === 1 ? 'change' : 'changes'} on this phone will go to your sheet once it is connected.` : ' Connect your sheet to keep both in step.'}`
    }
    if (guestOf !== null) return `${guestOf || 'A friend'}’s list. ${total}${snap.readAt ? `, read ${ago(snap.readAt)}` : ''}.`
    return snap.readAt ? `${total}, read from your sheet ${ago(snap.readAt)}.` : `${total}, from a saved copy.`
  }
}

/** The visit form, with the person's own photo if they have one. */
function Visit({ place, again, onDone, onPatch, onPhoto }: { place: Place; again: boolean; onDone: () => void; onPatch: (p: Place, change: Patch, done: string, undo: Patch | null, bare?: boolean) => void; onPhoto: (id: string, f: File) => void }) {
  const pic = usePicture(place)
  return (
    <VisitSheet
      place={place}
      again={again}
      went={tripsToAsk().filter((t) => place.ids.includes(t.id)).map((t) => dayKey(new Date(t.at)))[0]}
      photo={pic?.own ? pic.src : ''}
      onSave={(change, undo, pictured) => { endTrip(place.ids); onPatch(place, change, place.visited && !again ? 'Saved' : 'In your diary', undo, !pictured) }}
      onPhoto={(f) => onPhoto(place.ids[0], f)}
      onNever={() => onPatch(place, { visited: false, visited_at: '', rating: '', ...(place.earlier.length ? { earlier_visits: '' } : {}) }, 'Back on your wishlist', { visited: true, visited_at: place.visitedAt, rating: place.stars || '', ...(place.earlier.length ? { earlier_visits: place.earlier.join(', ') } : {}) })}
      onClose={onDone}
    />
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
