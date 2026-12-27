import type { Food } from '../lib/foods'
import { Button } from './ui'

export type FoodPick = Food | '' | 'other'

/** The kinds of food in what is showing, as a second, quieter row under the board. */
export function FoodRow({ kinds, unknown, value, onChange, onSort }: {
  kinds: { value: Food; label: string; count: number }[]
  /** How many do not say what they serve. */
  unknown: number
  value: FoodPick
  onChange: (v: FoodPick) => void
  /** Opens the run that asks about those. */
  onSort: () => void
}) {
  const all: { value: FoodPick; label: string; count?: number }[] = [{ value: '', label: 'Every kind' }, ...kinds, ...(unknown ? [{ value: 'other' as const, label: 'Not said', count: unknown }] : [])]
  return (
    <>
      <div role="group" aria-label="Kind of food" className="no-bar flex gap-1.5 overflow-x-auto border-b border-rule px-5 py-2">
        {all.map((k) => (
          <button
            key={k.value} type="button" aria-pressed={value === k.value} onClick={() => onChange(value === k.value ? '' : k.value)}
            className={`min-h-11 shrink-0 rounded-[10px] px-3 font-bold ${value === k.value ? 'bg-ink text-bg' : 'bg-panel hover:bg-press active:bg-press'}`}
          >
            {k.label}{k.count !== undefined && <span className={`tnum ml-1.5 font-normal ${value === k.value ? '' : 'text-muted'}`}>{k.count}</span>}
          </button>
        ))}
      </div>
      {value === 'other' && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-rule bg-panel px-5 py-3">
          <p className="min-w-0 flex-1 basis-48 leading-snug">The names of these do not say what they serve.</p>
          <Button className="min-h-11 !bg-ink !text-bg" onClick={onSort}>Say what it is</Button>
        </div>
      )}
    </>
  )
}
