import { newId, type Category, type Place } from './places'
import type { NewRow } from '../data/backend'
import { blank } from '../data/finds'

/**
 * Places carried inside a link. What follows # in an address never leaves the
 * browser, so nobody's server sees them. Only what helps somebody else find a place
 * is put in: never notes, ratings, visits or plans.
 */
export interface Sent {
  name: string
  category: Category
  lat: number | null
  lng: number | null
  area: string
  cuisine: string
  type: string
  price: string
  hours: string
  link: string
}

export interface Parcel {
  /** Who sent it, if they said. */
  from: string
  places: Sent[]
}

/** More than this makes a link that some chat apps cut in half. */
export const MOST = 40

const KINDS: Category[] = ['food', 'cafe', 'activity', 'date', 'travel']
const FIELDS = ['area', 'cuisine', 'type', 'price', 'hours', 'link'] as const
/** The only links that travel. A list from somebody else must not be able to point anywhere. */
const TIKTOK = /^https:\/\/([a-z0-9-]+\.)?tiktok\.com\//i
const cut = (s: unknown, n: number) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, n) : '')

export function sentFrom(p: Place): Sent {
  return {
    name: p.name, category: p.category, lat: p.lat, lng: p.lng, area: p.area || p.city, cuisine: p.cuisine === 'Coffee' ? '' : p.cuisine, type: p.type, price: p.price, hours: p.hours,
    link: TIKTOK.test(p.link) ? p.link.replace(/[?#].*$/, '') : '',
  }
}

const lines = ({ from, places }: Parcel): string => JSON.stringify([
  1, from.slice(0, 30),
  ...places.map((p) => {
    const row: unknown[] = [p.name, KINDS.indexOf(p.category), p.lat === null ? 0 : Math.round(p.lat * 1e5), p.lng === null ? 0 : Math.round(p.lng * 1e5), ...FIELDS.map((f) => p[f])]
    // Empty ones at the end are left off.
    while (row.at(-1) === '') row.pop()
    return row
  }),
])

/** Everything in a link was written by somebody else, so each piece is checked before it is shown. */
export function readLines(text: string): Parcel | null {
  try {
    const [v, from, ...rows] = JSON.parse(text) as [number, unknown, ...unknown[][]]
    if (v !== 1) return null
    const places = rows.slice(0, 400).flatMap((r): Sent[] => {
      if (!Array.isArray(r) || !cut(r[0], 200)) return []
      const [lat, lng] = [Number(r[2]) / 1e5, Number(r[3]) / 1e5]
      const real = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
      const link = cut(r[9], 300)
      return [{
        name: cut(r[0], 200), category: KINDS[Number(r[1])] ?? 'food', lat: real ? lat : null, lng: real ? lng : null, area: cut(r[4], 120), cuisine: cut(r[5], 60), type: cut(r[6], 60), price: cut(r[7], 60),
        hours: cut(r[8], 200), link: TIKTOK.test(link) ? link : '',
      }]
    })
    return places.length ? { from: cut(from, 30), places } : null
  } catch {
    return null
  }
}

const toText = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const through = async (b: Uint8Array<ArrayBuffer>, by: GenericTransformStream, most = 400_000): Promise<Uint8Array<ArrayBuffer>> => {
  const parts: Uint8Array[] = []
  let size = 0
  for (const reader = new Blob([b]).stream().pipeThrough(by).getReader() as ReadableStreamDefaultReader<Uint8Array>; ; ) {
    const { done, value } = await reader.read()
    if (done) break
    // A small link can hold a very large text.
    if ((size += value.length) > most) throw new Error('too big')
    parts.push(value)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

/** Squeezed small where the browser can, and as it is where it cannot. The first letter says which. */
export async function squeeze(text: string): Promise<string> {
  const plain = new TextEncoder().encode(text)
  if (typeof CompressionStream === 'undefined') return `p${toText(plain)}`
  return `z${toText(await through(plain, new CompressionStream('deflate-raw')))}`
}
export async function unsqueeze(packed: string): Promise<string> {
  const bytes = toBytes(packed.slice(1).replace(/[^\w-]/g, ''))
  if (packed[0] === 'p') return new TextDecoder().decode(bytes)
  if (packed[0] !== 'z') throw new Error('not a parcel')
  return new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')))
}

export const pack = async (p: Parcel) => squeeze(lines(p))
export const unpack = async (s: string) => readLines(await unsqueeze(s).catch(() => ''))

/** The row a sent place becomes on somebody's own list. */
export function rowFrom(s: Sent, from: string): NewRow {
  const eat = s.category === 'food' || s.category === 'cafe'
  return {
    id: newId(s.category), name: s.name, category: s.category, area: s.area, notes: from ? `From ${from}` : '', source_link: s.link, visited: false, price_raw: s.price,
    ...(eat ? { cuisine: s.cuisine || s.type } : { primary_type: s.type || s.cuisine }), ...(s.hours ? { hours: s.hours } : {}),
    ...(s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng, google_name: s.name, geo_confidence: 'high' } : { lat: '' as const, lng: '' as const, geo_confidence: 'skipped' }),
  }
}

/** A sent place, to be drawn like any other. Its id only counts for as long as it is on the screen. */
export const placeFrom = (s: Sent, i: number): Place => ({
  ...blank, ids: [`sent:${i}`], name: s.name, category: s.category, area: s.area, cuisine: s.cuisine, type: s.type, price: s.price, hours: s.hours, link: s.link, lat: s.lat, lng: s.lng,
  confidence: s.lat === null ? 'none' : 'high',
})

// ---------------------------------------------------------------- choosing together

/** Cards both people go through. `yes` holds the numbers of the cards the sender liked. */
export interface Round {
  kind: 'ask' | 'answer'
  parcel: Parcel
  /** For an answer: who is it from, and what both liked is what the parcel holds. */
  yes: number[]
}

export async function packRound(r: Round): Promise<string> {
  // One number holds the answers, so they do not stand in the link as names.
  const mask = r.yes.reduce((n, i) => n + 2 ** i, 0).toString(36)
  return `${r.kind === 'ask' ? 'a' : 'b'}${mask}.${await pack(r.parcel)}`
}
export async function unpackRound(text: string): Promise<Round | null> {
  const m = text.match(/^([ab])([0-9a-z]{1,8})\.([\w-]+)/)
  const parcel = m && (await unpack(m[3]))
  if (!m || !parcel) return null
  const mask = parseInt(m[2], 36)
  return { kind: m[1] === 'a' ? 'ask' : 'answer', parcel, yes: parcel.places.flatMap((_, i) => (Math.floor(mask / 2 ** i) % 2 ? [i] : [])) }
}

const here = () => `${location.origin}${location.pathname}`
export const listLink = async (p: Parcel) => `${here()}#list=${await pack(p)}`
export const roundLink = async (r: Round) => `${here()}#pick=${await packRound(r)}`

/** Takes places or a round out of the address, and out of the history with it. */
export async function takeArrival(): Promise<Arrival | 'broken' | null> {
  const { hash } = location
  if (!/^#(list|pick)=/.test(hash)) return null
  history.replaceState(null, '', location.pathname + location.search)
  return (await readArrival(hash)) ?? 'broken'
}

/** What a link brought: places to look through, or a round of cards. */
export type Arrival = { type: 'list'; parcel: Parcel } | { type: 'round'; round: Round }

export async function readArrival(hash: string): Promise<Arrival | null> {
  const m = hash.match(/^#(list|pick)=(.+)$/)
  if (!m) return null
  let text = m[2]
  try {
    text = decodeURIComponent(text)
  } catch {
    /* a stray % is fine */
  }
  if (m[1] === 'list') {
    const parcel = await unpack(text)
    return parcel && { type: 'list', parcel }
  }
  const round = await unpackRound(text)
  return round && { type: 'round', round }
}
