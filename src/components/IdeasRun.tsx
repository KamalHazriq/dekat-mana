import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Backend, Candidate, Patch } from '../data/backend'
import { venuesFor } from '../data/ideas'
import { distance, formatDistance, type Point } from '../lib/geo'
import type { Place } from '../lib/places'
import { LocationFinder } from './LocationFinder'
import { Run, RunHead } from './Run'
import { Button } from './ui'

export const pinnedTo = (c: Candidate): Patch => ({
  lat: c.lat, lng: c.lng, address: c.address, google_name: c.name, place_id: c.placeId, geo_confidence: 'high', ...(c.area ? { area: c.area } : {}), ...(c.city ? { city: c.city } : {}),
})

/** "Bowling" is an idea, not a place. This asks where, with the nearest real ones to choose from. */
export function IdeasRun({ places, backend, here, near, onSay, onClose }: {
  places: Place[]
  backend: Backend
  here: Point | null
  near: Point | null
  onSay: (p: Place, change: Patch) => void
  onClose: () => void
}) {
  return (
    <Run
      title="Where would you do this?" places={places} onClose={onClose}
      done={(n) => (n ? `${n} ${n === 1 ? 'idea is' : 'ideas are'} sorted.` : 'You can do this any time.')}
      middle={{ label: 'Anywhere', onClick: (p) => onSay(p, { geo_confidence: 'anywhere' }) }}
      ask={(p, next) => <Where key={p.ids[0]} place={p} backend={backend} here={here} near={near} onChoose={(c) => { onSay(p, pinnedTo(c)); next() }} />}
    />
  )
}

function Where({ place, backend, here, near, onChoose }: { place: Place; backend: Backend; here: Point | null; near: Point | null; onChoose: (c: Candidate) => void }) {
  const [found, setFound] = useState<Candidate[] | null>(null)
  // Nobody knows what is nearest before it is known where they are, so then it is asked.
  const [other, setOther] = useState(!near)
  useEffect(() => {
    if (!near) return
    let off = false
    venuesFor(place.name, near).then((c) => off || setFound(c), () => off || setFound([]))
    return () => {
      off = true
    }
  }, [])
  return (
    <>
      <RunHead place={place} detail={Boolean(place.notes)} />
      {other ? (
        <div className="mt-5"><LocationFinder backend={backend} suggested={place.name} here={here} near={near} chosen={null} onChoose={(c) => c && onChoose(c)} /></div>
      ) : (
        <>
          {!found && <div role="status" aria-label="Looking for places" className="mt-5 space-y-2.5"><div className="waiting h-14 rounded-ui" /><div className="waiting h-14 rounded-ui" /><div className="waiting h-14 rounded-ui" /></div>}
          {found && found.length > 0 && (
            <ul className="mt-5 divide-y divide-rule overflow-hidden rounded-ui border-2 border-rule" aria-label={`Places for ${place.name}`}>
              {found.map((c, i) => (
                <li key={i} className="@container">
                  <button type="button" onClick={() => onChoose(c)} className="flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left @max-[15rem]:flex-wrap @max-[15rem]:gap-y-0 hover:bg-panel active:bg-press">
                    <span className="min-w-0 flex-1 leading-tight @max-[15rem]:basis-full">
                      <span className="line-clamp-2 @max-[15rem]:line-clamp-3 font-bold">{c.name}</span>
                      <span className="line-clamp-1 @max-[15rem]:line-clamp-3 text-[0.9375rem] text-muted">{c.address}</span>
                    </span>
                    {near && <span className="tnum shrink-0 text-muted">{formatDistance(distance(near, c))}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {found && !found.length && <p className="mt-4 text-muted">Nothing nearby goes by that name.</p>}
          {found && <Button className="mt-3 mb-1 w-full" onClick={() => setOther(true)}><Search className="size-5" aria-hidden="true" /> Somewhere else</Button>}
        </>
      )}
    </>
  )
}
