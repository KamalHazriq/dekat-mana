import type { Place } from './places'

/**
 * Kopitiam floor tiles. A place without a photo gets its own: the colours say
 * what sort of place it is, and the pattern is picked from its id, so the same
 * place always has the same tile.
 */
export type Group = 'cafe' | 'meal' | 'sweet' | 'activity' | 'outdoors' | 'culture'

const COLOURS: Record<Group, [ground: string, main: string, spark: string]> = {
  cafe: ['#EFE3D0', '#7B4A2D', '#1E6E60'],
  meal: ['#FBE7C6', '#D4452B', '#E9A21B'],
  sweet: ['#FBE3E8', '#D9688A', '#8E2F55'],
  activity: ['#E6E2FB', '#5B4BC4', '#F2B33D'],
  outdoors: ['#E2F0D6', '#1B7A4F', '#F0B92F'],
  culture: ['#DFEAF2', '#1D5C8C', '#E2A32B'],
}

/** Each motif fills a 40 by 40 square that repeats without a seam. */
const MOTIFS: ((main: string, spark: string) => string)[] = [
  (a, b) => `<path d="M0 0Q20 0 20 20Q0 20 0 0ZM40 0Q40 20 20 20Q20 0 40 0ZM0 40Q0 20 20 20Q20 40 0 40ZM40 40Q20 40 20 20Q40 20 40 40Z" fill="${a}"/><circle cx="20" cy="20" r="4" fill="${b}"/>`,
  (a, b) => `<path d="M0 0H20A20 20 0 0 1 0 20ZM40 40H20A20 20 0 0 1 40 20Z" fill="${a}"/><path d="M0 0H9A9 9 0 0 1 0 9ZM40 40H31A9 9 0 0 1 40 31Z" fill="${b}"/>`,
  (a, b) => `<path d="M20 2 25 15 38 20 25 25 20 38 15 25 2 20 15 15Z" fill="${a}"/><path d="M0 0H8L0 8ZM40 0V8L32 0ZM0 40V32L8 40ZM40 40H32L40 32Z" fill="${b}"/>`,
  (a, b) => `<g fill="none" stroke="${a}" stroke-width="7"><circle cx="0" cy="0" r="14"/><circle cx="40" cy="0" r="14"/><circle cx="0" cy="40" r="14"/><circle cx="40" cy="40" r="14"/></g><path d="M20 13 27 20 20 27 13 20Z" fill="${b}"/>`,
  (a, b) => `<path d="M0 10H10V0H0ZM20 0H30V10H20ZM10 10H20V20H10ZM30 10H40V20H30ZM0 20H10V30H0ZM20 20H30V30H20ZM10 30H20V40H10ZM30 30H40V40H30Z" fill="${a}"/><circle cx="15" cy="5" r="2.4" fill="${b}"/><circle cx="35" cy="25" r="2.4" fill="${b}"/>`,
  (a, b) => `<path d="M20 0A20 20 0 0 1 0 20A20 20 0 0 1 20 40A20 20 0 0 1 40 20A20 20 0 0 1 20 0Z" fill="${a}"/><circle cx="20" cy="20" r="4.5" fill="${b}"/>`,
]

export function groupOf(p: Pick<Place, 'category' | 'type' | 'cuisine' | 'name'>): Group {
  const what = `${p.type} ${p.cuisine}`.toLowerCase()
  const all = `${what} ${p.name}`.toLowerCase()
  if (p.category === 'food' || p.category === 'cafe') {
    if (/dessert|ice cream|donut|cake|bakery|cookie|gelato|patisserie/.test(what)) return 'sweet'
    return p.category === 'cafe' || /coffee|cafe|tea/.test(what) ? 'cafe' : 'meal'
  }
  if (/museum|muzium|gallery|temple|mosque|masjid|\bart\b|planetarium|library|batik|pottery|studio|workshop|heritage/.test(all)) return 'culture'
  if (/\bpark\b|taman|garden|lake|tasik|zoo|wildlife|farm|hik|waterfall|beach|aquari|bird|animal|horse|racecourse|marina|kayak|\batv\b|camp|picnic/.test(all) && !/theme|amusement|trampoline|indoor/.test(all)) return 'outdoors'
  return 'activity'
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** A CSS background. `size` is how wide one square is drawn, in px. */
export function tile(id: string, group: Group, size: number): string {
  const [ground, main, spark] = COLOURS[group]
  const h = hash(id)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40"><rect width="40" height="40" fill="${ground}"/>${MOTIFS[h % MOTIFS.length](main, spark)}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0 / ${size}px ${size}px`
}
