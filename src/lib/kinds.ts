import type { Category, Place } from './places'

/** The four colours on the map and in the list. Trips share the colour of dates. */
export type Sort = 'food' | 'cafe' | 'activity' | 'date'
export const sortOf = (p: Pick<Place, 'category'>): Sort => (p.category === 'travel' ? 'date' : p.category)

export const DOT: Record<Sort, string> = { food: 'bg-food', cafe: 'bg-cafe', activity: 'bg-activity', date: 'bg-date' }
export const INK: Record<Sort, string> = { food: 'text-food', cafe: 'text-cafe', activity: 'text-activity', date: 'text-date' }

export const TYPES: { value: Category; label: string }[] = [
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'Cafe' },
  { value: 'activity', label: 'Activity' },
  { value: 'date', label: 'Date' },
  { value: 'travel', label: 'Trip' },
]
