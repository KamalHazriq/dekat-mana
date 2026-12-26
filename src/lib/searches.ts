import { load, save } from './device'
import { fold } from './places'

const MEALS: [from: number, words: string[]][] = [
  [5, ['roti canai', 'nasi lemak', 'kopi', 'dim sum']],
  [11, ['nasi ayam', 'banana leaf', 'ramen', 'nasi campur']],
  [15, ['dessert', 'cendol', 'matcha', 'cake']],
  [18, ['satay', 'nasi kandar', 'steamboat', 'burger']],
]

/** Something to search for at this hour. The last two show that it is not only food, and that an area works too. */
export function ideasAt(hour: number): string[] {
  const now = MEALS.filter(([from]) => hour >= from).at(-1) ?? MEALS[MEALS.length - 1]
  return [...now[1], 'bowling', 'sushi sunway']
}

/** The last few searches that led somewhere, kept on this phone. */
export const pastSearches = () => load<string[]>('searches', [])
export const withSearch = (past: string[], words: string): string[] => [words, ...past.filter((p) => fold(p) !== fold(words))].slice(0, 3)
export function keepSearch(words: string) {
  const said = words.trim().slice(0, 40)
  if (said.length > 2) save('searches', withSearch(pastSearches(), said))
}
