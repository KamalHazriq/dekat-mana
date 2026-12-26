import { load, save } from '../lib/device'

/**
 * Google's own place card: photos, opening hours and reviews. Google allows
 * this card next to any map, unlike its plain photo service. The key is the
 * person's own and stays on this phone.
 */
export const googleKey = () => load<string>('googleKey', '')
export const looksLikeKey = (s: string) => /^AIza[\w-]{35}$/.test(s.trim())
export const saveGoogleKey = (k: string) => save('googleKey', k.trim() || null)

declare global {
  interface Window {
    google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } }
    gm_authFailure?: () => void
    dekatGoogleReady?: () => void
  }
}

let loading: Promise<void> | null = null
export const refused = new Set<() => void>()

export function loadGoogle(): Promise<void> {
  loading ??= new Promise<void>((ok, no) => {
    window.dekatGoogleReady = () => ok()
    window.gm_authFailure = () => refused.forEach((fn) => fn())
    const s = document.createElement('script')
    // Google checks which site a key is used from, so this one request says so.
    s.referrerPolicy = 'origin'
    s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
      key: googleKey(), v: 'weekly', loading: 'async', libraries: 'places', region: 'MY', callback: 'dekatGoogleReady',
    })}`
    s.onerror = () => {
      loading = null
      s.remove()
      no(new Error('offline'))
    }
    document.head.append(s)
  }).then(async () => {
    await window.google?.maps?.importLibrary?.('places')
  })
  return loading
}
