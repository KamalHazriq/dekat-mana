import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { hoursIn, loadBook } from '../data/hours'
import { signOf, type Sign } from '../lib/hours'
import type { Place } from '../lib/places'

interface Clock {
  /** Hours as they stand in the sheet, or failing that what the free map knows. */
  of: (p: Place) => string
  now: Date
}
export const Hours = createContext<Clock>({ of: (p) => p.hours, now: new Date() })

export function useClock(): Clock {
  const [book, setBook] = useState<Awaited<ReturnType<typeof loadBook>> | null>(null)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    // The list comes first. This is a small file and can wait a moment.
    const t = setTimeout(() => void loadBook().then(setBook, () => {}), 600)
    const tick = setInterval(() => document.visibilityState === 'visible' && setNow(new Date()), 60_000)
    const wake = () => document.visibilityState === 'visible' && setNow(new Date())
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearTimeout(t)
      clearInterval(tick)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])
  return useMemo(() => {
    const found = new Map<string, string>()
    const of = (p: Place) => {
      if (p.hours || !book) return p.hours
      const k = `${p.ids[0]} ${p.lat} ${p.name}`
      if (!found.has(k)) found.set(k, hoursIn(book, p))
      return found.get(k)!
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
