import { load, save } from './device'

/** Directions were opened to this place. Later the app asks whether the trip happened. Kept on this phone only. */
export interface Trip {
  id: string
  at: number
}

/** Long enough to have got there and sat down. */
const WAIT = 60 * 60_000
/** After this nobody remembers whether they went. */
const FORGET = 5 * 86_400_000

/** Newest first, one for each place. */
export const withTrip = (trips: Trip[], id: string, now: number): Trip[] => [{ id, at: now }, ...trips.filter((t) => t.id !== id)].slice(0, 8)
/** The ones worth asking about now. */
export const ripe = (trips: Trip[], now: number): Trip[] => trips.filter((t) => now - t.at >= WAIT && now - t.at < FORGET)

const kept = () => load<Trip[]>('trips', [])
export const startTrip = (id: string) => save('trips', withTrip(kept(), id, Date.now()))
export const endTrip = (ids: string[]) => save('trips', kept().filter((t) => !ids.includes(t.id)))
export const tripsToAsk = () => ripe(kept(), Date.now())
