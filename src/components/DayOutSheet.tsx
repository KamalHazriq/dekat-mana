import { ArrowUp, Navigation, Send } from 'lucide-react'
import { useContext, useEffect, useId, useMemo, useState } from 'react'
import { fetchTable, formatDrive } from '../data/routes'
import { Hours } from '../hooks/useHours'
import { bestOrder, nextQuarter, sayStay, STAY, STAYS, walkThrough, type Ride } from '../lib/dayout'
import { load, save } from '../lib/device'
import { distance, formatDistance, walkMinutes, walks, type Point } from '../lib/geo'
import { openAt, sayTime } from '../lib/hours'
import { tripUrl } from '../lib/maps'
import { hasLocation, type Place } from '../lib/places'
import { tell } from '../lib/tell'
import { inTraffic, paceOf } from '../lib/traffic'
import { dayKey, sayDay, soon, there } from '../lib/visits'
import { Chooser, type Item } from './Chooser'
import { DayButton } from './VisitSheet'
import { Button, LinkButton, RoundButton, Sheet } from './ui'

/** A phone's browser hands Google Maps four stops and no more. */
const MOST = 4

/** What was last worked out, so opening it again on the day shows the same plan. */
interface Kept {
  day: string
  time: string
  ids: string[]
  stays: Record<string, number>
}
const kept = () => load<Kept | null>('dayout', null)
const clockOf = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const at = (day: string, time: string) => {
  const [y, m, d] = day.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d, h || 0, min || 0)
}
const say = (d: Date) => sayTime(d.getHours() * 60 + d.getMinutes())

/** A few places in one day: in the order with the least driving, and with when you would get to each. */
export function DayOutSheet({ items, start, origin, onSave, onSay, onOpen, onClose }: {
  /** Everything on the wishlist that is on the map. */
  items: Item[]
  /** Places that are planned for one day already. */
  start: { day: string; ids: string[] } | null
  origin: Point
  onSave: (places: Place[], day: string) => void
  onSay: (text: string) => void
  onOpen: (p: Place) => void
  onClose: () => void
}) {
  const clock = useContext(Hours)
  const time = useId()
  const [again] = useState(() => {
    const k = kept()
    return start && k && k.day === start.day && k.ids.length === start.ids.length && k.ids.every((i) => start.ids.includes(i)) ? k : null
  })
  const [ids, setIds] = useState<string[]>(again?.ids ?? start?.ids.slice(0, MOST) ?? [])
  const [planning, setPlanning] = useState(Boolean(start))
  const [day, setDay] = useState(() => start?.day ?? (there().getHours() >= 20 ? soon()[1].day : dayKey(there())))
  const [from, setFrom] = useState(() => again?.time ?? (day === dayKey(there()) ? clockOf(nextQuarter()) : '10:00'))
  const [timed, setTimed] = useState(Boolean(again))
  const [stays, setStays] = useState<Record<string, number>>(again?.stays ?? {})
  /** An order somebody chose by hand stays as it is. */
  const [own, setOwn] = useState<string[] | null>(again?.ids ?? null)
  const [table, setTable] = useState<{ key: string; ride: Ride; guessed: boolean[][]; cut: boolean[][] } | null>(null)

  const places = useMemo(() => ids.flatMap((id) => items.find((i) => i.place.ids[0] === id)?.place ?? []).filter(hasLocation), [ids, items])
  const key = places.map((p) => p.ids[0]).join()
  useEffect(() => {
    if (!planning || !places.length) return
    let off = false
    const points = [origin, ...places]
    void fetchTable(points).then(({ minutes, guessed, cut }) => {
      const paces = points.map((a) => points.map((b) => paceOf(a, b)))
      const ride: Ride = (i, j, when) => {
        const d = distance(points[i], points[j])
        const drive = inTraffic(minutes[i][j] * 60, when, paces[i][j]) / 60
        // Around the corner is a walk, whatever the one-way streets say.
        return walks(d, false) ? Math.min(drive + 5, walkMinutes(d)) : drive
      }
      if (!off) setTable({ key, ride, guessed, cut })
    })
    return () => {
      off = true
    }
  }, [planning, key])

  const stay = places.map((p) => stays[p.ids[0]] ?? STAY[p.category])
  const begin = at(day, from)
  const isOpen = (i: number, when: Date) => openAt(clock.of(places[i]), when)
  const ready = table?.key === key ? table.ride : null
  const order = !ready ? null : own && own.length === places.length ? own.map((id) => places.findIndex((p) => p.ids[0] === id)) : bestOrder(ready, stay, begin, isOpen)
  const stops = ready && order ? walkThrough(order, ready, stay, begin, isOpen) : null

  /** The drives of this day that nobody worked out. The first point is where they start. */
  const legs = (stops ?? []).map((s, n) => [n ? stops![n - 1].i + 1 : 0, s.i + 1]).filter(([i, j]) => !walks(distance(i ? places[i - 1] : origin, places[j - 1]), false) && !table?.cut[i][j])
  /** The first stop that no road goes to. Nobody can say when they get there, or to any stop after it. */
  const lost = (stops ?? []).findIndex((s, n) => {
    const from = n ? stops![n - 1].i + 1 : 0
    return table?.cut[from][s.i + 1] && !walks(distance(from ? places[from - 1] : origin, places[s.i]), false)
  })
  const sure = (n: number) => lost < 0 || n < lost
  const guesses = legs.filter(([i, j]) => table?.guessed[i][j]).length

  function pickDay(d: string) {
    setDay(d)
    // A plan for today does not start in the past, and one for another day starts in the morning.
    if (d === dayKey(there()) && at(d, from) < there()) setFrom(clockOf(nextQuarter()))
    if (d !== dayKey(there()) && !timed) setFrom('10:00')
  }
  function earlier(n: number) {
    if (!order) return
    const next = order.map((i) => places[i].ids[0])
    next.splice(n - 1, 2, next[n], next[n - 1])
    setOwn(next)
  }

  if (!planning) {
    return (
      <Sheet
        title="Plan a day out" onClose={onClose}
        footer={<Button look="main" className="w-full text-[1.1875rem]" disabled={ids.length < 2} onClick={() => { setOwn(null); setPlanning(true) }}>{ids.length < 2 ? 'Choose at least two' : `Put ${ids.length} in order`}</Button>}
      >
        <Chooser items={items} value={ids} most={MOST} onChange={setIds} above={<p className="mb-4 text-muted">Two to four places. Dekat finds the order with the least driving, and when you would get to each.</p>} />
      </Sheet>
    )
  }

  const inOrder = order?.map((i) => places[i]) ?? []
  const text = () => [`${sayDay(day, there()).replace(/^on /, '').replace(/^./, (c) => c.toUpperCase())}`, ...(stops ?? []).map((s, n) => (sure(n) ? `${say(s.arrive)}  ${places[s.i].name}` : places[s.i].name))].join('\n')
  function keep() {
    save('dayout', { day, time: from, ids: inOrder.map((p) => p.ids[0]), stays } satisfies Kept)
    onSave(inOrder, day)
  }
  return (
    <Sheet
      title="Your day out" onClose={onClose}
      footer={
        <div className="@container"><div className="flex gap-2.5 @max-[17rem]:flex-wrap">
          {inOrder.length > 0 && <LinkButton look="main" href={tripUrl(inOrder)} className="min-w-0 flex-1 text-[1.1875rem] @max-[17rem]:basis-full"><Navigation className="size-5 shrink-0 fill-current" aria-hidden="true" /> Directions</LinkButton>}
          <Button className="px-5 text-[1.0625rem] @max-[17rem]:flex-1" disabled={!stops} onClick={keep}>Save the plan</Button>
        </div></div>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-bold" aria-hidden="true">Leave</span>
        <DayButton label="Which day?" value={day} min={dayKey(there())} onChange={(d) => d && pickDay(d)} className="relative inline-flex min-h-12 flex-1 basis-32 items-center justify-center gap-2 rounded-ui bg-panel px-3 font-bold @max-[10.5rem]:gap-1.5 @max-[10.5rem]:px-1.5 hover:bg-press active:bg-press">
          {sayDay(day, there()).replace(/^on /, '').replace(/^./, (c) => c.toUpperCase())}
        </DayButton>
        <label htmlFor={time} className="sr-only">Leave at</label>
        <input id={time} type="time" step={300} value={from} onChange={(e) => { if (e.target.value) { setTimed(true); setFrom(e.target.value) } }} className="tnum min-h-12 min-w-0 flex-1 basis-28 rounded-ui border-2 border-transparent bg-panel px-3 text-center font-bold @max-[10.5rem]:px-1.5 focus:border-ink focus:outline-none" />
      </div>
      {!stops ? <p className="py-6 text-muted" role="status">Working out the best order…</p> : (
        <ol className="@container mt-4 border-t border-rule" aria-label="Your stops, in order">
          {stops.map((s, n) => {
            const p = places[s.i]
            const id = p.ids[0]
            const way = distance(n ? places[stops[n - 1].i] : origin, p)
            return (
              <li key={id} className="flex gap-3 border-b border-rule py-3.5 @max-[17rem]:flex-wrap @max-[17rem]:justify-between @max-[17rem]:gap-y-2">
                <p className="tnum w-[4.75rem] shrink-0">
                  {sure(n) && <b className="mb-1.5 block text-[1.25rem] leading-none font-extrabold">{say(s.arrive).replace(/ (am|pm)$/, '')}<span className="ml-1 text-[0.9375rem] font-bold">{say(s.arrive).match(/(am|pm)$/)?.[0]}</span></b>}
                  <span className="block text-[0.875rem] leading-tight text-muted">{n === lost ? <>{formatDistance(way)}, <span className="whitespace-nowrap">no road</span></> : `${formatDrive({ seconds: s.ride * 60 })} ${walks(way, false) ? 'walk' : 'drive'}`}</span>
                </p>
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere] @max-[17rem]:order-last @max-[17rem]:basis-full">
                  <button type="button" onClick={() => onOpen(p)} className="-my-1.5 block min-h-11 w-full py-1.5 text-left text-[1.1875rem] leading-tight font-bold active:opacity-60">{p.name}</button>
                  {sure(n) && s.open === false && <p className="mt-0.5 leading-snug font-bold text-warn">Closed at that time</p>}
                  <span className="relative mt-1 -ml-1 inline-flex min-h-11 items-center px-1 text-muted underline decoration-current/40 decoration-2 underline-offset-4 has-focus-visible:outline-3 has-focus-visible:outline-me">
                    <span aria-hidden="true">Stay {sayStay(stay[s.i])}</span>
                    <select aria-label={`How long at ${p.name}`} value={stay[s.i]} onChange={(e) => setStays({ ...stays, [id]: Number(e.target.value) })} className="absolute inset-0 size-full cursor-pointer appearance-none bg-bg text-ink opacity-0">
                      {[...new Set([...STAYS, stay[s.i]])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{sayStay(m)}</option>)}
                    </select>
                  </span>
                </div>
                {n > 0 && <RoundButton label={`Go to ${p.name} earlier`} onClick={() => earlier(n)} className="self-center bg-panel active:bg-press"><ArrowUp className="size-5" /></RoundButton>}
              </li>
            )
          })}
        </ol>
      )}
      {stops && <p className="pt-3.5 text-muted">{lost < 0 ? `Done around ${say(stops[stops.length - 1].leave)}.` : `No road goes from ${lost ? places[stops[lost - 1].i].name : 'the start'} to ${places[stops[lost].i].name}, so there are no times from there on.`} {!legs.length ? '' : guesses > 0 && guesses === legs.length ? 'Driving times are guesses from the distance.' : `Driving times are for the usual traffic at each hour.${guesses ? ' Some are guesses from the distance.' : ''}`}</p>}
      <div className="flex flex-wrap gap-x-2 pt-1">
        <Button look="quiet" className="-ml-4" disabled={!stops} onClick={() => void tell(text(), tripUrl(inOrder)).then((r) => r !== 'shared' && onSay(r === 'copied' ? 'Copied, ready to paste' : 'That could not be shared'))}><Send className="size-4.5" aria-hidden="true" /> Send it</Button>
        {own && <Button look="quiet" onClick={() => setOwn(null)}>Best order</Button>}
        <Button look="quiet" onClick={() => setPlanning(false)}>Change the places</Button>
      </div>
    </Sheet>
  )
}
