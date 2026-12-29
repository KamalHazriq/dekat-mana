import { Bookmark, Check, ExternalLink, Navigation, Play, Send, X } from 'lucide-react'
import type { Find } from '../data/finds'
import type { Drive } from '../data/routes'
import { distance, type Point } from '../lib/geo'
import { directionsUrl, mapsSearchUrl } from '../lib/maps'
import { describe, hasLocation } from '../lib/places'
import { Mark } from './Mark'
import { GoogleCard, Line, siteOf } from './PlacePanel'
import { sayUntil } from '../lib/visits'
import { tell } from '../lib/tell'
import { Beside, priceOf, Words } from './PlaceCard'
import { useSeen } from './Picture'
import { Button, LinkButton, RoundButton } from './ui'

/** The page of a place that is not on the list: what it is, why it is talked about, and Save. */
export function FindPanel({ find, origin, rough, drive, onSave, onVisit, onPass, onSay, onClose }: {
  find: Find
  origin: Point | null
  rough: boolean
  drive: Drive | undefined
  onSave: () => void
  /** They have been already, and want it in the diary. */
  onVisit: () => void
  /** Only for a trending place. */
  onPass?: () => void
  onSay: (text: string) => void
  onClose: () => void
}) {
  const pic = useSeen(find)
  const located = hasLocation(find)
  const metres = located && origin ? distance(origin, find) : null
  const price = metres === null ? null : priceOf({ metres, rough, drive })
  const where = [find.name, find.area, find.city].filter((x, i, a) => x && a.indexOf(x) === i).join(' ')
  const area = located && find.confidence === 'low'
  return (
    <article className="pb-safe [overflow-wrap:anywhere]">
      <div data-first className="@container px-5 pt-5">
        {/* As on the page of a place on the list: with large letters the name goes under the button. */}
        <div className="flex items-start gap-3.5 @max-[15rem]:flex-wrap @max-[15rem]:justify-end">
          {pic && <img src={pic.src} alt="" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-thumb border border-rule bg-white object-cover" />}
          <div className="min-w-0 flex-1 @max-[15rem]:order-last @max-[15rem]:basis-full">
            <h2 tabIndex={-1} className={`outline-none font-extrabold text-balance @max-[15rem]:text-[1.4375rem] ${find.name.length > 36 ? 'text-[1.4375rem] leading-[1.12]' : 'text-[1.875rem] leading-[1.05]'}`}>{find.name}</h2>
            <p className="mt-1.5 text-muted">
              <Mark place={find} className="mr-1.5" /><Words of={describe(find)} />
            </p>
          </div>
          <RoundButton label="Back to the list" onClick={onClose} className="bg-panel active:bg-press"><X className="size-5" /></RoundButton>
        </div>
        {(price || find.price) && (
          <div className="mt-4 flex items-end justify-between gap-4 @max-[12rem]:flex-wrap">
            {price && (
              <p>
                <span className="tnum flex items-end gap-1.5 @max-[12rem]:flex-wrap @max-[12rem]:gap-y-3">
                  {price.figure && <b className="figure text-[4.5rem] leading-[0.76]">{price.figure}</b>}
                  <Beside price={price} />
                </span>
                {area && <span className="mt-2 block text-[0.9375rem] text-muted">To {find.area || find.city}, not the exact door</span>}
              </p>
            )}
            {find.price && <b className="ml-auto text-right @max-[12rem]:ml-0 @max-[12rem]:text-left">{find.price}</b>}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2.5 @max-[12rem]:[&>*]:px-2 @max-[8rem]:[&>*>svg]:hidden">
          <Button look="main" onClick={onSave} className="flex-1 basis-44 text-[1.1875rem]"><Bookmark className="size-5 fill-current" aria-hidden="true" /> Save to my list</Button>
          {located && !area && <LinkButton href={directionsUrl(find)} className="px-5"><Navigation className="size-5" aria-hidden="true" /> Directions</LinkButton>}
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2.5 [&>*]:basis-28">
          <Button onClick={onVisit} className="flex-1"><Check className="size-5" strokeWidth={3} aria-hidden="true" /> I’ve been</Button>
          {onPass && <Button onClick={onPass} className="flex-1">Not for me</Button>}
        </div>
      </div>
      <div className="px-5">
        {find.why && <p className="mt-5 text-[1.125rem] leading-normal">{find.why}</p>}
        {find.get && <p className="mt-3 text-[1.125rem] leading-normal"><b>Try</b> {find.get}</p>}
        {find.until && <p className="mt-3 text-[1.125rem]"><b>Until</b> {sayUntil(find.until)}</p>}
        {located && !area && find.placeId && <GoogleCard placeId={find.placeId} />}
        <ul className="mt-5 divide-y divide-rule border-t border-rule">
          {find.source && (
            <Line icon={<ExternalLink className="size-5" />} href={find.source}>
              {find.sourceTitle || 'Where this was read'}<span className="block text-[0.9375rem] text-muted">{siteOf(find.source)}</span>
            </Line>
          )}
          <Line icon={<ExternalLink className="size-5" />} href={mapsSearchUrl(where)}>Photos, ratings and reviews on Google Maps</Line>
          <Line icon={<Send className="size-5" />} onClick={() => void tell(find.name, find.source || mapsSearchUrl(where)).then((r) => r !== 'shared' && onSay(r === 'copied' ? 'Copied, ready to paste' : 'That could not be shared'))}>Send to a friend</Line>
          <Line icon={<Play className="size-5" />} href={`https://www.tiktok.com/search?${new URLSearchParams({ q: `${find.name} ${find.area || find.city}`.trim() })}`}>Videos on TikTok</Line>
        </ul>
      </div>
    </article>
  )
}
