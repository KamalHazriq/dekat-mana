import { useCallback, useEffect, useRef, useState } from 'react'
import { distance, type Point } from '../lib/geo'

export type LocationState =
  | { status: 'finding'; last: Fix | null }
  | { status: 'found'; fix: Fix }
  | { status: 'off'; last: Fix | null }
  | { status: 'failed'; last: Fix | null }

export interface Fix extends Point {
  /** Radius in metres that the phone is confident about. */
  accuracy: number
  at: number
}

const KEY = 'dekat.lastFix'
/** With no word from GPS for this long, the last position is history, not "where you are". */
const STALE = 2 * 60_000

function lastFix(): Fix | null {
  try {
    const f = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Fix | null
    return f && typeof f.lat === 'number' && typeof f.lng === 'number' ? f : null
  } catch {
    return null
  }
}

/**
 * Follows the phone while the app is on screen, and stops when it is not, to
 * save battery. The list only moves after 25 m, so it does not shuffle under a thumb.
 */
export function useLocation(enabled: boolean): { state: LocationState; retry: () => void } {
  const [state, setState] = useState<LocationState>(() => ({ status: 'finding', last: lastFix() }))
  const [attempt, setAttempt] = useState(0)
  const shown = useRef<Fix | null>(null)
  const heard = useRef(0)
  const stored = useRef(0)

  useEffect(() => {
    if (!enabled) return
    if (!('geolocation' in navigator)) {
      setState({ status: 'off', last: lastFix() })
      return
    }
    let watch: number | null = null
    const remember = (fix: Fix) => {
      if (Date.now() - stored.current < 20_000) return
      stored.current = Date.now()
      try {
        localStorage.setItem(KEY, JSON.stringify(fix))
      } catch {
        /* private mode */
      }
    }
    const stop = () => {
      if (watch !== null) navigator.geolocation.clearWatch(watch)
      watch = null
    }
    const start = () => {
      stop()
      if (shown.current && Date.now() - heard.current > STALE) {
        shown.current = null
        setState({ status: 'finding', last: lastFix() })
      }
      watch = navigator.geolocation.watchPosition(
        ({ coords, timestamp }) => {
          const fix: Fix = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, at: timestamp || Date.now() }
          heard.current = Date.now()
          remember(fix)
          const old = shown.current
          const better = old && fix.accuracy < old.accuracy * 0.6
          if (old && !better && distance(old, fix) < 25) return
          shown.current = fix
          setState({ status: 'found', fix })
        },
        (err) => {
          // A weak signal after a good fix is not worth an error screen.
          if (err.code === err.PERMISSION_DENIED) {
            shown.current = null
            setState({ status: 'off', last: lastFix() })
          } else if (!shown.current || Date.now() - heard.current > STALE) {
            shown.current = null
            setState({ status: 'failed', last: lastFix() })
          }
        },
        { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
      )
    }
    const onVisible = () => (document.visibilityState === 'visible' ? start() : stop())
    onVisible()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, attempt])

  const retry = useCallback(() => {
    shown.current = null
    setState({ status: 'finding', last: lastFix() })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
