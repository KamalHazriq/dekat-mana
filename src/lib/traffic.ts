import { distance, type Point } from './geo'
import { there } from './visits'

/**
 * What ordinary traffic adds to a drive. The road service only knows the clear road, and in a large town the road is seldom clear.
 *
 * A rough curve for each sort of day: at that hour, a drive takes so many percent longer than on an empty road. It is a plain
 * estimate, drawn to agree with the averages that are published for Kuala Lumpur. It knows nothing of today's jams or holidays.
 * Elsewhere a share of it counts: see TOWNS.
 */
type Curve = [hour: number, percent: number][]
const WEEKDAY: Curve = [[0, 5], [2, 0], [6, 10], [7.5, 50], [8.5, 75], [10.5, 35], [15.5, 45], [16.5, 50], [17.5, 80], [18.5, 100], [19.5, 75], [20.5, 40], [24, 10]]
const FRIDAY: Curve = [[0, 5], [2, 0], [6, 10], [7.5, 45], [8.5, 50], [10.5, 35], [12.5, 50], [16.5, 60], [17.5, 90], [18.5, 105], [19.5, 75], [20.5, 45], [22.5, 45], [24, 15]]
const SATURDAY: Curve = [[0, 15], [3, 0], [7, 0], [9.5, 20], [12.5, 50], [15.5, 60], [18.5, 55], [20.5, 45], [22.5, 55], [24, 25]]
const SUNDAY: Curve = [[0, 25], [4, 0], [7, 0], [12.5, 35], [18.5, 35], [22.5, 30], [24, 5]]
const WEEK = [SUNDAY, WEEKDAY, WEEKDAY, WEEKDAY, WEEKDAY, FRIDAY, SATURDAY]

/** How busy the roads are around a place. */
export interface Pace {
  /** What share of Kuala Lumpur's jams there is, from 0 to 1. */
  share: number
  /** The weekend is Friday and Saturday, so that the whole week is a day ahead. */
  early?: boolean
}
const KLANG_VALLEY: Pace = { share: 1 }
/** The box the curves were drawn for. */
const VALLEY = { south: 2.6, north: 3.75, west: 101.2, east: 102.05 }

/**
 * Other towns, by their middle and how far they reach. The shares are judged by hand from how large a town is and how its roads
 * lie, and no measured figure is behind them. An island with few roads jams like
 * Kuala Lumpur, most state capitals do about half as much, and outside any town only a little is added.
 * In Kedah, Kelantan and Terengganu offices and schools close on Friday and Saturday.
 */
const TOWNS: [lat: number, lng: number, km: number, share: number, early?: true][] = [
  [5.4, 100.31, 14, 0.9], // George Town
  [5.38, 100.44, 12, 0.6], // Butterworth, Bukit Mertajam
  [1.5, 103.72, 22, 0.8], // Johor Bahru
  [4.6, 101.09, 13, 0.55], // Ipoh
  [6.12, 102.24, 10, 0.65, true], // Kota Bharu
  [5.98, 116.09, 15, 0.65], // Kota Kinabalu
  [1.53, 110.35, 14, 0.6], // Kuching
  [2.21, 102.25, 13, 0.55], // Melaka
  [3.81, 103.32, 11, 0.45], // Kuantan
  [6.12, 100.37, 9, 0.45, true], // Alor Setar
  [5.64, 100.49, 8, 0.45, true], // Sungai Petani
  [5.32, 103.14, 9, 0.45, true], // Kuala Terengganu
  [4.4, 114.0, 9, 0.45], // Miri
  [2.29, 111.83, 7, 0.4], // Sibu
  [3.18, 113.04, 7, 0.35], // Bintulu
  [5.84, 118.1, 9, 0.4], // Sandakan
  [4.25, 117.89, 8, 0.4], // Tawau
  [2.03, 102.57, 7, 0.4], // Muar
  [1.86, 102.94, 7, 0.4], // Batu Pahat
  [2.03, 103.32, 6, 0.35], // Kluang
  [4.85, 100.74, 7, 0.35], // Taiping
  [4.47, 101.38, 6, 0.5], // Cameron Highlands, one road for everybody
]
const OPEN_COUNTRY = 0.2
/** Over this many metres the town lets go. */
const FADES = 12_000

function paceAt(p: Point): Pace {
  const out = Math.max(VALLEY.south - p.lat, p.lat - VALLEY.north, VALLEY.west - p.lng, p.lng - VALLEY.east, 0) * 111_000
  const fade = (past: number, share: number) => OPEN_COUNTRY + (share - OPEN_COUNTRY) * Math.max(0, 1 - Math.max(0, past) / FADES)
  let most: Pace = { share: fade(out, 1) }
  if (!out) return KLANG_VALLEY
  for (const [lat, lng, km, share, early] of TOWNS) {
    // Most of them are far off, and a thousand places are asked about at once.
    if (Math.abs(lat - p.lat) > 0.4 || Math.abs(lng - p.lng) > 0.4) continue
    const here = fade(distance({ lat, lng }, p) - km * 1000, share)
    if (here > most.share) most = { share: here, early }
  }
  return most
}

/** For a drive between these points. The busier end counts, because that is where the jam is. */
export function paceOf(...ends: Point[]): Pace {
  return ends.map(paceAt).reduce((a, b) => (b.share > a.share ? b : a))
}

/** Lights and junctions at each end, which the road service hardly counts. */
const JUNCTIONS = 0.15
const NEAR_HOME = 10 * 60
/** Jams are in town. Past this much driving the rest is open highway. */
const IN_TOWN = 40 * 60

/** How much longer than on a clear road, from 0 to about 1. It moves in steps of ten minutes, so a list does not flicker. */
export function busyAt(when: Date, { share, early }: Pace = KLANG_VALLEY): number {
  const curve = WEEK[(when.getDay() + (early ? 1 : 0)) % 7]
  const hour = when.getHours() + Math.floor(when.getMinutes() / 10) / 6
  const n = curve.findIndex(([h]) => h > hour)
  const [[h1, a], [h2, b]] = [curve[n - 1], curve[n]]
  return (share * (a + ((b - a) * (hour - h1)) / (h2 - h1))) / 100
}

/** Seconds a drive usually takes at that time, from what it takes on a clear road. */
export const inTraffic = (clear: number, when = there(), pace?: Pace): number => trafficAt(when)(clear, pace)

/** The same for many drives at one time. */
export function trafficAt(when: Date): (clear: number, pace?: Pace) => number {
  const full = busyAt(when)
  const ahead = busyAt(when, { share: 1, early: true })
  return (clear, { share, early } = KLANG_VALLEY) => {
    const busy = share * (early ? ahead : full)
    const door = clear + JUNCTIONS * Math.min(clear, NEAR_HOME)
    return door + busy * Math.min(door, IN_TOWN)
  }
}
