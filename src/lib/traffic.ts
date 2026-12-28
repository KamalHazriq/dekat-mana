import { there } from './visits'

/**
 * What ordinary traffic adds to a drive. The road service only knows the clear road, and in the Klang Valley the road is seldom clear.
 *
 * A rough curve for each sort of day: at that hour, a drive takes so many percent longer than on an empty road. It is a plain
 * estimate, drawn to agree with the averages that are published for Kuala Lumpur. It knows nothing of today's jams or holidays.
 */
type Curve = [hour: number, percent: number][]
const WEEKDAY: Curve = [[0, 5], [2, 0], [6, 10], [7.5, 50], [8.5, 75], [10.5, 35], [15.5, 45], [16.5, 50], [17.5, 80], [18.5, 100], [19.5, 75], [20.5, 40], [24, 10]]
const FRIDAY: Curve = [[0, 5], [2, 0], [6, 10], [7.5, 45], [8.5, 50], [10.5, 35], [12.5, 50], [16.5, 60], [17.5, 90], [18.5, 105], [19.5, 75], [20.5, 45], [22.5, 45], [24, 15]]
const SATURDAY: Curve = [[0, 15], [3, 0], [7, 0], [9.5, 20], [12.5, 50], [15.5, 60], [18.5, 55], [20.5, 45], [22.5, 55], [24, 25]]
const SUNDAY: Curve = [[0, 25], [4, 0], [7, 0], [12.5, 35], [18.5, 35], [22.5, 30], [24, 5]]
const WEEK = [SUNDAY, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, FRIDAY, SATURDAY]

/** Lights and junctions at each end, which the road service hardly counts. */
const JUNCTIONS = 0.15
const NEAR_HOME = 10 * 60
/** Jams are in town. Past this much driving the rest is open highway. */
const IN_TOWN = 40 * 60

/** How much longer than on a clear road, from 0 to about 1. It moves in steps of ten minutes, so a list does not flicker. */
export function busyAt(when: Date): number {
  const curve = WEEK[when.getDay()]
  const hour = when.getHours() + Math.floor(when.getMinutes() / 10) / 6
  const n = curve.findIndex(([h]) => h > hour)
  const [[h1, a], [h2, b]] = [curve[n - 1], curve[n]]
  return (a + ((b - a) * (hour - h1)) / (h2 - h1)) / 100
}

/** Seconds a drive usually takes at that time, from what it takes on a clear road. */
export const inTraffic = (clear: number, when = there()): number => trafficAt(when)(clear)

/** The same for many drives at one time. */
export function trafficAt(when: Date): (clear: number) => number {
  const busy = busyAt(when)
  return (clear) => {
    const door = clear + JUNCTIONS * Math.min(clear, NEAR_HOME)
    return door + busy * Math.min(door, IN_TOWN)
  }
}
