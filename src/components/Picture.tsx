import { useEffect, useState } from 'react'
import { lookForPicture, usePicture } from '../data/pictures'
import type { Place } from '../lib/places'
import { groupOf, tile } from '../lib/tile'

/**
 * The place's picture, or its floor tile. A logo is a square mark, so when the
 * frame is wide it sits on the tile instead of being stretched across it.
 */
export function Picture({ place, wide = false, className = '' }: { place: Place; wide?: boolean; className?: string }) {
  const pic = usePicture(place)
  const [broken, setBroken] = useState('')
  useEffect(() => {
    if (!pic) lookForPicture(place)
  }, [pic, place.ids[0]])

  const show = pic && broken !== pic.src ? pic : null
  const floor = tile(place.ids[0], groupOf(place), wide ? 56 : 32)
  const image = show && (
    <img
      src={show.src}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setBroken(show.src)}
      className="size-full object-cover"
    />
  )
  return (
    <div className={`relative overflow-hidden bg-panel ${className}`} style={show && !(wide && show.fit === 'logo') ? undefined : { background: floor }}>
      {show && wide && show.fit === 'logo' ? (
        <div className="absolute inset-0 grid place-items-center">
          <div className="lift aspect-square h-[68%] overflow-hidden rounded-[22px] border-4 border-white bg-white">{image}</div>
        </div>
      ) : (
        image
      )}
    </div>
  )
}
