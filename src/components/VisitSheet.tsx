import { Camera, CalendarDays, Star, Trash2 } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import type { Patch } from '../data/backend'
import type { Place } from '../lib/places'
import { dayKey, daysAgo, sayDay, soon, there, WORDS, visitAgain } from '../lib/visits'
import { Button, Field, field, LinkButton, Sheet } from './ui'

/** Five stars, big enough to hit while walking out of the shop. Tapping the same one again takes it off. */
export function BigStars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div>
      {/* The arrows only move between the stars. In a run of ratings, a star chosen is a star given. */}
      <div role="radiogroup" aria-label="Your rating" className="-mx-1 flex justify-between" onKeyDown={(e) => {
        const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
        if (!step) return
        e.preventDefault()
        const all = [...e.currentTarget.children] as HTMLElement[]
        all[Math.max(0, Math.min(4, all.indexOf(e.target as HTMLElement) + step))]?.focus()
      }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}, ${WORDS[n].toLowerCase()}`}
            onClick={() => onChange(value === n ? 0 : n)}
            className="grid h-16 min-w-0 flex-1 place-items-center active:scale-90 motion-safe:transition-transform"
          >
            <Star
              key={n <= value ? `on${value}` : 'off'} aria-hidden="true" strokeWidth={1.75}
              className={`size-[min(3rem,13vw)] ${n <= value ? 'pop fill-star text-star' : 'text-muted/70'}`} style={n <= value ? { animationDelay: `${n * 35}ms` } : undefined}
            />
          </button>
        ))}
      </div>
      <p className="mt-0.5 min-h-6 text-center text-[1.125rem] font-bold" aria-hidden="true">{WORDS[value] || <span className="font-normal text-muted">Tap a star</span>}</p>
    </div>
  )
}

/** Quick answers first, the calendar for everything else. */
export function DayPick({ label, value, quick, max, min, unsure, onChange }: {
  label: string
  value: string
  quick: { label: string; day: string }[]
  max?: string
  min?: string
  /** Words for having no day at all. */
  unsure?: string
  onChange: (day: string) => void
}) {
  const other = value !== '' && !quick.some((q) => q.day === value)
  const look = (on: boolean) => `relative inline-flex min-h-12 items-center justify-center gap-2 rounded-ui px-3 font-bold max-[359px]:gap-1.5 max-[359px]:px-1.5 last:odd:col-span-2 @max-[9.5rem]:last:odd:col-span-1 ${on ? 'bg-ink text-bg' : 'bg-panel hover:bg-press active:bg-press'}`
  return (
    <div className="@container"><div role="group" aria-label={label} className="grid grid-cols-2 gap-2 @max-[9.5rem]:grid-cols-1">
      {quick.map((q) => (
        <button key={q.day} type="button" aria-pressed={value === q.day} onClick={() => onChange(q.day)} className={look(value === q.day)}>{q.label}</button>
      ))}
      <DayButton label={`${label}: another day`} value={value} max={max} min={min} onChange={onChange} className={look(other)}>
        {other ? sayDay(value).replace(/^on /, '').replace(/^./, (c) => c.toUpperCase()) : 'Another day'}
      </DayButton>
      {unsure && <button type="button" aria-pressed={value === ''} onClick={() => onChange('')} className={look(value === '')}>{unsure}</button>}
    </div></div>
  )
}

/** Looks like any other button, and opens the phone's own calendar. */
export function DayButton({ label, value, min, max, onChange, className, children }: { label: string; value: string; min?: string; max?: string; onChange: (day: string) => void; className: string; children: ReactNode }) {
  return (
    <span className={`${className} has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-me`}>
      <CalendarDays className="size-5" aria-hidden="true" />
      <span aria-hidden="true">{children}</span>
      <input
        type="date" aria-label={label} value={value} max={max} min={min}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker()
          } catch {
            /* the browser opens it by itself */
          }
        }}
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
      />
    </span>
  )
}

/** After a visit: how it was, when, and anything worth remembering. One tap on a star is enough. */
export function VisitSheet({ place, went, again = false, photo, onSave, onPhoto, onNever, onClose }: {
  place: Place
  /** The day directions were opened, if they were. */
  went?: string
  /** One more visit to a place already in the diary, which keeps the days before it. */
  again?: boolean
  /** The person's own photo of it, if there is one. */
  photo: string
  onSave: (change: Patch, undo: Patch, pictured: boolean) => void
  onPhoto: (f: File) => void
  /** Puts it back on the wishlist. */
  onNever: () => void
  onClose: () => void
}) {
  const id = useId()
  const [stars, setStars] = useState(place.stars)
  // A visit saved without a day stays that way until one is chosen.
  const [day, setDay] = useState(place.visited && !again ? place.visitedAt : went ? went : place.planAt && place.planAt <= dayKey() ? place.planAt : dayKey())
  const [review, setReview] = useState(place.review)
  const file = useRef<HTMLInputElement>(null)
  const [shot, setShot] = useState<{ file: File; src: string } | null>(null)
  useEffect(() => () => void (shot && URL.revokeObjectURL(shot.src)), [shot])

  const src = shot?.src ?? photo

  function save() {
    onSave(
      { visited: true, ...(again ? visitAgain(place, day) : { visited_at: day }), plan_at: '', rating: stars || '', ...(review.trim() !== place.review ? { review: review.trim() } : {}) },
      { visited: place.visited, visited_at: place.visitedAt, ...(again ? { earlier_visits: place.earlier.join(', ') } : {}), plan_at: place.planAt, rating: place.stars || '', ...(review.trim() !== place.review ? { review: place.review } : {}) },
      Boolean(src),
    )
    if (shot) onPhoto(shot.file)
    onClose()
  }

  return (
    <Sheet title={again ? `How was ${place.name} this time?` : `How was ${place.name}?`} onClose={onClose} footer={<Button look="main" onClick={save} className="w-full text-[1.1875rem]">Save</Button>}>
      <div className="space-y-5">
        <BigStars value={stars} onChange={setStars} />
        <div>
          <h3 className="mb-1.5 font-bold">When did you go?</h3>
          <DayPick
            label="When did you go?" value={day} max={dayKey()} onChange={setDay} unsure={again ? undefined : 'Not sure'}
            quick={[{ label: 'Today', day: dayKey() }, { label: 'Yesterday', day: daysAgo(1) }]}
          />
        </div>
        <Field label="Worth remembering" htmlFor={`${id}-review`}>
          <textarea id={`${id}-review`} rows={2} maxLength={900} className={`${field} grows block min-h-17 resize-none py-2.5`} placeholder="What to order, who you went with" value={review} onChange={(e) => setReview(e.target.value)} />
        </Field>
        <div className="flex items-center gap-3">
          <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Your photo" onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) setShot({ file: f, src: URL.createObjectURL(f) })
          }} />
          {src && <img src={src} alt="Your photo" className="size-20 shrink-0 rounded-thumb object-cover" />}
          <div className="flex-1">
            <Button className="w-full" onClick={() => file.current?.click()}><Camera className="size-5" aria-hidden="true" /> {src ? 'Change the photo' : 'Add a photo'}</Button>
            {!src && <p className="mt-1.5 text-[0.9375rem] text-muted">Only if you like. It stays on this phone.</p>}
          </div>
        </div>
        {place.visited && !again && (
          <div className="border-t border-rule pt-3">
            <Button look="quiet" className="-ml-4" onClick={() => { onNever(); onClose() }}><Trash2 className="size-5" aria-hidden="true" /> I have not been here</Button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** A day to go. It shows at the top of the list, and afterwards the app asks how it was. */
export function PlanSheet({ place, onSave, onClose }: { place: Place; onSave: (day: string) => void; onClose: () => void }) {
  const [day, setDay] = useState(place.planAt)
  const calendar = () => {
    const from = day.replace(/-/g, '')
    const [y, m, d] = day.split('-').map(Number)
    const to = dayKey(new Date(y, m - 1, d + 1)).replace(/-/g, '')
    return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: place.name, dates: `${from}/${to}`, location: place.address || [place.name, place.area, place.city].filter(Boolean).join(', ') })}`
  }
  return (
    <Sheet
      title={`Plan ${place.name}`} onClose={onClose}
      footer={<Button look="main" disabled={!day || day === place.planAt} onClick={() => { onSave(day); onClose() }} className="w-full text-[1.1875rem]">{day ? `Go ${sayDay(day, there())}` : 'Pick a day'}</Button>}
    >
      <DayPick label="When are you going?" value={day} min={dayKey(there())} quick={soon()} onChange={setDay} />
      <div className="mt-4 flex flex-wrap gap-2.5 empty:hidden">
        {day && <LinkButton href={calendar()} look="quiet" className="-ml-4">Add to Google Calendar</LinkButton>}
        {place.planAt && <Button look="quiet" className="-ml-4" onClick={() => { onSave(''); onClose() }}>No plan</Button>}
      </div>
    </Sheet>
  )
}
