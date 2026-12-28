import { History } from 'lucide-react'
import { ideasAt, pastSearches } from '../lib/searches'
import { there } from '../lib/visits'

/** Under an empty search box: what was looked for last, and what can be typed at all. */
export function SearchIdeas({ onPick }: { onPick: (words: string) => void }) {
  const past = pastSearches()
  const ideas = ideasAt(there().getHours()).filter((i) => !past.includes(i))
  const look = 'inline-flex min-h-11 items-center gap-2 rounded-ui bg-panel px-3.5 font-bold active:bg-press'
  return (
    // Keeps the keyboard where it is until one is chosen.
    <section aria-label="Things to search for" onMouseDown={(e) => e.preventDefault()} className="card mx-2 mt-2 px-4 pt-3.5 pb-4">
      <p className="leading-snug">Try a name, a dish, or a dish and an area.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {past.map((p) => <button key={p} type="button" onClick={() => onPick(p)} className={look}><History className="size-4.5 text-muted" aria-hidden="true" /><span className="sr-only">Searched before: </span><span className="max-w-48 truncate">{p}</span></button>)}
        {ideas.map((i) => <button key={i} type="button" onClick={() => onPick(i)} className={look}>{i}</button>)}
      </div>
    </section>
  )
}
