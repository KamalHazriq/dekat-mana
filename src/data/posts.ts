import { findLink, type Site } from '../lib/links'
import type { Point } from '../lib/geo'
import { fillFromTikTok, type Filled } from './autofill'
import type { Backend, TikTokInfo } from './backend'

/** What came out of a link. Used by the form and by the links that were shared from another app. */
export interface ReadPost {
  site: Site
  link: string
  /** What the post says about itself. Null for a map link, and when it could not be read. */
  info: TikTokInfo | null
  /** What the form can be filled in with. Null when nothing could be read. */
  filled: Filled | null
  /** Why nothing came out of it: the sheet is not connected, its script is too old, the site does not let itself be read, or there was no answer. */
  why?: 'no sheet' | 'old script' | 'closed' | 'no answer'
}

/** Reads one link. It never throws, and it changes nothing. */
export async function readLink(text: string, backend: Backend, knownAreas: string[], near: Point | null): Promise<ReadPost | null> {
  const found = findLink(text)
  if (!found) return null
  if (found.site !== 'tiktok') return { ...found, info: null, filled: null, why: 'closed' }
  if (!backend.tiktok) return { ...found, info: null, filled: null, why: 'no sheet' }
  try {
    const info = await backend.tiktok(found.link)
    return { ...found, info, filled: info.caption || info.place ? await fillFromTikTok(info, backend, knownAreas, near) : null }
  } catch {
    return { ...found, info: null, filled: null, why: 'no answer' }
  }
}
