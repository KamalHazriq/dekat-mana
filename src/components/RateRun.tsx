import { useState } from 'react'
import type { Patch } from '../data/backend'
import { DOT, sortOf } from '../lib/kinds'
import { describe, type Place } from '../lib/places'
import { sayDay } from '../lib/visits'
import { useSeen } from './Picture'
import { Button, Sheet } from './ui'
import { BigStars } from './VisitSheet'

/** Goes through the visits with no rating yet. A star is one tap, and the next place comes by itself. */
export function RateRun({ places, onRate, onClose }: { places: Place[]; onRate: (p: Place, change: Patch) => void; onClose: () => void }) {
  const [run] = useState(places)
  const [at, setAt] = useState(0)
  const [stars, setStars] = useState(0)
  const [rated, setRated] = useState(0)
  const place = run[at]

  function next() {
    setStars(0)
    setAt((n) => n + 1)
  }
  function rate(n: number) {
    if (stars || !n) return
    setStars(n)
    setRated((r) => r + 1)
    onRate(place, { rating: n })
    // Long enough to see the stars fill in.
    setTimeout(next, 620)
  }

  return (
    <Sheet title={place ? 'How was it?' : 'All done'} onClose={onClose}>
      {place ? (
        <div>
          <div className="h-1.5 overflow-hidden rounded-full bg-panel" role="progressbar" aria-label="Places gone through" aria-valuemin={0} aria-valuemax={run.length} aria-valuenow={at}>
            <span className="block h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${(at / run.length) * 100}%` }} />
          </div>
          <div key={place.ids[0]} className="dealt pt-5">
            <Head place={place} />
            <div className="mt-6"><BigStars value={stars} onChange={rate} /></div>
          </div>
          <div className="mt-3 flex items-center justify-between pb-2">
            <Button look="quiet" className="-ml-4" onClick={() => { onRate(place, { visited: false, visited_at: '', ...(place.earlier.length ? { earlier_visits: '' } : {}) }); next() }}>I have not been here</Button>
            <span className="tnum text-muted">{at + 1} of {run.length}</span>
            <Button look="quiet" className="-mr-4" onClick={next}>Skip</Button>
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

function Head({ place }: { place: Place }) {
  const pic = useSeen(place)
  return (
    <div className="flex min-h-24 items-center gap-4">
      {pic && <img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-24 shrink-0 rounded-thumb border border-rule bg-panel object-cover" />}
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <h3 className="line-clamp-2 text-[1.625rem] leading-[1.1] font-extrabold">{place.name}</h3>
        <p className="mt-1 text-muted">
          <span className={`mr-1.5 inline-block size-2.5 rounded-[2px] ${DOT[sortOf(place)]}`} aria-hidden="true" />
          {describe(place)}
        </p>
        {place.visitedAt && <p className="text-muted">You went {sayDay(place.visitedAt)}</p>}
      </div>
    </div>
  )
}
