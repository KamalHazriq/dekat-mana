import { distance, type Point } from '../lib/geo'
import { fold } from '../lib/places'
import { loadDirectory, placesAround } from './directory'
import { fromCandidate, type Find, type Look, type Topic } from './finds'
import { NOT_IT } from './ideas'

/** A hand-picked list is for the people around it. Further than this from its middle it is another trip. */
export const ROUND = 70_000

/** The hand-picked list of a topic that is for where somebody is, or undefined. With no position the first one is taken. */
export function starterFor(looks: Look[], topic: Topic, here: Point | null): Look | undefined {
  const all = looks.filter((l) => l.topic === topic)
  if (!here) return all[0]
  const by = all.flatMap((l) => (l.middle ? [{ l, m: distance(here, l.middle) }] : [])).sort((a, b) => a.m - b.m)[0]
  return by && by.m <= ROUND ? by.l : undefined
}

/** A name without its branch, to tell a chain by. */
const chainOf = (name: string) => fold(name).split(/\s+[-–|]\s+|\s*[,(@|]/)[0].replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Real places around a point, the nearest first, from the directory on the phone. Nobody says they are good, and the page must not either. */
export async function placesNearby(topic: Topic, here: Point, limit = 20): Promise<Find[]> {
  const d = await loadDirectory(here)
  const kind = topic === 'food' ? 'food' : topic === 'cafe' ? 'cafe' : 'activity'
  const around = placesAround(d, here, 25_000).filter((c) => c.category === kind && !NOT_IT.test(fold(c.name)))
  const many = new Map<string, number>()
  for (const c of around) many.set(chainOf(c.name), (many.get(chainOf(c.name)) ?? 0) + 1)
  const out: Find[] = []
  for (const c of around.sort((a, b) => distance(here, a) - distance(here, b))) {
    // With three or more around it is a chain, which nobody needs telling about.
    if ((many.get(chainOf(c.name)) ?? 0) > 2) continue
    out.push({ ...fromCandidate(c, ''), category: topic })
    if (out.length === limit) break
  }
  return out
}
