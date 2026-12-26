import { nameFromMapsUrl, pointFromText } from '../lib/maps'
import type { Point } from '../lib/geo'
import type { Backend, Candidate } from './backend'

/** What a Google Maps link points at. `spot` is null when only a name could be read from it. */
export async function readMapsLink(backend: Backend, link: string, near: Point | null): Promise<{ name: string; spot: Candidate | null }> {
  const long = pointFromText(link) || nameFromMapsUrl(link) ? link : ((await backend.expandMapsLink?.(link)) ?? link)
  const full = nameFromMapsUrl(long)
  // "Warung Senja, Jalan SS4, 47301 Petaling Jaya": the name is the first part.
  const name = full.split(',')[0].trim()
  const point = pointFromText(long)
  if (point) {
    return { name, spot: { ...point, name, address: full.split(',').slice(1).join(',').trim(), placeId: '', area: '', city: '', exact: true } }
  }
  const found = full && backend.lookup ? await backend.lookup(full, near) : []
  return { name, spot: found[0] ?? null }
}
