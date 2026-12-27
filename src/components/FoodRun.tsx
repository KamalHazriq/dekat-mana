import type { Patch } from '../data/backend'
import { FOODS } from '../lib/foods'
import type { Place } from '../lib/places'
import { Run, RunHead } from './Run'

/** What each of these serves, one tap for each. */
export function FoodRun({ places, onSay, onClose }: { places: Place[]; onSay: (p: Place, change: Patch) => void; onClose: () => void }) {
  return (
    <Run
      title="What do they serve?" places={places} onClose={onClose}
      done={(n) => (n ? `${n} ${n === 1 ? 'place now says' : 'places now say'} what they serve.` : 'You can do this any time.')}
      ask={(p, next) => (
        <>
          <RunHead place={p} />
          <div role="group" aria-label={`What ${p.name} serves`} className="mt-5 grid grid-cols-2 gap-2 pb-2 min-[420px]:grid-cols-3">
            {FOODS.map((f) => (
              <button key={f.value} type="button" onClick={() => { onSay(p, { cuisine: f.label }); next() }} className="min-h-12 rounded-ui bg-panel px-2 leading-tight font-bold hover:bg-press active:scale-[0.98] active:bg-press">{f.label}</button>
            ))}
          </div>
        </>
      )}
    />
  )
}
