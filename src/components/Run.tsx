import { useState, type ReactNode } from 'react'
import { DOT, sortOf } from '../lib/kinds'
import { describe, type Place } from '../lib/places'
import { useSeen } from './Picture'
import { Words } from './PlaceCard'
import { Button, Sheet } from './ui'

/** Asks one small question about each of a few places. An answer brings the next one by itself. */
export function Run({ title, places, done, middle, ask, onClose }: {
  title: string
  places: Place[]
  /** What to say at the end, for how many were answered. */
  done: (n: number) => string
  /** A second answer that suits any place, between Back and Skip. */
  middle?: { label: string; onClick: (p: Place) => void }
  ask: (p: Place, next: () => void) => ReactNode
  onClose: () => void
}) {
  const [run] = useState(places)
  const [at, setAt] = useState(0)
  const [answered, setAnswered] = useState<Set<string>>(new Set())
  const place = run[at]
  function next(p: Place) {
    setAnswered((s) => new Set(s).add(p.ids[0]))
    setAt((n) => n + 1)
  }
  if (!place) {
    return (
      <Sheet title="All done" onClose={onClose}>
        <p className="text-[1.125rem]">{done(answered.size)}</p>
        <Button className="mt-4 mb-3 w-full !bg-ink !text-bg" onClick={onClose}>Back to the list</Button>
      </Sheet>
    )
  }
  return (
    <Sheet
      title={title} onClose={onClose}
      footer={
        <div className="flex items-center justify-between">
          <Button look="quiet" className={`-ml-4 ${at ? '' : 'invisible'}`} onClick={() => setAt((n) => n - 1)}>Back</Button>
          {middle && <Button look="quiet" onClick={() => { middle.onClick(place); next(place) }}>{middle.label}</Button>}
          <Button look="quiet" className="-mr-4" onClick={() => setAt((n) => n + 1)}>Skip</Button>
        </div>
      }
    >
      <div className="flex items-center gap-3">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel" role="progressbar" aria-label="Places gone through" aria-valuemin={0} aria-valuemax={run.length} aria-valuenow={at}>
          <span className="block h-full rounded-full bg-ink motion-safe:transition-[width] motion-safe:duration-300" style={{ width: `${(at / run.length) * 100}%` }} />
        </div>
        <span className="tnum text-[0.9375rem] text-muted">{at + 1} of {run.length}</span>
      </div>
      <div key={place.ids[0]} className="dealt pt-5">{ask(place, () => next(place))}</div>
    </Sheet>
  )
}

export function RunHead({ place, detail = true }: { place: Place; detail?: boolean }) {
  const pic = useSeen(place)
  return (
    <div className="flex items-center gap-4">
      {pic && <img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-20 shrink-0 rounded-thumb border border-rule bg-panel object-cover" />}
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <h3 className="line-clamp-2 text-[1.625rem] leading-[1.1] font-extrabold">{place.name}</h3>
        {detail && (
          <p className="mt-1 text-muted">
            <span className={`mr-1.5 inline-block size-2.5 rounded-[2px] ${DOT[sortOf(place)]}`} aria-hidden="true" />
            <Words of={describe(place)} />
          </p>
        )}
        {place.notes && detail && <p className="mt-1 line-clamp-2 text-[0.9375rem] leading-snug">{place.notes}</p>}
      </div>
    </div>
  )
}
