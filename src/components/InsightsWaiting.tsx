import { createPortal } from 'react-dom'

/**
 * Stands in for Insights until its code is here. Its board is as tall as the real one, so nothing jumps when that arrives.
 * It stays unseen for the first moment, because most of the time there is no wait to speak of.
 */
export function InsightsWaiting({ stage, beside }: { stage: HTMLElement | null; beside: boolean }) {
  const bar = 'rounded-ui bg-white/14'
  const board = (
    <div className="time-board relative flex flex-col bg-board px-4 pt-1 pb-3 beside:p-6">
      <div className="flex items-end gap-3.5">
        <div className={`h-[4.8125rem] w-22 beside:h-[clamp(5.18rem,9.62cqw,7.77rem)] beside:w-40 ${bar}`} />
        <div className="flex-1 space-y-2"><div className={`h-4 w-3/4 ${bar}`} /><div className={`h-4 w-1/2 ${bar}`} /></div>
      </div>
      <div className={`mt-5 h-12 w-4/5 beside:mt-auto ${bar}`} />
      <div className={`mt-4 h-[7.125rem] beside:h-[12.875rem] ${bar}`} />
      <div className="mt-2 h-11" />
    </div>
  )
  // The circle is as wide as its card, and the figures and words under it take the same room as the real ones.
  const around = (
    <div className="card mx-2 mt-2 px-3 pt-4 pb-3 beside:m-0 beside:px-5 beside:pt-5">
      <div className="ml-1 h-[1.5625rem] w-2/5 rounded-ui bg-panel" />
      <div className="mx-auto aspect-square w-full max-w-[32rem] p-[7%]"><div className="size-full rounded-full border border-rule" /></div>
      <div className="h-29" />
    </div>
  )
  const lines = (
    <>
    <div className="px-5 pt-4 pb-0.5"><div className="h-[1.5625rem] w-1/3 rounded-ui bg-panel" /></div>
    <div className="card mx-2 mt-2">
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="flex gap-3 border-b border-rule px-4 py-3 last:border-0"><div className="h-12 w-15 rounded-ui bg-panel" /><div className="flex-1 space-y-2 py-1"><div className="h-4.5 w-3/5 rounded-ui bg-panel" /><div className="h-4 w-2/5 rounded-ui bg-panel" /></div></div>)}
    </div>
    </>
  )
  return (
    <div role="status" className="comes-late">
      <span className="sr-only">Working out your insights</span>
      <div aria-hidden="true">
        {!beside && <>{board}{around}</>}
        {beside && lines}
      </div>
      {beside && stage && createPortal(<div aria-hidden="true" className="stage-top comes-late">{board}{around}</div>, stage)}
    </div>
  )
}
