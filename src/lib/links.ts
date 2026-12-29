import { findTikTokLink } from './caption'
import { findMapsLink } from './maps'

export type Site = 'tiktok' | 'youtube' | 'instagram' | 'maps'

/** How a link's home is called on the screen. */
export const SITE: Record<Site, string> = { tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram', maps: 'Google Maps' }

const YOUTUBE = /https?:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:shorts\/|watch\?|live\/)|youtu\.be\/)[^\s"'<>]+/i
const INSTAGRAM = /https?:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reels?|tv|share)\/[^\s"'<>]+/i

/** The first link in a text that Dekat can do something with. */
export function findLink(text: string): { site: Site; link: string } | null {
  const secure = (m: RegExpMatchArray | null) => (m ? m[0].replace(/^http:/i, 'https:') : '')
  // A full stop or a bracket after a link belongs to the sentence.
  const found = ([
    ['tiktok', findTikTokLink(text)],
    ['maps', findMapsLink(text)],
    ['youtube', secure(text.match(YOUTUBE))],
    ['instagram', secure(text.match(INSTAGRAM))],
  ] as [Site, string][]).map(([site, link]) => [site, link.replace(/[).,!]+$/, '')] as const)
  const hit = found.find(([, link]) => link)
  return hit ? { site: hit[0], link: hit[1] } : null
}

/** Which video a YouTube link is about. '' when it does not say. */
export const youtubeId = (link: string): string =>
  link.match(/^https?:\/\/(?:(?:[\w-]+\.)?youtube\.com\/(?:shorts\/|live\/|watch\?(?:[^#\s]*&)?v=)|youtu\.be\/)([\w-]{6,20})/i)?.[1] ?? ''
