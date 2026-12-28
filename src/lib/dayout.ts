import type { Category } from './places'
import { there } from './visits'

/** How long people stay, in minutes. It can be changed for each stop. */
export const STAY: Record<Category, number> = { food: 60, cafe: 60, activity: 120, date: 120, travel: 180 }
export const STAYS = [30, 45, 60, 90, 120, 180, 240]
export const sayStay = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m === 60 ? '1 hour' : `${m / 60} hours`)

export interface Stop {
  /** Which place, by its number in the list that was given. */
  i: number
  /** Minutes on the way there. */
  ride: number
  arrive: Date
  leave: Date
  /** Whether it is open on arrival. Null when its hours are not known. */
  open: boolean | null
}

const later = (d: Date, minutes: number) => new Date(d.getTime() + minutes * 60_000)

/** How many minutes from row `from` to column `to` when leaving at that time. */
export type Ride = (from: number, to: number, at: Date) => number

/** Walks through the day in the order given. Row 0 is where the day starts, and place i is row and column i + 1. */
export function walkThrough(order: number[], minutes: Ride, stays: number[], start: Date, isOpen: (i: number, at: Date) => boolean | null): Stop[] {
  let now = start
  let from = 0
  return order.map((i) => {
    const ride = Math.max(1, Math.round(minutes(from, i + 1, now)))
    const arrive = later(now, ride)
    now = later(arrive, stays[i])
    from = i + 1
    return { i, ride, arrive, leave: now, open: isOpen(i, arrive) }
  })
}

function* orders(rest: number[], done: number[] = []): Generator<number[]> {
  if (!rest.length) yield done
  for (const x of rest) yield* orders(rest.filter((y) => y !== x), [...done, x])
}

/** Every order is tried, which is quick for a handful of places. The least driving wins, but arriving at a closed door counts as an hour and a half. */
export function bestOrder(minutes: Ride, stays: number[], start: Date, isOpen: (i: number, at: Date) => boolean | null): number[] {
  let best: { order: number[]; cost: number } | null = null
  for (const order of orders(stays.map((_, i) => i))) {
    const cost = walkThrough(order, minutes, stays, start, isOpen).reduce((n, s) => n + s.ride + (s.open === false ? 90 : 0), 0)
    if (!best || cost < best.cost - 0.5) best = { order, cost }
  }
  return best?.order ?? []
}

/** The next quarter of an hour, so a plan does not start in the past. */
export function nextQuarter(now = there()): Date {
  const d = new Date(now)
  d.setMinutes(Math.ceil((d.getMinutes() + 1) / 15) * 15, 0, 0)
  return d
}
