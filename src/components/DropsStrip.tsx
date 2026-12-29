import { Fragment } from 'react'
import { Button } from './ui'

/**
 * What became of the links shared from other apps, in one line. It has no box of its own: it goes into the one that the
 * other messages above the list share. Nothing at all when there is nothing to say.
 */
export function DropsStrip({ reading, asking, settled, before = 0, onOpen }: {
  reading: number
  asking: number
  settled: number
  /** How many of those settled were on the list already. */
  before?: number
  onOpen: () => void
}) {
  const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`
  const added = settled - before
  const asks = asking > 0 && (settled ? `${asking} ${asking === 1 ? 'needs' : 'need'} you` : `${asking} ${asking === 1 ? 'link needs' : 'links need'} you`)
  const said = [
    added > 0 && `Added ${places(added)}`,
    before > 0 && `${added ? before : places(before)} already on your list`,
    asks,
    reading > 0 && `Reading ${reading} ${reading === 1 ? 'link' : 'links'}`,
  ].filter((x) => x !== false)
  if (!said.length) return null
  // With very large letters only what matters most is in sight. The rest is on the sheet, and is still read out.
  const first = asks || said[0]
  const rest = '@max-[15rem]:sr-only'
  return (
    <div className="@container">
      <div className="flex items-center justify-between gap-x-3 @max-[15rem]:flex-wrap">
        <p role="status" className="tnum min-w-0 font-bold @max-[15rem]:basis-full @max-[15rem]:pt-1.5">
          {said.map((text, i) => (
            <Fragment key={text}>
              {i > 0 && <span className={rest}>. </span>}
              <span className={text === first ? undefined : rest}>{text}</span>
            </Fragment>
          ))}
        </p>
        <Button look="quiet" className="-mr-4 shrink-0 @max-[15rem]:mr-0 @max-[15rem]:-ml-4" onClick={onOpen}>{asking ? 'Choose' : 'Look'}</Button>
      </div>
    </div>
  )
}
