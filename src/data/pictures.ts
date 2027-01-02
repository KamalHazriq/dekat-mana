import { useSyncExternalStore } from 'react'
import { distance, type Point } from '../lib/geo'
import { keepStorage, load, save } from '../lib/device'
import { hasLocation, kindOf, type Place } from '../lib/places'
import type { TikTokInfo } from './backend'
import { youtubeId } from '../lib/links'
import { loadDirectory, loadShops, pageOf, shopOf } from './directory'

export interface Picture {
  src: string
  /** A logo is shown whole; a photo fills its frame. */
  fit: 'photo' | 'logo'
  credit: string
  page: string
  own?: boolean
  /** What it shows, when it is only an example of this kind of place. */
  example?: string
}

/** Pictures live on the phone, in a small database of their own, so they show with no signal. */
interface Stored extends Omit<Picture, 'src'> {
  id: string
  blob: Blob
}

const DB = 'dekat'
/**
 * A private window may refuse to keep a picture as it is, and take its bare bytes. They have a database of their own, so
 * that every other version of the app still finds only what it knows in the first one.
 */
const BARE = 'dekat-bytes'
interface Bare extends Omit<Stored, 'blob'> {
  bytes: ArrayBuffer
  type: string
}
const whole = ({ bytes, type, ...rest }: Bare): Stored => ({ ...rest, blob: new Blob([bytes], { type }) })
const TABLE = 'pictures'
const book = new Map<string, Picture>()
const listeners = new Set<() => void>()

function changed() {
  for (const fn of listeners) fn()
}
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

function open(name: string): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(name, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(TABLE, { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

async function table<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void, name = DB): Promise<T | undefined> {
  const db = await open(name)
  try {
    return await new Promise<T | undefined>((ok, no) => {
      const tx = db.transaction(TABLE, mode)
      const req = run(tx.objectStore(TABLE))
      tx.oncomplete = () => ok(req ? req.result : undefined)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } finally {
    db.close()
  }
}

function show({ id, blob, ...rest }: Stored) {
  const old = book.get(id)
  if (old?.src.startsWith('blob:')) URL.revokeObjectURL(old.src)
  book.set(id, { ...rest, src: URL.createObjectURL(blob) })
}

export async function loadPictures() {
  const all = await table<Stored[]>('readonly', (s) => s.getAll()).catch(() => undefined)
  all?.forEach(show)
  const bare = load('bare', false) ? await table<Bare[]>('readonly', (s) => s.getAll(), BARE).catch(() => undefined) : undefined
  bare?.map(whole).forEach(show)
  if (all?.length || bare?.length) changed()
}

/** Photos the person took exist nowhere but on this phone. */
export const hasOwnPhotos = () => [...book.values()].some((p) => p.own)

export async function putPictures(items: Stored[]) {
  // The person's own photos are never replaced by ones from a file.
  const keep = items.filter((i) => i.own || !book.get(i.id)?.own)
  try {
    await table('readwrite', (s) => {
      for (const i of keep) s.put(i)
    })
    if (load('bare', false)) await dropBare(keep.map((i) => i.id))
  } catch {
    const bare = await Promise.all(keep.map(async ({ blob, ...rest }): Promise<Bare> => ({ ...rest, type: blob.type, bytes: await blob.arrayBuffer() })))
    await table('readwrite', (s) => {
      for (const i of bare) s.put(i)
    }, BARE)
    save('bare', true)
  }
  keep.forEach(show)
  changed()
}

const dropBare = (ids: string[]) => table('readwrite', (s) => {
  for (const id of ids) s.delete(id)
}, BARE)

export async function dropPicture(id: string) {
  await table('readwrite', (s) => s.delete(id))
  if (load('bare', false)) await dropBare([id])
  const old = book.get(id)
  if (old?.src.startsWith('blob:')) URL.revokeObjectURL(old.src)
  book.delete(id)
  tried.delete(id)
  save('tried', [...tried])
  changed()
}

/** A find that is saved keeps the picture it was found with. */
export async function copyPicture(from: string, to: string) {
  let got = await table<Stored>('readonly', (s) => s.get(from)).catch(() => undefined)
  if (!got && load('bare', false)) {
    const bare = await table<Bare>('readonly', (s) => s.get(from), BARE).catch(() => undefined)
    if (bare) got = whole(bare)
  }
  if (got) await putPictures([{ ...got, id: to }])
}

/** Older Safari does not know the option that turns a photo the right way up, but its own pictures do it by themselves. */
async function readPhoto(file: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    const img = new Image()
    img.src = URL.createObjectURL(file)
    try {
      await img.decode()
      return img
    } finally {
      URL.revokeObjectURL(img.src)
    }
  }
}

/** Photos from the camera are far larger than a phone screen, so a smaller copy is kept. */
export async function ownPhoto(id: string, file: File) {
  const img = await readPhoto(file)
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
  if (!blob) throw new Error('That photo could not be read.')
  await putPictures([{ id, blob, fit: 'photo', credit: 'Your photo', page: '', own: true }])
  keepStorage()
}

/**
 * Looks for a public picture of a place that has none, then keeps a copy on the
 * phone: the business's own Facebook page picture, or a Wikipedia photo for
 * sights. Each place is asked about once.
 */
const tried = new Set<string>(load<string[]>('tried', []))
/** Goes up when looking gets better, so places that came up empty are asked about once more. What TikTok said still stands. */
const LOOK: number = 2
if (load<number>('look', 1) !== LOOK) {
  for (const id of tried) if (!id.startsWith('tt:')) tried.delete(id)
  save('tried', [...tried])
  save('look', LOOK)
}
let line: Promise<void> = Promise.resolve()

export function markTried(ids: string[]) {
  ids.forEach((id) => tried.add(id))
  save('tried', [...tried])
}

const get = async (url: string) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(12_000), referrerPolicy: 'no-referrer' })
  if (!res.ok) throw new Error(`picture ${res.status}`)
  return res
}

async function fromFacebook(p: Place): Promise<Stored | null> {
  const page = pageOf(await loadDirectory(hasLocation(p) ? p : null), p)
  if (!page) return null
  const { data } = (await (await get(`https://graph.facebook.com/${page}/picture?width=480&height=480&redirect=false`)).json()) as { data?: { url?: string; is_silhouette?: boolean } }
  if (!data?.url || data.is_silhouette) return null
  return { id: p.ids[0], blob: await (await get(data.url)).blob(), fit: 'logo', credit: 'Facebook', page: `https://www.facebook.com/${page}` }
}

async function fromWikipedia(p: Place): Promise<Stored | null> {
  const q = new URLSearchParams({
    action: 'query', generator: 'search', gsrsearch: `${p.name} Malaysia`, gsrlimit: '4', prop: 'pageimages|coordinates|info', inprop: 'url',
    piprop: 'thumbnail', pithumbsize: '960', format: 'json', formatversion: '2', origin: '*',
  })
  const pages = ((await (await get(`https://en.wikipedia.org/w/api.php?${q}`)).json()) as {
    query?: { pages?: { index: number; fullurl: string; thumbnail?: { source: string }; coordinates?: { lat: number; lon: number }[] }[] }
  }).query?.pages ?? []
  const hit = pages
    .sort((a, b) => a.index - b.index)
    .find((x) => x.thumbnail && x.coordinates && hasLocation(p) && distance(p, { lat: x.coordinates[0].lat, lng: x.coordinates[0].lon }) < 700)
  if (!hit) return null
  return { id: p.ids[0], blob: await (await get(hit.thumbnail!.source)).blob(), fit: 'photo', credit: 'Wikipedia', page: hit.fullurl }
}

/** Set once the sheet is connected: only its script can read a TikTok page. */
let readTikTok: ((url: string) => Promise<TikTokInfo>) | null = null
export const useTikTokCovers = (read: typeof readTikTok) => void (readTikTok = read)

/** The number of each TikTok already read, so it can play inside the app. */
export function rememberVideo(id: string, video: string | undefined) {
  if (video) save('videos', { ...load<Record<string, string>>('videos', {}), [id]: video })
}

export async function coverBlob(url: string): Promise<Blob> {
  const blob = await (await get(url)).blob()
  if (!blob.type.startsWith('image/')) throw new Error('not a picture')
  return blob
}

export const coverOf = (id: string, blob: Blob, page: string) => putPictures([{ id, blob, fit: 'photo', credit: 'TikTok', page }])

/** The picture that made it worth saving beats a logo, so this is tried even when there is one. */
function lookForCover(p: Place) {
  const mark = `tt:${p.ids[0]}`
  if (!readTikTok || !/tiktok\.com/.test(p.link) || tried.has(mark) || !navigator.onLine) return
  tried.add(mark)
  const read = readTikTok
  line = line.then(async () => {
    try {
      const info = await read(p.link)
      rememberVideo(p.ids[0], info.kind === 'video' ? info.id : undefined)
      if (info.cover) await coverOf(p.ids[0], await coverBlob(info.cover), p.link)
      markTried([mark])
    } catch {
      tried.delete(mark)
    }
  })
}

/** What a shop's own website shows. The addresses are looked up again each time the app opens, because websites change. */
const websites = new Map<string, { picture: Picture | null; menu: string }>()
export function lookForShop(p: Place) {
  const id = p.ids[0]
  if (websites.has(id) || !hasLocation(p) || p.confidence === 'low') return
  const none = { picture: null, menu: '' }
  websites.set(id, none)
  void loadShops().then((d) => {
    const { picture, menu } = shopOf(d, p)
    if (!picture && !menu) return
    websites.set(id, { menu, picture: picture ? { src: picture, fit: 'photo', credit: new URL(picture).hostname.replace(/^www\./, ''), page: '' } : null })
    changed()
  }).catch(() => websites.delete(id))
}
/** The menu on the shop's own website, or ''. */
export const useMenu = (p: Place): string => useSyncExternalStore(subscribe, () => websites.get(p.ids[0])?.menu ?? '')

const gone = new Set<string>()
/** A picture on another website can be gone. Then the next best one is shown. */
export function pictureGone(src: string) {
  gone.add(src)
  changed()
}
/** It may only have been the signal, so they are tried again once it is back, or when the app is opened again. */
function tryAgain() {
  if (!gone.size || !navigator.onLine) return
  gone.clear()
  changed()
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', tryAgain)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tryAgain() })
}

/** Where the person is. A list can lie all over the country, and the directory of every town on it is a lot to fetch for a few small logos. */
let here: Point | null = null
const CLOSE = 50_000
/** Places whose logo was not looked for, because they are far away. They are not marked as tried. */
const far = new Map<string, Place>()
/** Opened since the app was: one that somebody looked at may cost a little. */
const looked = new Set<string>()
/** Looked up already, and there is none. */
const noArticle = new Set<string>()
const savesData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true
/** Says where the person is now, and looks for what was too far away before. */
export function picturesAround(p: Point | null) {
  here = p
  for (const q of [...far.values()]) if (isClose(q)) lookForPicture(q)
}
const isClose = (p: Place) => here !== null && hasLocation(p) && distance(here, p) < CLOSE

/** `opened`: this very place is being looked at, and not a list that it is in. */
export function lookForPicture(p: Place, opened = false) {
  const id = p.ids[0]
  if (opened) looked.add(id)
  lookForShop(p)
  if (!find(p) || find(p)?.fit === 'logo') lookForCover(p)
  if (find(p)) return
  // Sample places come with theirs.
  if (tried.has(id) || !hasLocation(p) || !navigator.onLine || id.includes('-5a0000')) return
  const mayAsk = () => !savesData() && (looked.has(id) || isClose(p))
  const article = kindOf(p) === 'activity' && p.confidence !== 'low' && !noArticle.has(id)
  if (!mayAsk()) {
    far.set(id, p)
    if (!article) return
  }
  tried.add(id)
  line = line.then(async () => {
    try {
      // An article is looked for around the pin, so a doubtful pin would bring the sight next door. A business has to carry the place's own name.
      const sight = article ? await fromWikipedia(p) : null
      if (article && !sight) noArticle.add(id)
      // Not marked as tried: it is looked for when they come near, or open it.
      if (!sight && !mayAsk()) return void tried.delete(id)
      const got = sight ?? (await fromFacebook(p))
      if (got?.blob.type.startsWith('image/')) await putPictures([got])
      far.delete(id)
      markTried([id])
    } catch {
      // No signal, or a site that is busy: ask again the next time the app opens.
    }
  })
}

function find(p: Place): Picture | null {
  const kept = p.ids.map((id) => book.get(id)).find(Boolean)
  if (kept?.fit === 'photo') return kept
  const came = withList(p)
  if (came && !gone.has(came.src)) return came
  // The shop's own photo says more than its logo.
  const shop = websites.get(p.ids[0])?.picture
  return (shop && !gone.has(shop.src) ? shop : kept) ?? null
}

/** The picture or the video that came with the list. */
function withList(p: Place): Picture | null {
  const video = p.picture ? '' : youtubeId(p.link)
  if (!p.picture && !video) return null
  const same = given.get(p)
  if (same) return same
  const made: Picture = video
    ? { src: `https://i.ytimg.com/vi/${video}/hqdefault.jpg`, fit: 'photo', credit: 'YouTube', page: p.link }
    : { src: p.picture, fit: 'photo', credit: 'Wikimedia Commons', page: p.picturePage }
  given.set(p, made)
  return made
}
/** The pictures that came with the list. Each is made once, so asking again gives the same one. */
const given = new WeakMap<Place, Picture>()

/** Speaks up only when this place's own picture changes. */
export const usePicture = (p: Place): Picture | null => useSyncExternalStore(subscribe, () => find(p))
