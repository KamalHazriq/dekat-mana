import { Navigation2 } from 'lucide-react'
import { createContext, useContext, useRef } from 'react'
import { useHeading, type useCompass } from '../hooks/useCompass'
import { compassWord, facing } from '../lib/geo'

/** The phone's compass, shared so that a tap in one place turns it on everywhere. */
export const Compass = createContext<ReturnType<typeof useCompass> | null>(null)

/** Turns the short way round, so passing north does not spin the arrow all the way back. */
function useTurn(to: number): number {
  const at = useRef(to)
  at.current += ((((to - at.current) % 360) + 540) % 360) - 180
  return at.current
}

/** Which way a place is. North is up, until a tap lets it follow the way the phone is held. */
export function Way({ bearing }: { bearing: number }) {
  const compass = useContext(Compass)
  const heading = useHeading()
  const live = compass?.on ? heading : null
  const north = useTurn(-(live ?? 0))
  const arrow = useTurn(bearing - (live ?? 0))
  const word = live === null ? compassWord(bearing) : facing(bearing - live)
  const turn = 'absolute inset-0 grid place-items-center motion-safe:transition-transform motion-safe:duration-200'
  const dial = (
    <>
      <span className="relative block size-20 shrink-0 rounded-full border-2 border-current/40" aria-hidden="true">
        <span className={turn} style={{ transform: `rotate(${north}deg)` }}><b className="mt-0.5 self-start text-[0.875rem] leading-none">N</b></span>
        <span className={turn} style={{ transform: `rotate(${arrow}deg)` }}><Navigation2 className="size-9 fill-current" /></span>
      </span>
      <b className="text-[1.25rem] leading-tight">{word[0].toUpperCase() + word.slice(1)}</b>
    </>
  )
  const look = 'card-way absolute top-4 left-4 flex items-center gap-3 text-left'
  if (!compass?.supported || live !== null) return <p className={look}>{dial}</p>
  return <button type="button" onClick={() => void compass.start()} className={`${look} rounded-ui pr-2 active:scale-[0.97] motion-safe:transition-transform`}>{dial}<span className="sr-only">. Follow the phone’s compass</span></button>
}
