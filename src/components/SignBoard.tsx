import { bearing, compassWord, formatDistance, type Point } from '../lib/geo'
import { describe, type Near, type Place } from '../lib/places'
import { Arrow } from './ui'

/** The three nearest places, set out like the blue direction signs over a Malaysian road. */
export function SignBoard({ near, from, rough, heading, onOpen }: { near: Near[]; from: Point; rough: boolean; heading: number; onOpen: (p: Place) => void }) {
  return (
    <ol className="overflow-hidden rounded-sign border-[3px] border-sign-ink">
      {near.map(({ place, metres }, i) => {
        const b = bearing(from, place)
        const here = !rough && metres < 30
        return (
          <li key={place.ids[0]} className={i ? 'border-t-2 border-sign-ink' : ''}>
            <button
              type="button"
              onClick={() => onOpen(place)}
              className={`flex w-full items-center gap-3 px-3.5 text-left active:bg-sign-ink/10 ${i ? 'min-h-[74px] py-2.5' : 'min-h-[104px] py-4'}`}
            >
              {here ? <span className="size-8 shrink-0" /> : <Arrow turn={b - heading} className={i ? 'size-8' : 'size-9 min-[360px]:size-11'} />}
              <span className="min-w-0 flex-1">
                <span className={`leading-[1.1] font-semibold text-balance break-words ${i ? 'line-clamp-2 text-[1.25rem]' : 'line-clamp-3 text-[clamp(1.375rem,6.8vw,1.75rem)]'}`}>
                  {place.name}
                </span>
                <span className="mt-1 line-clamp-2 text-[0.9375rem] leading-snug text-sign-soft">{describe(place)}</span>
              </span>
              <span className={`tnum shrink-0 font-semibold whitespace-nowrap ${i ? 'text-[1.25rem]' : 'text-[clamp(1.375rem,6.8vw,1.75rem)]'}`}>
                {formatDistance(metres, rough)}
                {!here && <span className="sr-only"> {compassWord(b)}</span>}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
