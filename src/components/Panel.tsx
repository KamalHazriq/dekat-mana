import { useCallback, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'

export type Stop = 'peek' | 'half' | 'full'
/** Half open shows a few places, and the whole top of a place page, but always leaves a good part of the map. */
const LEAST = 0.57
const MOST = 0.72

function heights(el: HTMLElement) {
  const gap = el.querySelector<HTMLElement>('.sheet-gap')?.offsetHeight ?? 0
  const peek = el.clientHeight - gap
  const first = el.querySelector<HTMLElement>('[data-first]')
  const body = el.querySelector<HTMLElement>('.sheet-body')
  const want = first && body ? first.getBoundingClientRect().bottom - body.getBoundingClientRect().top + 18 : 0
  const open = Math.min(el.clientHeight * MOST, Math.max(el.clientHeight * LEAST, want))
  return { gap, half: Math.max(0, Math.min(gap, open - peek)), peek }
}

/** Pixels of map hidden at the bottom, never counting more than half open. */
export function hiddenBelow(el: HTMLElement | null): number {
  if (!el) return 0
  const { gap, half, peek } = heights(el)
  const below = window.innerHeight - el.getBoundingClientRect().bottom
  return gap === 0 ? 0 : below + peek + Math.min(el.scrollTop, half)
}

export function usePanel(): { ref: RefObject<HTMLDivElement | null>; aim: RefObject<Stop>; go: (to: Stop, smooth?: boolean) => void } {
  const ref = useRef<HTMLDivElement>(null)
  /** Where it was last sent. A smooth scroll may still be on its way there. */
  const aim = useRef<Stop>('half')
  const go = useCallback((to: Stop, smooth = true) => {
    const el = ref.current
    if (!el) return
    aim.current = to
    const { gap, half } = heights(el)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ top: to === 'full' ? gap : to === 'half' ? half : 0, behavior: smooth && !calm ? 'smooth' : 'instant' })
  }, [])
  return { ref, aim, go }
}

export function Panel({
  panel, start = 'half', fits = '', hidden = false, overTabs = false, label, floating, children,
}: {
  panel: ReturnType<typeof usePanel>
  start?: Stop
  /** Changes when the first card's height may have, so the half-way stop is measured again. */
  fits?: string
  hidden?: boolean
  /** Leaves room for the tab bar. */
  overTabs?: boolean
  label: string
  /** Buttons that ride on the panel's top edge. */
  floating?: ReactNode
  children: ReactNode
}) {
  const stop = useRef<HTMLDivElement>(null)
  // The half-way stop is worked out from the screen's size, and again whenever that changes.
  useLayoutEffect(() => {
    const el = panel.ref.current
    if (!el || !stop.current) return
    const place = () => {
      if (stop.current) stop.current.style.top = `${heights(el).half}px`
    }
    // Stay where the person left it, unless it was resting at the old half-way stop.
    const before = parseFloat(stop.current.style.top)
    const resting = Number.isNaN(before) || Math.abs(el.scrollTop - before) < 4
    place()
    if (Number.isNaN(before) || (resting && panel.aim.current === 'half')) panel.go(Number.isNaN(before) ? start : 'half', false)
    const watch = new ResizeObserver(place)
    watch.observe(el)
    return () => watch.disconnect()
  }, [fits])
  return (
    <div ref={panel.ref} className={`sheet-scroll no-bar z-10 ${overTabs ? 'over-tabs' : ''} ${hidden ? 'invisible' : ''}`} inert={hidden}>
      <div className="sheet-gap">
        <div className="sheet-stop top-0" />
        <div ref={stop} className="sheet-stop" />
        {floating && <div className="pointer-events-auto absolute right-3 bottom-3 flex flex-col gap-2">{floating}</div>}
      </div>
      <section aria-label={label} className="sheet-body snap-start">
        {children}
      </section>
    </div>
  )
}

/** Shows the panel can be pulled. Tapping it does the same for anyone who cannot drag. */
export function Grabber({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Show more or less of the list" onClick={onClick} className="grid h-4.5 w-full place-items-center min-[860px]:hidden">
      <span className="h-1 w-10 rounded-full bg-current opacity-40" />
    </button>
  )
}
