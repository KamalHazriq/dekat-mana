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
