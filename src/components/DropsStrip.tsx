import { Button } from './ui'

/** One line about the links that were shared from other apps. Nothing when there is nothing to say. */
export function DropsStrip({ reading, asking, settled, onOpen }: { reading: number; asking: number; settled: number; onOpen: () => void }) {
  if (!reading && !asking && !settled) return null
  const said = [settled > 0 && `Added ${settled} ${settled === 1 ? 'place' : 'places'}`, asking > 0 && `${asking} ${asking === 1 ? 'needs' : 'need'} you`].filter(Boolean).join('. ')
  return (
    <p className="flex items-center justify-between gap-3">
      <span className="font-bold">{said || `Reading ${reading} ${reading === 1 ? 'link' : 'links'}…`}</span>
      {said && <Button look="quiet" className="-mr-4 shrink-0" onClick={onOpen}>Look</Button>}
    </p>
  )
}
