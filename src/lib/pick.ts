import type { Place } from './places'

/** Shuffles so that what is close and well liked tends to come first, and no two rounds are the same. */
export function shuffled<T>(items: T[], weight: (item: T) => number, random = Math.random): T[] {
  return items
    .map((item) => ({ item, at: Math.pow(random(), 1 / Math.max(0.01, weight(item))) }))
    .sort((a, b) => b.at - a.at)
    .map((x) => x.item)
}

/** What people look for at this hour, by the clock of the phone. Everything else keeps its ordinary chance. */
export function hourly(category: string, hour: number): number {
  if (category === 'food') return (hour >= 11 && hour < 14) || (hour >= 18 && hour < 22) ? 2.5 : 1
  if (category === 'cafe') return (hour >= 8 && hour < 11) || (hour >= 14 && hour < 18) ? 2 : 1
  return 1
}

/** Close beats far, and a good rating with many reviews behind it beats an unknown one. */
export function appeal(minutes: number, rating: number | null, reviews: number | null): number {
  const near = 1 / (1 + minutes / 15)
  const liked = rating === null ? 0.5 : Math.max(0.1, (rating - 3) / 2) * Math.min(1, Math.log10((reviews ?? 1) + 10) / 3)
  return near * (0.4 + liked)
}

/** Words that say nothing about what a place serves or does, so sharing one means nothing. */
const PLAIN = /^(|restaurant|cafe|café|coffee|food|services?|activity|date idea|travel idea|point of interest|establishment|store|shop)$/

/** "Pizza Restaurant" and "pizza" are the same thing to somebody who is hungry. */
export function sortOfPlace(p: Pick<Place, 'cuisine' | 'type'>): string {
  const what = (p.cuisine && p.cuisine !== 'Coffee' ? p.cuisine : p.type).toLowerCase().replace(/\s+(restaurant|shop|store)$/, '').trim()
  return PLAIN.test(what) ? '' : what
}

/** Their own stars for the same kind of place move it up or down the pile, but never out of it. */
export function liking(p: Place, rated: Place[]): number {
  const sort = sortOfPlace(p)
  const same = sort ? rated.filter((r) => r.stars > 0 && sortOfPlace(r) === sort) : []
  if (!same.length) return 1
  return [0.4, 0.65, 1, 1.5, 2][Math.round(same.reduce((t, r) => t + r.stars, 0) / same.length) - 1]
}

/** Why this one, in one line that is true, or nothing. */
export function because(o: { place: Place; minutes: number }, among: { place: Place; minutes: number }[], rated: Place[]): string {
  const sort = sortOfPlace(o.place)
  const like = sort ? rated.filter((r) => r.stars >= 4 && sortOfPlace(r) === sort).sort((a, b) => b.stars - a.stars || b.visitedAt.localeCompare(a.visitedAt))[0] : undefined
  if (like) return `Same kind as ${like.name}, which you gave ${like.stars} stars`
  if (among.length < 4) return ''
  const others = among.filter((x) => x.place.ids[0] !== o.place.ids[0])
  // Five out of a handful is no distinction, so a short pile only names its first.
  const top = among.length >= 15 ? 5 : 1
  const place = (ahead: number, first: string, five: string) => (ahead === 0 ? first : ahead < top ? five : '')
  const known = (p: Place) => ((p.googleReviews ?? 0) >= 100 ? (p.googleRating ?? 0) : 0)
  const loved = known(o.place) >= 4.3 ? place(others.filter((x) => known(x.place) >= known(o.place)).length, 'The best rated of these on Google', 'One of the 5 best rated on Google') : ''
  return loved || place(others.filter((x) => x.minutes <= o.minutes).length, 'The closest of these', 'One of the 5 closest')
}
