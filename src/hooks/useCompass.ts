import { useCallback, useEffect, useState } from 'react'

type IOSOrientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }
type Reading = DeviceOrientationEvent & { webkitCompassHeading?: number }

/** Which way the phone points, in degrees from north. iPhones only allow it after a tap. */
export function useCompass() {
  const supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && navigator.maxTouchPoints > 0
  const [on, setOn] = useState(false)
  const [heading, setHeading] = useState<number | null>(null)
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
      setHeading((old) => (old !== null && Math.abs(((h - old + 540) % 360) - 180) < 4 ? old : h))
    }
    window.addEventListener(name, read)
    const none = setTimeout(() => setHeading((h) => (h === null && setRefused(true), h)), 3000)
    return () => {
      window.removeEventListener(name, read)
      clearTimeout(none)
    }
  }, [on])

  return { supported: supported && !refused, on: on && heading !== null, heading: heading ?? 0, start }
}
