import { nameFromMapsUrl, pointFromText } from '../lib/maps'
import type { Point } from '../lib/geo'
import type { Backend, Candidate } from './backend'

/**
 * What a Google Maps link points at. `spot` is null when only a name could be read from it. `pinned` when the link holds the
 * place's own point, and not only the middle of the map that was on the screen.
 */
export async function readMapsLink(backend: Backend, link: string, near: Point | null): Promise<{ name: string; spot: Candidate | null; pinned: boolean }> {
  const long = pointFromText(link) || nameFromMapsUrl(link) ? link : ((await backend.expandMapsLink?.(link)) ?? link)
  const full = nameFromMapsUrl(long)
  // "Warung Senja, Jalan SS4, 47301 Petaling Jaya": the name is the first part.
  const name = full.split(',')[0].trim()
  const point = pointFromText(long)
  if (point) {
    const said = decodeSafely(long)
    // "ll" is the middle of the map, and "q" is often only a name.
    const pinned = /!3d-?[\d.]+!4d-?\d/.test(said) || (/[?&](?:q|query|destination|daddr)=-?\d+(?:\.\d+)?\s*,\s*\+?-?\d/.test(said) && !/[?&]ll=/.test(said))
    return { name, pinned, spot: { ...point, name, address: full.split(',').slice(1).join(',').trim(), placeId: '', area: '', city: '', exact: true } }
  }
  const found = full && backend.lookup ? await backend.lookup(full, near) : []
  return { name, spot: found[0] ?? null, pinned: false }
}

function decodeSafely(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
