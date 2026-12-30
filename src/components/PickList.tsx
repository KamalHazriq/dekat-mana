import { distance, formatDistance, type Point } from '../lib/geo'
import type { Pick } from './DropsSheet'

/** Where a name was found, in a few words: its area, or the start of its address. */
export const whereOf = ({ spot }: Pick): string => (spot ? [spot.area, spot.city].filter((x, i, all) => x && all.indexOf(x) === i).join(', ') || spot.address : 'Not on the map yet')

/** How far a name is, or '' when nobody knows. */
export const farOf = ({ spot }: Pick, near: Point | null): string => (spot && near ? formatDistance(distance(near, spot), !spot.exact) : '')

/** The places one post is about, each with a tick. The whole line can be pressed. */
export function PickList({ options, chosen, onChange, near }: {
  options: Pick[]
  /** The positions that are ticked. */
  chosen: ReadonlySet<number>
  onChange: (next: ReadonlySet<number>) => void
  near: Point | null
}) {
  const flip = (i: number, tick: boolean) => {
    const next = new Set(chosen)
    if (tick) next.add(i)
    else next.delete(i)
    onChange(next)
  }
  return (
    <ul className="@container divide-y divide-rule border-y border-rule">
      {options.map((o, i) => (
        <li key={i}>
          <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2 active:opacity-70 @max-[9rem]:flex-wrap @max-[9rem]:gap-y-2">
            <span className="min-w-0 flex-1 leading-snug @max-[9rem]:basis-full">
              <span className="block font-bold">{o.name}</span>
              <span className="tnum block text-[0.9375rem] text-muted">{[whereOf(o), farOf(o, near)].filter(Boolean).join(', ')}</span>
            </span>
            <input type="checkbox" className="tick" checked={chosen.has(i)} onChange={(e) => flip(i, e.target.checked)} />
          </label>
        </li>
      ))}
    </ul>
  )
}
