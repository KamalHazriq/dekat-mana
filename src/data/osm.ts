import type { Point } from '../lib/geo'
import type { Candidate } from './backend'

interface Hit {
  lat: string
  lon: string
  name?: string
  display_name: string
  category?: string
  class?: string
  address?: Record<string, string>
}

/**
 * OpenStreetMap search. Free and needs no key, and its rules allow one search
 * per tap, never one per letter typed.
 */
export async function searchOpenStreetMap(query: string, near: Point | null): Promise<Candidate[]> {
  const q = new URLSearchParams({
    q: query, format: 'jsonv2', addressdetails: '1', limit: '5', countrycodes: 'my', 'accept-language': 'en',
  })
  if (near) {
    // Only roughly where the phone is, to about 10 km. The search does not need more.
    const [lat, lng] = [near.lat, near.lng].map((x) => Math.round(x * 10) / 10)
    q.set('viewbox', [lng - 0.5, lat + 0.5, lng + 0.5, lat - 0.5].map((x) => x.toFixed(1)).join())
  }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, { signal: AbortSignal.timeout(12_000) })
  if (!res.ok) throw new Error(`map search ${res.status}`)
  const hits = (await res.json()) as Hit[]
  return hits.map((h) => {
    const a = h.address ?? {}
    return {
      name: h.name ?? '',
      address: h.display_name,
      lat: Number(h.lat),
      lng: Number(h.lon),
      placeId: '',
      area: a.suburb ?? a.neighbourhood ?? a.quarter ?? '',
      city: a.city ?? a.town ?? a.village ?? a.county ?? '',
      exact: ['amenity', 'shop', 'tourism', 'leisure'].includes(h.category ?? h.class ?? ''),
    }
  })
}
