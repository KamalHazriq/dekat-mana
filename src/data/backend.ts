import type { Point } from '../lib/geo'
import type { Category, Cell } from '../lib/places'
import type { Reply, Topic } from './finds'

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
  google_rating?: number | ''
  google_reviews?: number | ''
  source_link?: string
  notes?: string
  visited?: boolean
  visited_at?: string
  cuisine?: string
  price_raw?: string
  primary_type?: string
  rating?: number | ''
  review?: string
  plan_at?: string
  earlier_visits?: string
  hours?: string
}

export type Patch = Partial<{
  name: string
  category: Category
  cuisine: string
  price_raw: string
  rating: number | ''
  source_link: string
  /** Taken off the list by hand. The row stays in the sheet. */
  hidden: boolean
  visited: boolean
  visited_at: string
  review: string
  plan_at: string
  /** The days of visits before the latest one, 2026-11-03, 2026-08-09. */
  earlier_visits: string
  lat: number | ''
  lng: number | ''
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
  /** Opening hours, written the way OpenStreetMap does. */
  hours: string
}>

/** A name typed into one of the person's own tabs that the app's table does not have. */
export interface FreshRow {
  tab: string
  key: string
  name: string
  area: string
  what: string
  price: string
  link: string
  done: boolean
  category: Category
}

/** For each row, by its id, what the sheet says about visits to it, in a few letters. */
export type Stamps = Record<string, string>

/** A link sent from a phone's share menu. It waits with the sheet's script until the app has read it. */
export interface Drop {
  id: string
  link: string
  /** The day it was sent, 2026-12-29. */
  at: string
}

export interface Reading {
  rows: Cell[][]
  /** Links waiting to be read. Only for the owner. Missing from a script that has not been updated. */
  drops?: Drop[]
  fresh: FreshRow[]
  /** For each tab, the places its rows stand for. */
  tabs: Record<string, string[]>
  /** The person this phone belongs to, when it is not the sheet's owner. */
  who?: string
  owner?: string
  /** Missing from a script that has not been updated. */
  stamps?: Stamps
}

export interface People {
  /** What the owner is called. */
  me: string
  people: string[]
}

/** What a change was made from, as this device knew it: the person's own days, words and stars, and all that anybody wrote about the place. It is not sent. */
export interface Seen {
  days: string[]
  review: string
  rating: string
  all: string[]
}

export type Op =
  /** `drop` is the link it was read from. The sheet leaves the place out when another phone has already dealt with that link. */
  | { type: 'add'; row: NewRow; from?: { tab: string; key: string }; drop?: string }
  /** These links are dealt with. It goes after the places that were read from them. */
  | { type: 'dropped'; ids: string[] }
  /** Says which place these names in a tab are. No id leaves them out for good. */
  | { type: 'link'; tab: string; keys: string[]; id: string }
  | { type: 'update'; ids: string[]; patch: Patch; seen?: Seen; /** As it was written, before anything of another device was put beside it. */ made?: Patch; stamps?: Stamps; /** The link that Dekat itself wrote here and that is taken back. It goes from the person's own tab as well. */ took?: string }
  /** `stamps` is what its rows said when the change was last compared with the sheet. The sheet refuses it when that is not so any more. */
  | { type: 'remove'; id: string; seen?: Seen; stamps?: Stamps }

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
  // The rest is missing from a sheet script that has not been updated.
  id?: string
  author?: string
  /** The place the person who posted it tagged. */
  place?: { name: string; address: string; type: string } | null
  /** Words written on the picture. */
  onScreen?: string[]
  /** What is said, from TikTok's own subtitles. */
  spoken?: string
  handles?: string[]
  /** Its cover picture. The address stops working after a day or two. */
  cover?: string
}

/** What a web search says about when a place is open. */
export type HoursReply = { state: 'off' } | { state: 'none' } | { state: 'done'; hours: string; source: string }

export interface Backend {
  /** Whether a place added by mistake can be taken out again. */
  canRemove: boolean
  list(): Promise<Cell[][]>
  /** The list together with what is new in the person's own tabs. */
  sync?(): Promise<Reading>
  /** Several changes in one trip. One word for each it got to: empty, or why the sheet refused it. */
  sendMany?(ops: Op[]): Promise<string[]>
  send(op: Op): Promise<void>
  /** Missing where the page cannot reach a map search. */
  lookup?(query: string, near: Point | null): Promise<Candidate[]>
  tiktok?(url: string): Promise<TikTokInfo>
  /** The title, the words below it and the picture of a YouTube video, in the same form. */
  youtube?(url: string): Promise<TikTokInfo>
  /** The address a phone's share menu sends links to. It can only add a link. `fresh` makes a new one, and the old one stops working. */
  dropAddress?(fresh?: boolean): Promise<string>
  expandMapsLink?(url: string): Promise<string>
  /** What people are talking about near an area. `peek` only asks whether an answer is ready. */
  trending?(topic: Topic, area: string, how: { again?: boolean; peek?: boolean }): Promise<Reply>
  /** Looks up opening hours on the web. */
  hours?(place: { name: string; area: string }): Promise<HoursReply>
  /** Who the list is shared with. Only for the owner of the sheet. */
  people?(): Promise<People>
  /** Gives somebody a key of their own. */
  invite?(name: string, me: string): Promise<{ name: string; me: string; key: string }>
  uninvite?(name: string): Promise<void>
}

/** `retry` means the change was not refused, only undelivered, so it is kept and sent again. */
export class BackendError extends Error {
  code: string
  retry: boolean
  /** No answer came, but the change may have reached the sheet all the same. */
  unsure: boolean
  constructor(code: string, message: string, retry: boolean, unsure = false) {
    super(message)
    this.code = code
    this.retry = retry
    this.unsure = unsure
  }
}
