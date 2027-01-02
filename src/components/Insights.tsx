import { ArrowRight, Check, ChevronRight, Star } from 'lucide-react'
import { memo, useContext, useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formatDrive, guessMinutes, hasNoRoad, knownDrive } from '../data/routes'
import { Hours } from '../hooks/useHours'
import { foodOf, type Food } from '../lib/foods'
import { formatDistance, type Point } from '../lib/geo'
import { openAt, sayTime } from '../lib/hours'
import { placeless } from '../lib/ideas'
import {
  adviceOn, clustersOf, dayCurve, habitsOf, inReach, minutesAt, momentOf, OPENS, sayAdvice, sayGaps, sayHabit, sayMix, sideOf, spotsFrom, starGaps, visitMonths,
  type Cluster, type Habit, type Spot,
} from '../lib/insights'
import { INK, sortOf, type Sort } from '../lib/kinds'
import { astray, describe, type Place } from '../lib/places'
import { useHot } from '../map/hot'
import { trafficAt } from '../lib/traffic'
import { dayKey, parseDay, plus, soon } from '../lib/visits'
import { DayCurve } from './DayCurve'
import { Mark } from './Mark'
import { PlaceRow, type Away } from './PlaceCard'
import { Outline, Radar, Shape } from './Radar'
import { Band, Button, heading } from './ui'

const KINDS: { value: Sort; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'Cafes' },
  { value: 'activity', label: 'Activities' },
  { value: 'date', label: 'Dates' },
]
/** On a phone the list is one part of a longer page, so it starts short. */
const FEW = 4
const MANY = 40

interface Props {
  places: Place[]
  origin: Point | null
  rough: boolean
  /** How many minutes count as in reach. */
  limit: number
  /** Changes when more drives have been worked out. */
  drives: number
  look: string
  /** Where the page goes when the list stands beside it. On a phone it follows the header. */
  stage: HTMLElement | null
  beside: boolean
  onOpen: (p: Place) => void
  onKind: (sort: Sort, food: Food | '') => void
  onDayOut: (places: Place[]) => void
  onRate: () => void
  onIdeas: () => void
  onFoods: () => void
}

/** The list as a whole: what is in reach and when, where one trip does for several, and how what is saved compares with what is done. */
export default function Insights({ places, origin, rough, limit, drives, look, stage, beside, onOpen, onKind, onDayOut, onRate, onIdeas, onFoods }: Props) {
  const { of, now } = useContext(Hours)
  const today = dayKey(now)
  const [day, setDay] = useState(today)
  /** Minutes after midnight, or null for leaving now. */
  const [at, setAt] = useState<number | null>(null)
  const [only, setOnly] = useState<Sort | ''>('')
  const [chosen, setChosen] = useState('')
  // Midnight passes with the app open.
  useEffect(() => {
    if (day >= today) return
    setDay(today)
    setAt(null)
  }, [day, today])

  const clock = now.getHours() * 60 + now.getMinutes()
  const isToday = day === today
  const live = isToday && (at === null || at <= clock)
  const date = useMemo(() => parseDay(day) ?? now, [day])
  const from = isToday ? Math.min(OPENS, Math.floor(clock / 60) * 60) : OPENS
  const minute = live ? clock : (at ?? 12 * 60)
  const when = useMemo(() => (live ? now : momentOf(date, minute)), [live, now, date, minute])

  const spots = useMemo(
    () => (origin ? spotsFrom(places.filter((p) => !p.visited), origin, rough, (p) => knownDrive(origin, p), (m) => (guessMinutes(m) * 60) / 1.5)
      // No road goes to an island, however near it is, so no drive is short enough.
      .map((s) => (s.guessed && hasNoRoad(origin, s.place) ? { ...s, clear: Infinity, guessed: false } : s)) : []),
    [places, origin, rough, drives],
  )
  const shown = useMemo(() => (only ? spots.filter((s) => sortOf(s.place) === only) : spots), [spots, only])
  const every = useMemo(() => minutesAt(spots, when), [spots, when])
  const minutes = useMemo(() => (only ? minutesAt(shown, when) : every), [only, shown, every, when])
  const shut = useMemo(() => new Set(shown.flatMap((s, i) => {
    const hours = of(s.place)
    return hours && Number.isFinite(minutes[i]) && openAt(hours, plus(when, minutes[i])) === false ? [s.place.ids[0]] : []
  })), [shown, minutes, when, of])
  const curve = useMemo(() => dayCurve(shown, limit, date, from), [shown, limit, date, from])
  /** The circle glides its marks along, which it cannot do from nowhere. */
  const drawn = useMemo(() => minutes.map((m) => Math.min(m, 9_999)), [minutes])
  const n = minutes.filter((m) => m <= limit).length
  const each = useMemo(() => {
    const out: Record<Sort, number> = { food: 0, cafe: 0, activity: 0, date: 0 }
    spots.forEach((s, i) => { if (every[i] <= limit) out[sortOf(s.place)]++ })
    return out
  }, [spots, every, limit])
  const nNow = useMemo(() => inReach(shown, limit, now), [shown, limit, now])
  const advice = useMemo(() => adviceOn(curve, isToday ? { at: clock, n: nNow } : null), [curve, isToday, clock, nNow])

  const name = soon(now).find((x) => x.day === day)?.label ?? ''
  const which = isToday ? '' : `${name === 'Tomorrow' ? 'tomorrow' : name} `

  // The list may be a moment behind the finger, so the finger never waits for it.
  const later = useDeferredValue(when)
  const listed = useDeferredValue(shown)
  const label = useDeferredValue(live ? 'In reach now' : `In reach ${which}at ${sayTime(minute)}`)

  const title = (() => {
    if (n === 0 && advice.say !== 'wait') {
      const i = minutes.reduce((best, m, j) => (best < 0 || m < minutes[best] || (m === minutes[best] && shown[j].metres < shown[best].metres) ? j : best), -1)
      if (i >= 0) return `The nearest is ${shown[i].place.name}, ${Number.isFinite(minutes[i]) ? `${formatDrive({ seconds: minutes[i] * 60 })} away` : `${formatDistance(shown[i].metres)} away, and no road goes there`}.`
      return only ? `There are no ${NOUN[only][1]} left to go to.` : 'Nothing to go to has a pin yet.'
    }
    if (!live && isToday) {
      const more = n - nNow
      return more ? `${Math.abs(more)} ${more > 0 ? 'more' : 'fewer'} than if you leave now.` : 'The same as leaving now.'
    }
    return sayAdvice(advice, limit, isToday)
  })()

  const time = origin && (
    <section aria-label="When to leave" className="time-board on-board relative flex flex-col bg-board px-4 pt-1 pb-3 text-white beside:p-6">
      <div className="flex items-end gap-3.5">
        <p className="figure text-[6.5rem] leading-[0.74] beside:text-[clamp(7rem,13cqw,10.5rem)]">{n}</p>
        <p className="min-w-0 flex-1 text-[1.1875rem] leading-[1.15] font-bold beside:text-[1.4375rem]">
          {only ? NOUN[only][n === 1 ? 0 : 1] : n === 1 ? 'place' : 'places'} within {limit === 60 ? 'an hour' : `${limit} min`}
          <span className="block text-board-soft">{live ? 'if you leave now' : `leaving ${which}at ${sayTime(minute)}`}</span>
        </p>
      </div>
      <h2 className="mt-4 min-h-[2.4em] text-[1.25rem] leading-[1.2] font-extrabold text-balance beside:mt-auto beside:pt-5 beside:text-[1.5rem]">{title}</h2>
      <div className="mt-2">
        <DayCurve curve={curve} at={minute} n={n} high={beside ? 184 : 104} now={isToday ? clock : null} onAt={(t) => setAt(isToday && t <= clock ? null : t)} />
      </div>
      <div role="group" aria-label="Which day" className="mt-2 -mx-1 flex flex-wrap">
        {soon(now).map((s) => (
          <button
            key={s.day} type="button" aria-pressed={s.day === day} onClick={() => { setDay(s.day); setAt(null) }}
            className={`min-h-11 min-w-0 flex-auto rounded-[14px] px-1 text-[1rem] font-bold ${s.day === day ? 'bg-white text-board-ink' : 'text-white hover:bg-white/12 active:bg-white/20'}`}
          >{s.label}</button>
        ))}
      </div>
    </section>
  )

  const inside = shown.filter((_, i) => minutes[i] <= limit)
  const side = sideOf(inside)
  const guessed = inside.filter((s) => s.guessed).length
  const map = origin && (
    <section aria-label="Around you" className="card mx-2 mt-2 flex flex-col px-3 pt-4 pb-3 beside:m-0 beside:px-5 beside:pt-5">
      <h2 className={`px-1 ${heading}`}>{side ? `Mostly to the ${side}` : 'All around you'}</h2>
      <div className="mx-auto w-full max-w-[32rem]">
        <Radar
          spots={shown} minutes={drawn} shut={shut} limit={limit} look={look} chosen={chosen}
          label={`${n} ${n === 1 ? 'place' : 'places'} within ${limit} minutes${side ? `, mostly to the ${side}` : ''}. They are in the list too.`}
          onOpen={(id) => { const s = shown.find((x) => x.place.ids[0] === id); if (s) onOpen(s.place) }}
          onPick={setChosen}
        />
      </div>
      <div role="group" aria-label="What to show" className="grid grid-cols-4 gap-1">
        {KINDS.map((k) => (
          <button
            key={k.value} type="button" aria-pressed={only === k.value} onClick={() => setOnly(only === k.value ? '' : k.value)}
            className={`flex min-h-13 min-w-0 flex-col-reverse items-center justify-center rounded-[14px] px-0.5 py-1.5 leading-tight ${only === k.value ? 'bg-ink text-bg' : 'hover:bg-panel active:bg-press'}`}
          >
            <span className={`text-[0.9375rem] ${only === k.value ? '' : 'text-muted'}`}>{k.label}</span>{' '}
            <span className="flex items-center gap-1.5 text-[1.125rem] font-bold"><Shape sort={k.value} className={`size-3.5 ${only === k.value ? '' : INK[k.value]}`} /><span className="tnum">{each[k.value]}</span></span>
          </button>
        ))}
      </div>
      <Chosen id={chosen} spots={shown} minutes={minutes} shut={shut} onOpen={onOpen}>
        In the usual traffic for the hour.{guessed > 0 && ` ${guessed === inside.length && guessed > 1 ? 'These' : guessed} ${guessed === 1 ? 'time is a guess' : 'times are guesses'} from the distance.`}{shut.size > 0 && ' A hollow mark is closed by then.'}
      </Chosen>
    </section>
  )

  const list = origin && <Reach {...{ spots: listed, limit, rough, when: later, of, beside, label, onOpen }} />
  // An hour is close enough: nobody's day out changes with ten minutes.
  const rest = <Rest {...{ places, spots, hour: Math.floor(later.getTime() / 3_600_000), onOpen, onKind, onDayOut, onRate, onIdeas, onFoods }} />
  if (!beside) return <>{time}{map}{list}{rest}</>
  return (
    <>
      {list}
      {stage && createPortal(<><div className="stage-top">{time}{map}</div>{rest}</>, stage)}
    </>
  )
}

const NOUN: Record<Sort, [one: string, many: string]> = { food: ['place to eat', 'places to eat'], cafe: ['cafe', 'cafes'], activity: ['thing to do', 'things to do'], date: ['date idea', 'date ideas'] }

/** The same places as lines, nearest first. It is drawn after the number and the circle, so a long list never holds up a finger. */
const Reach = memo(function Reach({ spots, limit, rough, when, of, beside, label, onOpen }: Pick<Props, 'limit' | 'rough' | 'beside' | 'onOpen'> & { spots: Spot[]; when: Date; of: (p: Place) => string; label: string }) {
  const [all, setAll] = useState(false)
  const doors = useMemo(() => ({ of, now: when }), [of, when])
  const rows = useMemo(
    () => {
      const minutes = minutesAt(spots, when)
      return spots.map((s, i) => ({ s, min: minutes[i] })).sort((a, b) => a.min - b.min || a.s.metres - b.s.metres)
    },
    [spots, when],
  )
  const reach = rows.filter((r) => r.min <= limit)
  const beyond = rows.slice(reach.length, reach.length + (reach.length ? 3 : 6))
  const most = all ? Infinity : beside ? MANY : FEW
  const slow = trafficAt(when)
  const awayOf = (s: Spot): Away => ({
    metres: s.metres, rough: rough && s.metres < 500, bearing: s.bearing,
    ...(s.clear !== null && s.road !== undefined && { drive: { seconds: slow(s.clear, s.pace), clear: s.clear, metres: s.road } }),
  })
  const line = ({ s }: (typeof rows)[number]) => <PlaceRow key={s.place.ids[0]} place={s.place} away={awayOf(s)} onOpen={onOpen} />
  return (
    <Hours.Provider value={doors}>
      {reach.length > 0 && (
        <section>
          <Band label={label} count={reach.length} />
          <ul className="card mx-2 mt-2 overflow-clip">{reach.slice(0, most).map(line)}</ul>
          {reach.length > most && <div className="px-2 pt-2"><Button className="w-full" onClick={() => setAll(true)}>Show all {reach.length}</Button></div>}
        </section>
      )}
      {beyond.length > 0 && (beside || !reach.length) && (
        <section>
          <Band label="Out of reach" count={beyond.length} />
          <ul className="card mx-2 mt-2 overflow-clip">{beyond.map(line)}</ul>
        </section>
      )}
    </Hours.Provider>
  )
})

/** The dot under the finger or the mouse, in words. Until there is one, how sure the minutes are. */
function Chosen({ id, spots, minutes, shut, onOpen, children }: { id: string; spots: Spot[]; minutes: number[]; shut: Set<string>; onOpen: (p: Place) => void; children: ReactNode }) {
  const hot = useHot()
  const i = spots.findIndex((s) => s.place.ids[0] === (hot || id))
  if (i < 0) return <p className="mt-1 flex min-h-15 items-center px-1 text-[0.9375rem] leading-snug text-muted">{children}</p>
  const { place, road, metres } = spots[i]
  return (
    <button type="button" onClick={() => onOpen(place)} className="mt-1 flex min-h-15 w-full items-center gap-3 rounded-ui bg-panel px-3 text-left hover:bg-press active:bg-press">
      {Number.isFinite(minutes[i]) && <b className="figure shrink-0 text-[2.125rem] leading-none">{minutes[i]}</b>}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-1 leading-tight font-bold">{place.name}</span>
        <span className="line-clamp-1 text-[0.9375rem] leading-snug text-muted"><Mark place={place} className="mr-1.5" />{shut.has(place.ids[0]) ? 'Closed by then' : describe(place)}, {formatDistance(road ?? metres)}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
    </button>
  )
}

const TILE = 'card mx-2 mt-2 px-4 pt-4 pb-4 beside:m-0 beside:px-5 beside:pt-5 beside:pb-5'

/** What does not change with the hour. */
const Rest = memo(function Rest({ places, spots, hour, onOpen, onKind, onDayOut, onRate, onIdeas, onFoods }: Pick<Props, 'places' | 'onOpen' | 'onKind' | 'onDayOut' | 'onRate' | 'onIdeas' | 'onFoods'> & { spots: Spot[]; hour: number }) {
  const clusters = useMemo(() => clustersOf(spots, new Date(hour * 3_600_000)), [spots, hour])
  const habits = useMemo(() => habitsOf(places), [places])
  const gaps = useMemo(() => starGaps(places), [places])
  const months = useMemo(() => visitMonths(places), [places])
  const top = habits.slice(0, 8)
  // A handful says nothing about what somebody likes, and neither does food that does not say what it is.
  const lead = habits.find((h) => h.food || h.sort !== 'food')
  const said = lead && lead.saved >= 3 && lead.saved >= top[0].saved / 2
  const visits = months.reduce((t, m) => t + m.n, 0)
  const unrated = places.filter((p) => p.visited && !p.stars).length
  const wrong = places.filter((p) => !p.visited && astray(p))
  const ideas = placeless(places).length
  const unsaid = places.filter((p) => !p.visited && (p.category === 'food' || p.category === 'cafe') && !foodOf(p)).length
  const loose = wrong.length + (ideas ? 1 : 0) + (unsaid ? 1 : 0) > 0
  return (
    <div className="tiles">
      {clusters.length > 0 && (
        <section className={`${TILE} tile-wide`}>
          <h2 className={heading}>Park once, go to several</h2>
          <ul className="clusters mt-3">{clusters.map((c) => <Around key={c.places[0].ids[0]} cluster={c} onOpen={onOpen} onDayOut={onDayOut} />)}</ul>
        </section>
      )}
      {top.length > 0 && (
        <section className={TILE}>
          <h2 className={`${heading} text-balance`}>{said ? `You save ${sayHabit(lead)} most, and have ${lead.been ? `been to ${lead.been} of ${lead.saved}` : 'not been to any yet'}` : 'What you save, and where you have been'}</h2>
          <ul className="mt-3 -mx-2">
            {top.map((h) => <Saved key={h.label} habit={h} most={top[0].saved} onKind={onKind} />)}
          </ul>
        </section>
      )}
      {(gaps.length >= 3 || unrated > 0) && (
        <section className={TILE}>
          <h2 className={heading}>{sayGaps(gaps) || 'Your stars beside Google’s'}</h2>
          {gaps.length >= 3 ? (
            <>
              <ul className="mt-2 -mx-2">
                {gaps.slice(0, 5).map((g) => (
                  <li key={g.place.ids[0]}>
                    <button type="button" onClick={() => onOpen(g.place)} className="block min-h-11 w-full rounded-thumb px-2 py-2 text-left hover:bg-panel active:bg-press">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="line-clamp-1 leading-tight font-bold">{g.place.name}</span>
                        <span className="tnum shrink-0 text-[0.9375rem] text-muted">you <b className="text-ink">{g.mine}</b>, Google {g.google.toFixed(1)}</span>
                      </span>
                      <Track mine={g.mine} google={g.google} />
                    </button>
                  </li>
                ))}
              </ul>
              {unrated > 0 && <Button className="mt-2 w-full" onClick={onRate}>Rate {unrated} more</Button>}
            </>
          ) : (
            <>
              <p className="mt-1.5 leading-snug text-muted">Once three places have your stars, this shows where you and Google disagree.</p>
              <Button className="mt-3" onClick={onRate}>Rate {unrated} {unrated === 1 ? 'place' : 'places'}</Button>
            </>
          )}
        </section>
      )}
      {visits > 0 && (
        <section className={TILE}>
          <h2 className={heading}>{visits} {visits === 1 ? 'visit' : 'visits'} in twelve months</h2>
          <Months months={months} />
        </section>
      )}
      {loose && (
        <section className={TILE}>
          <h2 className={heading}>Worth putting right</h2>
          <ul className="mt-2 -mx-2">
            {wrong.slice(0, 4).map((p) => <Fix key={p.ids[0]} onClick={() => onOpen(p)} what={p.name}>The pin may be on “{p.matchedName}”</Fix>)}
            {wrong.length > 4 && <li className="px-2 py-1 text-[0.9375rem] text-muted">and {wrong.length - 4} more {wrong.length === 5 ? 'pin' : 'pins'} that may be wrong</li>}
            {ideas > 0 && <Fix onClick={onIdeas} what={`${ideas} with no location`}>{ideas === 1 ? 'It' : 'They'} cannot be sorted by distance yet</Fix>}
            {unsaid > 0 && <Fix onClick={onFoods} what={unsaid === 1 ? '1 that does not say what it serves' : `${unsaid} that do not say what they serve`}>Say it once and you can filter by it</Fix>}
          </ul>
        </section>
      )}
    </div>
  )
})

/** One kind: how much of it is saved, and how much of that they have been to. It opens what is left of it. */
function Saved({ habit: h, most, onKind }: { habit: Habit; most: number; onKind: Props['onKind'] }) {
  const all = h.been === h.saved
  const line = 'grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3 gap-y-1 rounded-thumb px-2 py-1.5 text-left'
  const words = (
    <>
      <span className="leading-tight font-bold">{h.label}</span>
      <span className="tnum text-[0.9375rem] leading-tight text-muted">
        {all ? <b className="text-ink"><Check className="mr-1 inline-block size-3.5 align-[-0.1em]" strokeWidth={3.5} aria-hidden="true" />{h.saved === 1 ? 'Been' : `Been to all ${h.saved}`}</b> : (
          <>{h.been > 0 && <><b className="text-ink">{h.been} been</b> of </>}{h.saved}<span className="sr-only"> saved</span><ChevronRight className="-mr-1 ml-0.5 inline-block size-4 align-[-0.2em]" aria-hidden="true" /></>
        )}
      </span>
      <span aria-hidden="true" className="col-span-2 flex h-2.5 gap-0.5" style={{ width: `${Math.max(4, (h.saved / most) * 100)}%` }}>
        {h.been > 0 && <span className="rounded-[3px] bg-key" style={{ flexGrow: h.been }} />}
        {!all && <span className="rounded-[3px] bg-key/28" style={{ flexGrow: h.saved - h.been }} />}
      </span>
    </>
  )
  return <li>{all ? <div className={line}>{words}</div> : <button type="button" onClick={() => onKind(h.sort, h.food)} className={`${line} hover:bg-panel active:bg-press`}>{words}</button>}</li>
}

const Fix = ({ what, onClick, children }: { what: string; onClick: () => void; children: ReactNode }) => (
  <li className="@container">
    <button type="button" onClick={onClick} className="flex min-h-14 w-full items-center gap-3 rounded-thumb px-2 py-1.5 text-left hover:bg-panel active:bg-press">
      <span className="min-w-0 flex-1 leading-tight"><b className="line-clamp-1 @max-[15rem]:line-clamp-none">{what}</b><span className="mt-0.5 line-clamp-2 @max-[15rem]:line-clamp-none text-[0.9375rem] text-muted">{children}</span></span>
      <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
    </button>
  </li>
)

/** One to five, with a ring where Google stands and a star where you do. */
function Track({ mine, google }: { mine: number; google: number }) {
  const x = (n: number) => `${((n - 1) / 4) * 100}%`
  return (
    <span aria-hidden="true" className="relative mx-2.5 mt-2.5 mb-1.5 block h-0.5 rounded-full bg-rule">
      <span className="absolute inset-y-0 bg-muted" style={{ left: x(Math.min(mine, google)), width: `${(Math.abs(mine - google) / 4) * 100}%` }} />
      <span className="absolute top-1/2 size-3.5 -translate-1/2 rounded-full border-[3px] border-muted bg-bg" style={{ left: x(google) }} />
      <Star className="absolute top-1/2 size-5.5 -translate-1/2 fill-star stroke-bg" strokeWidth={2.5} style={{ left: x(mine) }} />
    </span>
  )
}

function Months({ months }: { months: { key: string; label: string; n: number }[] }) {
  const most = Math.max(...months.map((m) => m.n))
  return (
    <ul className="mt-4 grid grid-cols-12 items-end gap-1">
      {months.map((m, i) => (
        <li key={m.key} className="min-w-0 text-center">
          <span className="tnum block text-[0.9375rem] leading-none font-bold">{m.n || ''}</span>
          <span aria-hidden="true" className={`mx-auto mt-1 block w-full max-w-6 rounded-t-[4px] ${m.n ? 'bg-key' : 'bg-rule'}`} style={{ height: m.n ? `${Math.max(6, (m.n / most) * 84)}px` : '2px' }} />
          <span className={`mt-1.5 block text-[0.8125rem] leading-none text-muted ${i % 2 ? '' : 'max-[430px]:invisible'}`}>{m.label}</span>
        </li>
      ))}
    </ul>
  )
}

/** A few places close together: how they lie, what they are, and a day made of them. */
function Around({ cluster: { places, area, walk, minutes }, onOpen, onDayOut }: { cluster: Cluster; onOpen: (p: Place) => void; onDayOut: (places: Place[]) => void }) {
  const mid = { lat: places.reduce((t, p) => t + p.lat, 0) / places.length, lng: places.reduce((t, p) => t + p.lng, 0) / places.length }
  const flat = places.map((p) => ({ p, x: (p.lng - mid.lng) * 111_320 * Math.cos((mid.lat * Math.PI) / 180), y: (mid.lat - p.lat) * 110_540 }))
  const far = Math.max(120, ...flat.map((f) => Math.hypot(f.x, f.y)))
  return (
    <li className="flex min-w-0 flex-col">
      <div className="flex items-center gap-4">
        <svg viewBox="-50 -50 100 100" className="size-24 shrink-0" aria-hidden="true">
          <circle r="48" className="fill-key/8 stroke-rule" strokeWidth="1" />
          {flat.map(({ p, x, y }) => <g key={p.ids[0]} transform={`translate(${(x / far) * 36} ${(y / far) * 36})`} className={`fill-current ${INK[sortOf(p)]}`}><Outline sort={sortOf(p)} /></g>)}
        </svg>
        <div className="min-w-0 flex-1">
          <h3 className="text-[1.1875rem] leading-[1.15] font-extrabold text-balance">{area ? `${places.length} in ${area}` : `${places.length} close together`}</h3>
          <p className="mt-1 text-[0.9375rem] leading-snug text-muted">{formatDrive({ seconds: minutes * 60 })} away, then at most {walk} min on foot</p>
          <p className="mt-0.5 text-[0.9375rem] leading-snug">{sayMix(places)}</p>
        </div>
      </div>
      <ul className="mt-2 -mx-2">
        {places.slice(0, 3).map((p) => (
          <li key={p.ids[0]}>
            <button type="button" onClick={() => onOpen(p)} className="flex min-h-11 w-full items-center gap-2 rounded-thumb px-2 text-left hover:bg-panel active:bg-press">
              <Mark place={p} /><span className="line-clamp-1 min-w-0">{p.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <Button className="mt-auto w-full" onClick={() => onDayOut(places.slice(0, 4))}>Plan a day here <ArrowRight className="size-4.5" aria-hidden="true" /></Button>
    </li>
  )
}
