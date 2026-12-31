import type { Category, Place } from './places'

/** The four colours on the map and in the list. Trips share the colour of dates. */
export type Sort = 'food' | 'cafe' | 'activity' | 'date'
export const sortOf = (p: Pick<Place, 'category'>): Sort => (p.category === 'travel' ? 'date' : p.category)

export const DOT: Record<Sort, string> = { food: 'bg-food', cafe: 'bg-cafe', activity: 'bg-activity', date: 'bg-date' }
export const INK: Record<Sort, string> = { food: 'text-food', cafe: 'text-cafe', activity: 'text-activity', date: 'text-date' }

/** One drawing for each colour, the same on the map, on the buttons and in the guide. Lines of 24 by 24, from Lucide. */
export const GLYPH: Record<Sort, { d: string; full?: boolean }> = {
  food: { d: 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7' },
  cafe: { d: 'M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2' },
  activity: { d: 'M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2ZM13 5v2M13 17v2M13 11v2' },
  date: { d: 'M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z', full: true },
}

export const TYPES: { value: Category; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'activity', label: 'Activity' },
  { value: 'date', label: 'Date' },
  { value: 'travel', label: 'Trip' },
]
