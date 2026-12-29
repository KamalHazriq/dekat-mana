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
  const said = [
    added > 0 && `Added ${places(added)}`,
    before > 0 && `${added ? before : places(before)} already on your list`,
    asking > 0 && (settled ? `${asking} ${asking === 1 ? 'needs' : 'need'} you` : `${asking} ${asking === 1 ? 'link needs' : 'links need'} you`),
    reading > 0 && `Reading ${reading} ${reading === 1 ? 'link' : 'links'}`,
  ].filter(Boolean)
  if (!said.length) return null
  return (
    <div className="flex items-center justify-between gap-3">
      <p role="status" className="tnum min-w-0 font-bold">{said.join('. ')}</p>
      <Button look="quiet" className="-mr-4 shrink-0" onClick={onOpen}>{asking ? 'Choose' : 'Look'}</Button>
    </div>
  )
}
