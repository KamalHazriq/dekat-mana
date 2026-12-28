import { useCallback, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'

export type Stop = 'peek' | 'half' | 'full'
/** Half open shows a few places, and the whole top of a place page, but always leaves a good part of the map. */
const LEAST = 0.57
const MOST = 0.72
/** With very large letters the header alone would fill that, so it opens further, until the first place is seen. */
const MOST_LARGE = 0.88

function heights(el: HTMLElement) {
  const gap = el.querySelector<HTMLElement>('.sheet-gap')?.offsetHeight ?? 0
  const peek = el.clientHeight - gap
  const first = el.querySelector<HTMLElement>('[data-first]')
  const body = el.querySelector<HTMLElement>('.sheet-body')
  // The tab bar lies over the end of the list, so what is under it does not count as shown.
  const under = body ? parseFloat(getComputedStyle(body).paddingBottom) : 0
  const room = el.clientHeight - under
  const want = first && body ? first.getBoundingClientRect().bottom - body.getBoundingClientRect().top + 18 : 0
  const open = under + Math.min(room * (room < 22 * parseFloat(getComputedStyle(document.documentElement).fontSize) ? MOST_LARGE : MOST), Math.max(room * LEAST, want))
  return { gap, half: Math.max(0, Math.min(gap, open - peek)), peek }
}

/**
 * A phone on its side with very large letters. Between the search and the pages there is no room left for a place, so they stand
 * over the map instead, and the list has the whole height. See [data-low] in index.css. Only the letters tell, so CSS cannot ask.
 */
function low() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  document.documentElement.toggleAttribute('data-low', matchMedia('(min-width: 560px) and (max-height: 500px)').matches && window.innerHeight < 13 * rem)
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
  panel, start = 'half', fits = '', hidden = false, overTabs = false, label, floating, head, children,
}: {
  panel: ReturnType<typeof usePanel>
  start?: Stop
  /** Changes when the first card's height may have, so half open is measured again. */
  fits?: string
  hidden?: boolean
  /** Leaves room for the tab bar. */
  overTabs?: boolean
  label: string
  /** Buttons that ride on the panel's top edge. */
  floating?: ReactNode
  /** Stays at the top while the rest scrolls under it. */
  head?: ReactNode
  children: ReactNode
}) {
  /** How far up each height was, when last measured. */
  const was = useRef<Record<Stop, number> | null>(null)
  /** As tall as a letter. */
  const letter = useRef<HTMLElement>(null)
  // The heights come from the screen's size and the first card, and are worked out again whenever those change.
  useLayoutEffect(() => {
    const el = panel.ref.current
    if (!el) return
    const measure = () => {
      low()
      el.style.setProperty('--port', `${el.clientHeight}px`)
      const { gap, half } = heights(el)
      const before = was.current
      was.current = { peek: 0, half, full: gap }
      // It stays where a finger left it. Only a panel still resting where it was sent goes along.
      if (!before) panel.go(start, false)
      else if (Math.abs(el.scrollTop - before[panel.aim.current]) < 4) panel.go(panel.aim.current, false)
    }
    measure()
    // Glass is worked out again for every frame the list moves over it. With the map all covered there is nothing to see through it, so it turns to plain paint.
    const cover = () => {
      const top = was.current?.full ?? 0
      el.toggleAttribute('data-covers', top > 0 && el.scrollTop >= top - 1)
      el.toggleAttribute('data-under', el.scrollTop > top + 2)
    }
    cover()
    el.addEventListener('scroll', cover, { passive: true })
    const watch = new ResizeObserver(() => {
      measure()
      cover()
    })
    watch.observe(el)
    // The letters can be made larger or smaller while it is open, and the panel itself keeps its size then.
    if (letter.current) watch.observe(letter.current)
    return () => {
      el.removeEventListener('scroll', cover)
      watch.disconnect()
    }
  }, [fits])
  return (
    <>
    <div ref={panel.ref} className={`sheet-scroll no-bar z-10 ${overTabs ? 'over-tabs' : ''} ${hidden ? 'invisible' : ''}`} inert={hidden}>
      <div className="sheet-gap">
        {floating && <div className="pointer-events-auto absolute right-1 bottom-3 flex flex-col gap-2 beside:hidden">{floating}</div>}
      </div>
      <section aria-label={label} className="sheet-body">
        <div className="sheet-pane" aria-hidden="true" />
        <i ref={letter} aria-hidden="true" className="invisible absolute top-0 size-4" />
        {head}
        <Grip>{children}</Grip>
      </section>
    </div>
    {/* With the panel at the side there is no gap above it, so these stand on the map itself. */}
    {floating && <div className="beside-map fixed right-[max(0.75rem,env(safe-area-inset-right))] bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 hidden flex-col gap-2 beside:flex">{floating}</div>}
    </>
  )
}

/** Everything a finger may drag the panel by goes in one of these, or an iPhone ignores the drag. See .sheet-grip. */
export const Grip = ({ children }: { children: ReactNode }) => <div className="sheet-grip no-bar">{children}</div>

/** Shows the panel can be pulled. Tapping it does the same for anyone who cannot drag. */
export function Grabber({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" aria-label="Show more or less of the list" onClick={onClick} className="relative grid h-[min(1.5rem,28px)] w-full place-items-center after:absolute after:inset-x-0 after:-top-3 after:bottom-0 beside:hidden">
      <span className="h-1 w-10 rounded-full bg-current opacity-60" />
    </button>
  )
}
