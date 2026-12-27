import { useEffect, useState } from 'react'
import { lookForPicture, usePicture, type Picture as Pic } from '../data/pictures'
import type { Place } from '../lib/places'

/** The place's picture if there is one, looking for it the first time it is on screen. */
export function useSeen(place: Place): Pic | null {
  const pic = usePicture(place)
  const [broken, setBroken] = useState('')
  useEffect(() => {
    if (!pic || pic.fit === 'logo') lookForPicture(place)
  }, [pic, place.ids[0]])
  useEffect(() => {
    // One kept on the phone is always there, and does not have to be opened twice.
    if (!pic || pic.src.startsWith('blob:')) return
    const img = new Image()
    img.referrerPolicy = 'no-referrer'
    img.onerror = () => setBroken(pic.src)
    img.src = pic.src
  }, [pic?.src])
  return pic && pic.src !== broken ? pic : null
}

/** Nothing stands in for a missing picture: like a menu, some lines simply have no photo. */
export function Thumb({ pic, className = '' }: { pic: Pic; className?: string }) {
  return (
    <img
      src={pic.src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      className={`shrink-0 rounded-thumb bg-panel object-cover ${pic.fit === 'logo' ? 'border border-rule' : ''} ${className}`}
    />
  )
}
