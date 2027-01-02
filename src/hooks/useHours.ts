import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { hourFiles, hoursIn, loadBook } from '../data/hours'
import { signOf, type Sign } from '../lib/hours'
import type { Place } from '../lib/places'
import { there } from '../lib/visits'

interface Clock {
  /** Hours as they stand in the sheet, or failing that what the free map knows. */
  of: (p: Place) => string
  now: Date
}
export const Hours = createContext<Clock>({ of: (p) => p.hours, now: there() })

/** `places` are the ones whose hours may be asked for. */
export function useClock(places: Place[]): Clock {
  const files = useMemo(() => hourFiles(places).join(), [places])
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadBook>> | null>(null)
  const [now, setNow] = useState(() => there())
  useEffect(() => {
    if (!files) return
    let off = false
    // The list comes first. These are small files and can wait a moment.
    const t = setTimeout(() => void loadBook(files.split(',')).then((b) => off || setBook(b)), 600)
    return () => {
      off = true
      clearTimeout(t)
    }
  }, [files])
  useEffect(() => {
    const tick = setInterval(() => document.visibilityState === 'visible' && setNow(there()), 60_000)
    const wake = () => document.visibilityState === 'visible' && setNow(there())
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])
  return useMemo(() => {
    const found = new WeakMap<Place, string>()
    const of = (p: Place) => {
      if (p.hours || !book) return p.hours
      let hours = found.get(p)
      if (hours === undefined) found.set(p, (hours = hoursIn(book, p)))
      return hours
    }
    return { of, now }
  }, [book, now])
}

/** What to say about a place's door for someone `away` minutes from it. */
export function useSign(place: Place, away: number): Sign | null {
  const { of, now } = useContext(Hours)
  const hours = of(place)
  return useMemo(() => (hours ? signOf(hours, away, now) : null), [hours, away, now])
}
