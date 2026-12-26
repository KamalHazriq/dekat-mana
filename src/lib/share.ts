import { findTikTokLink } from './caption'
import { findMapsLink } from './maps'

/**
 * A link handed to the app: "#add=…" from an iPhone Shortcut, or "?text=…&url=…"
 * from Android's share menu. Only TikTok and Google Maps links are taken, and the
 * address bar is cleaned at once.
 */
export function readSharedLink(hash: string, search: string): string {
  const parts: string[] = []
  if (hash.startsWith('#add=')) parts.push(hash.slice(5))
  const q = new URLSearchParams(search)
  for (const k of ['url', 'text', 'title']) parts.push(q.get(k) ?? '')
  for (const raw of parts) {
    let text = raw
    try {
      text = decodeURIComponent(raw)
    } catch {
      /* a stray % is fine */
    }
    const link = findTikTokLink(text) || findMapsLink(text)
    if (link) return link
  }
  return ''
}

export function takeSharedLink(): string {
  const link = readSharedLink(location.hash, location.search)
  if (link || location.hash.startsWith('#add=')) history.replaceState(null, '', location.pathname)
  return link
}
