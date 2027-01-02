import { useEffect } from 'react'
import { lookForPicture, pictureGone, usePicture, type Picture as Pic } from '../data/pictures'
import { exampleOf } from '../lib/examples'
import type { Place } from '../lib/places'

/** The place's picture if there is one, looking for it the first time it is on screen. `opened`: this is the page of the place, not a line in a list. */
export function useSeen(place: Place, opened = false): Pic | null {
  const pic = usePicture(place)
  useEffect(() => {
    if (!pic || pic.fit === 'logo') lookForPicture(place, opened)
  }, [pic, place.ids[0]])
  useEffect(() => {
    // One kept on the phone is always there, and does not have to be opened twice.
    if (!pic || pic.src.startsWith('blob:')) return
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.onerror = () => pictureGone(pic.src)
    img.src = pic.src
    // A late answer does not hide a picture that has come back since.
    return () => void (img.onerror = null)
  }, [pic?.src])
  return pic
}

/** The place's own picture, or else an example of what it is, which says so wherever it is shown. */
export function useLook(place: Place, opened = false): Pic {
  const pic = useSeen(place, opened)
  return pic ?? exampleOf(place)
}

/** A small photo in a line. An example carries "e.g.", so it never passes for the place itself. */
export function Thumb({ pic, className = '' }: { pic: Pic; className?: string }) {
  return (
    <span className={`thumb relative block shrink-0 overflow-hidden rounded-thumb bg-panel ${pic.fit === 'logo' ? 'border border-rule' : ''} ${className}`}>
      <img src={pic.src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-cover" />
      {pic.example && <Eg />}
    </span>
  )
}

export const Eg = () => (
  <span className="absolute bottom-0 left-0 rounded-tr-[8px] bg-bg/92 px-1.5 pt-0.5 pb-1 text-[0.8125rem] leading-none font-bold text-ink"><span aria-hidden="true">e.g.</span><span className="sr-only">Example photo</span></span>
)

/** Who took an example photo, and its page. */
export const Credit = ({ pic }: { pic: Pic }) => pic.example ? (
  <p className="text-[0.9375rem] text-muted">
    <a href={pic.page} target="_blank" rel="noopener noreferrer" className="inline-block py-3 underline decoration-current/35 underline-offset-4">Photo of {pic.example}: {pic.credit}</a>
  </p>
) : null
