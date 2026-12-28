import { useId, useState } from 'react'
import type { Backend, Candidate } from '../data/backend'
import { readMapsLink } from '../data/fromMaps'
import { distance, formatDistance, type Point } from '../lib/geo'
import { mapsSearchUrl, pointFromText } from '../lib/maps'
import { Button, field } from './ui'

/** Where a place is: found by name, from a Google Maps link, or right here. */
export function LocationFinder({
  backend, suggested, here, near, chosen, onChoose,
}: {
  backend: Backend
  /** What to search for if nothing is typed. */
  suggested: string
  /** The phone's real position, only when GPS is on. */
  here: Point | null
  near: Point | null
  chosen: Candidate | null
  onChoose: (c: Candidate | null) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [found, setFound] = useState<Candidate[] | null>(null)
  const [message, setMessage] = useState('')
  const query = (text || suggested).trim()

  const pin = (p: Point, address: string): Candidate => ({
    ...p, name: '', address, placeId: '', area: '', city: '', exact: true,
  })

  async function find() {
    setMessage('')
    setFound(null)
    const direct = pointFromText(query)
    if (direct) return onChoose(pin(direct, ''))
    const link = query.match(/https?:\/\/\S+/)?.[0]
    setBusy(true)
    try {
      if (link) {
        if (!backend.expandMapsLink) {
          setMessage('This link cannot be opened here. In Google Maps, press and hold the pin and paste the numbers it shows instead.')
          return
        }
        const { spot } = await readMapsLink(backend, link, near)
        if (spot) onChoose(spot)
        else setMessage('That link has no location in it. Try searching by name.')
        return
      }
      if (!backend.lookup) return
      const got = await backend.lookup(query, near)
      setFound(got)
      if (!got.length) setMessage('Nothing found. Add the area to the name, or paste a Google Maps link.')
    } catch {
      setMessage('The map search did not answer. You can save now and set the location later.')
    } finally {
      setBusy(false)
    }
  }

  if (chosen) {
    return (
      <div>
        <p className="mb-1.5 font-bold">Where it is</p>
        <div className="flex items-center gap-3 rounded-ui bg-panel py-2 pr-1 pl-3 @max-[17.5rem]:flex-wrap @max-[17.5rem]:gap-y-0">
          <p className="min-w-0 flex-1 leading-snug @max-[17.5rem]:basis-full">
            <span className="block font-bold">{chosen.name || 'Location set'}{near && <span className="tnum font-normal text-muted">, {formatDistance(distance(near, chosen))} away</span>}</span>
            <span className="line-clamp-2 text-[0.9375rem] text-muted">
              {chosen.address || `${chosen.lat.toFixed(5)}, ${chosen.lng.toFixed(5)}`}
            </span>
          </p>
          <Button look="quiet" className="@max-[17.5rem]:-ml-3" onClick={() => onChoose(null)}>Change</Button>
        </div>
      </div>
    )
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-bold">Where it is</label>
      <div className="flex gap-2 @max-[17.5rem]:flex-wrap">
        <input
          id={id}
          className={field}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (query) void find()
            }
          }}
          placeholder={backend.lookup ? suggested || 'Name and area, or a Maps link' : 'Google Maps link or 3.1579, 101.7116'}
          autoComplete="off"
          enterKeyHint="search"
        />
        <Button onClick={find} disabled={busy || !query || (!backend.lookup && !text)} className="min-h-12 shrink-0 @max-[17.5rem]:w-full">
          {busy ? 'Finding…' : 'Find'}
        </Button>
      </div>
      {here && (
        <Button look="quiet" className="-ml-4" onClick={() => onChoose(pin(here, 'Where you were when you added it'))}>
          I’m there right now
        </Button>
      )}
      <div aria-live="polite">
        {message && <p className="mt-2 text-[0.9375rem] text-warn">{message}</p>}
        {!!found?.length && (
          <ul className="mt-2 divide-y divide-rule overflow-hidden rounded-ui border-2 border-rule">
            {found.map((c, i) => (
              <li key={i}>
                <button type="button" onClick={() => onChoose(c)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left @max-[17.5rem]:flex-wrap @max-[17.5rem]:gap-y-0 hover:bg-panel active:bg-press">
                  <span className="min-w-0 flex-1 leading-snug @max-[17.5rem]:basis-full">
                    <span className="block font-bold">{c.name || c.address.split(',')[0]}</span>
                    <span className="line-clamp-2 text-[0.9375rem] text-muted">{c.address}</span>
                  </span>
                  {near && <span className="tnum shrink-0 text-muted">{formatDistance(distance(near, c))}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {found && query && !pointFromText(query) && (
          <p className="mt-2 text-[0.9375rem] text-muted">
            Not here?{' '}
            <a className="font-bold text-ink underline underline-offset-4" href={mapsSearchUrl(query)} target="_blank" rel="noopener noreferrer">
              Search Google Maps
            </a>
            , then share the place and paste its link above.
          </p>
        )}
      </div>
    </div>
  )
}
