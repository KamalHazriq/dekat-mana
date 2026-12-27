import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'

type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }
type Reading = DeviceOrientationEvent & { webkitCompassHeading?: number }

let heading: number | null = null
const hearers = new Set<() => void>()
/** Which way the phone points, in degrees from north. It changes many times a second, so only what turns with it listens. */
export const headingNow = () => heading
export function onHeading(fn: () => void) {
  hearers.add(fn)
  return () => {
    hearers.delete(fn)
  }
}
export const useHeading = () => useSyncExternalStore(onHeading, headingNow)

/** Whether the phone says which way it points. iPhones only allow it after a tap. */
export function useCompass() {
  const supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && navigator.maxTouchPoints > 0
  const [on, setOn] = useState(false)
  const [heard, setHeard] = useState(false)
  const [refused, setRefused] = useState(false)

  const start = useCallback(async () => {
    const api = DeviceOrientationEvent as IOSOrientation
    try {
      if (api.requestPermission && (await api.requestPermission()) !== 'granted') {
        setRefused(true)
        return
      }
      setOn(true)
    } catch {
      setRefused(true)
    }
  }, [])

  useEffect(() => {
    if (!on) return
    const name = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation'
    const read = (e: Event) => {
      const r = e as Reading
      const h =
        typeof r.webkitCompassHeading === 'number' ? r.webkitCompassHeading
        : r.absolute && r.alpha !== null ? (360 - r.alpha) % 360
        : null
      if (h === null || h < 0) return
      if (heading !== null && Math.abs(((h - heading + 540) % 360) - 180) < 4) return
      heading = h
      setHeard(true)
      hearers.forEach((fn) => fn())
    }
    window.addEventListener(name, read)
    const none = setTimeout(() => heading === null && setRefused(true), 3000)
    return () => {
      window.removeEventListener(name, read)
      clearTimeout(none)
    }
  }, [on])

  return useMemo(() => ({ supported: supported && !refused, on: on && heard, start }), [supported, refused, on, heard, start])
}
