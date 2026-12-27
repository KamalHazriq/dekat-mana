import { useEffect, useRef, useState } from 'react'
import type { Patch } from '../data/backend'
import { DOT, sortOf } from '../lib/kinds'
import { describe, type Place } from '../lib/places'
import { dayKey, sayDay } from '../lib/visits'
import { useSeen } from './Picture'
import { Words } from './PlaceCard'
import { Button, Sheet } from './ui'
import { BigStars, DayButton } from './VisitSheet'

/** Goes through the visits with no rating yet. A star is one tap, and the next place comes by itself. */
export function RateRun({ places, onRate, onClose }: { places: Place[]; onRate: (p: Place, change: Patch) => void; onClose: () => void }) {
  const [run] = useState(places)
  const [at, setAt] = useState(0)
  /** What was given in this run, so going back shows it and it can be changed. */
  const [given, setGiven] = useState<Record<string, number>>({})
  const [days, setDays] = useState<Record<string, string>>({})
  const taken = useRef(new Set<string>())
  /** Runs while the stars fill in, before the next place comes. */
  const leaving = useRef(0)
  const place = run[at]
  const id = place?.ids[0] ?? ''
  const rated = Object.keys(given).length
  useEffect(() => () => clearTimeout(leaving.current), [])

  function go(by: number) {
    clearTimeout(leaving.current)
    leaving.current = 0
    setAt((n) => Math.max(0, n + by))
  }
  function rate(n: number) {
    if (leaving.current) return
    // The same star again, after coming back, means it was right.
    if (!n) return go(1)
    setGiven((g) => ({ ...g, [id]: n }))
    onRate(place, { rating: n, ...(taken.current.delete(id) ? { visited: true, visited_at: days[id] ?? place.visitedAt } : {}) })
    leaving.current = window.setTimeout(() => go(1), 620)
  }
  function never() {
    taken.current.add(id)
    setGiven(({ [id]: _, ...rest }) => rest)
    onRate(place, { visited: false, visited_at: '', rating: '', ...(place.earlier.length ? { earlier_visits: '' } : {}) })
    go(1)
  }

  return (
    <Sheet title={place ? 'How was it?' : 'All done'} onClose={onClose}>
      {place ? (
        <div>
          <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel" role="progressbar" aria-label="Places gone through" aria-valuemin={0} aria-valuemax={run.length} aria-valuenow={at}>
            <span className="block h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${(at / run.length) * 100}%` }} />
          </div>
          <span className="tnum text-[0.9375rem] text-muted">{at + 1} of {run.length}</span>
          </div>
          <div key={id} className="dealt pt-5">
            <Head place={place} day={days[id] ?? place.visitedAt} onDay={(day) => { setDays((d) => ({ ...d, [id]: day })); onRate(place, { visited_at: day }) }} />
            <div className="mt-6"><BigStars value={given[id] ?? 0} onChange={rate} /></div>
          </div>
          <div className="mt-3 flex items-center justify-between pb-2">
            <Button look="quiet" className={`-ml-4 ${at ? '' : 'invisible'}`} onClick={() => go(-1)}>Back</Button>
            <Button look="quiet" onClick={never}>I have not been here</Button>
            <Button look="quiet" className="-mr-4" onClick={() => go(1)}>Skip</Button>
          </div>
        </div>
      ) : (
        <div className="pb-3">
          <p className="text-[1.125rem]">{rated ? `You rated ${rated} ${rated === 1 ? 'place' : 'places'}.` : 'You can rate them any time.'}</p>
          <Button className="mt-4 w-full !bg-ink !text-bg" onClick={onClose}>Back to the list</Button>
        </div>
      )}
    </Sheet>
  )
}

function Head({ place, day, onDay }: { place: Place; day: string; onDay: (day: string) => void }) {
  const pic = useSeen(place)
  return (
    <div className="flex min-h-24 items-center gap-4">
      {pic && <img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-24 shrink-0 rounded-thumb border border-rule bg-panel object-cover" />}
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <h3 className="line-clamp-2 text-[1.625rem] leading-[1.1] font-extrabold">{place.name}</h3>
        <p className="mt-1 text-muted">
          <span className={`mr-1.5 inline-block size-2.5 rounded-[2px] ${DOT[sortOf(place)]}`} aria-hidden="true" />
          <Words of={describe(place)} />
        </p>
        <DayButton label="The day you went" value={day} max={dayKey()} onChange={onDay} className="relative -ml-2 inline-flex min-h-11 items-center gap-2 rounded-ui px-2 font-bold hover:bg-panel active:bg-panel">
          <span className={day ? '' : 'underline decoration-current/35 decoration-2 underline-offset-4'}>{day ? `You went ${sayDay(day)}` : 'Add the day you went'}</span>
        </DayButton>
      </div>
    </div>
  )
}
