import { DOT, GLYPH, type Sort } from '../lib/kinds'
import { Button, heading } from './ui'

/** A pin without its point: the colour and the drawing it has on the map. */
export function PinMark({ sort, className = 'size-6' }: { sort: Sort; className?: string }) {
  const g = GLYPH[sort]
  return (
    <span className={`grid shrink-0 place-items-center rounded-[8px] border-2 border-(--c-ring) text-on-kind ${DOT[sort]} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-[62%]" fill={g.full ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round"><path d={g.d} /></svg>
    </span>
  )
}

const SAYS: { sort: Sort; name: string; about: string }[] = [
  { sort: 'food', name: 'Food', about: 'Places to eat' },
  { sort: 'cafe', name: 'Cafes', about: 'Coffee, cake, dessert' },
  { sort: 'activity', name: 'Activities', about: 'Things to do' },
  { sort: 'date', name: 'Date ideas', about: 'For two, and trips' },
]

/** What the colours on the map stand for. Each one is a button that shows only those. */
export function PinGuide({ onSee, onDone }: { onSee: (s: Sort) => void; onDone?: () => void }) {
  return (
    <section aria-label="What the pins mean" className="@container">
      {onDone && <h2 className={heading}>What the pins mean</h2>}
      <ul className="mt-2 grid grid-cols-2 gap-x-3 @max-[17rem]:grid-cols-1">
        {SAYS.map((s) => (
          <li key={s.sort}>
            <button type="button" onClick={() => onSee(s.sort)} className="flex min-h-14 w-full items-center gap-3 rounded-ui py-1.5 text-left hover:opacity-80 active:opacity-60">
              <PinMark sort={s.sort} className="size-9" />
              <span className="min-w-0 leading-tight"><b className="block">{s.name}</b><span className="text-[0.9375rem] text-muted">{s.about}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {onDone && <Button look="quiet" className="-ml-4" onClick={onDone}>Got it</Button>}
    </section>
  )
}
