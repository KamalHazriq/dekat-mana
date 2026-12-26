import type { Point } from '../lib/geo'
import type { Category, Cell } from '../lib/places'

/** Sheet columns, by heading, for a new place. */
export interface NewRow {
  id: string
  name: string
  category: Category
  area?: string
  city?: string
  lat?: number | ''
  lng?: number | ''
  address?: string
  geo_confidence?: string
  google_name?: string
  place_id?: string
  source_link?: string
  notes?: string
  visited?: boolean
}

export type Patch = Partial<{
  visited: boolean
  visited_at: string
  lat: number
  lng: number
  address: string
  geo_confidence: string
  google_name: string
  place_id: string
  google_rating: number | ''
  google_reviews: number | ''
  primary_type: string
  area: string
  city: string
  notes: string
}>

export type Op =
  | { type: 'add'; row: NewRow }
  | { type: 'update'; ids: string[]; patch: Patch }
  | { type: 'remove'; id: string }

export interface Candidate extends Point {
  name: string
  address: string
  placeId: string
  area: string
  city: string
  exact: boolean
  category?: Category
}

export interface TikTokInfo {
  kind: 'video' | 'photo' | 'other'
  caption: string
}

export interface Backend {
  /** Whether a place added by mistake can be taken out again. */
  canRemove: boolean
  list(): Promise<Cell[][]>
  send(op: Op): Promise<void>
  /** Missing where the page cannot reach a map search. */
  lookup?(query: string, near: Point | null): Promise<Candidate[]>
  tiktok?(url: string): Promise<TikTokInfo>
  expandMapsLink?(url: string): Promise<string>
}

/** `retry` means the change was not refused, only undelivered, so it is kept and sent again. */
export class BackendError extends Error {
  code: string
  retry: boolean
  constructor(code: string, message: string, retry: boolean) {
    super(message)
    this.code = code
    this.retry = retry
  }
}
