import { useContext, useId, useState } from 'react'
import type { Backend, Patch } from '../data/backend'
import { Hours } from '../hooks/useHours'
import { keptHours, sayWeek, tidyHours, typedHours } from '../lib/hours'
import { mapsUrl } from '../lib/maps'
import { hasLocation, type Place } from '../lib/places'
import { Button, Field, field, LinkButton, Sheet } from './ui'

/** What was typed, said back in words, so a slip shows before it is saved. */
export function HoursField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId()
  const read = tidyHours(value)
  return (
    <Field
      label="Opening hours" htmlFor={id}
      hint={value.trim() && <p id={`${id}-said`} aria-live="polite" className={`mt-1.5 leading-snug ${read ? 'text-muted' : 'text-warn'}`}>{read ? sayWeek(read) : 'Write it like 10am-10pm, closed Monday'}</p>}
    >
      <input id={id} className={field} value={value} maxLength={200} placeholder="10am-10pm, closed Monday" autoComplete="off" autoCapitalize="none" aria-describedby={value.trim() ? `${id}-said` : undefined} aria-invalid={Boolean(value.trim()) && !read} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

export function HoursSheet({ place, backend, onSave, onClose }: { place: Place; backend: Backend; onSave: (change: Patch, undo: Patch) => void; onClose: () => void }) {
  const known = useContext(Hours).of(place)
  const [text, setText] = useState(typedHours(place.hours || known))
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ words: string; source?: string }>({ words: !place.hours && known ? 'These come from OpenStreetMap. Change them if they are wrong.' : '' })
  const read = keptHours(text, place.hours || known)
  const same = read === place.hours || (!place.hours && read === known)

  async function look() {
    setBusy(true)
    setSaid({ words: '' })
    try {
      const got = await backend.hours!({ name: place.matchedName || place.name, area: [place.area, place.city].filter((x, i, a) => x && a.indexOf(x) === i).join(', ') || place.address })
      const hours = got.state === 'done' ? tidyHours(got.hours) : ''
      if (hours) setText(typedHours(hours))
      setSaid(
        got.state === 'off' ? { words: 'This needs your Claude key. In your sheet, choose Dekat, then Find trending places.' }
        : hours ? { words: 'Found on', source: got.state === 'done' ? got.source : '' }
        : { words: 'No page says when it is open.' },
      )
    } catch (e) {
      setSaid({ words: e instanceof Error ? e.message : 'That did not work. Try again in a moment.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="When is it open?" onClose={onClose}
      footer={<Button look="main" className="w-full text-[1.1875rem]" disabled={busy || (text.trim() !== '' && !read) || same} onClick={() => { onSave({ hours: read }, { hours: place.hours }); onClose() }}>{text.trim() || !place.hours ? 'Save hours' : 'Remove the hours'}</Button>}
    >
      <HoursField value={text} onChange={setText} />
      <p role="status" className="mt-3 leading-snug font-bold empty:hidden">
        {said.words}{said.source && <> <a href={said.source} target="_blank" rel="noopener noreferrer" className="underline decoration-current/35 decoration-2 underline-offset-4">{new URL(said.source).hostname.replace(/^www\./, '')}</a>. Check it, then save.</>}
      </p>
      <div className="mt-4 flex flex-wrap gap-2.5">
        {backend.hours && <Button className="flex-1 basis-40" disabled={busy} onClick={() => void look()}>{busy ? 'Looking…' : 'Look it up for me'}</Button>}
        {hasLocation(place) && <LinkButton href={mapsUrl(place)} className="flex-1 basis-40">See it on Google Maps</LinkButton>}
      </div>
      {backend.hours && <p className="mt-2 text-[0.9375rem] text-muted">Claude Haiku reads it from the web, for about 2 US cents on your key.</p>}
    </Sheet>
  )
}
