import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { load, save } from '../lib/device'

type Side = 'left' | 'right'
const FAR = 88
/** A throw is judged by the last moments of the drag, so resting a finger first does not spoil it. */
const LAST_MS = 90
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * A pile of cards. Drag the top one either way, use the two buttons, or the arrow
 * keys: all three do the same. The card follows the finger, so nothing is decided
 * until it is let go far enough, or thrown.
 */
export function Deck<T>({ items, keyOf, nameOf, draw, left, right, onChoose, empty }: {
  items: T[]
  keyOf: (item: T) => string
  nameOf: (item: T) => string
  draw: (item: T, top: boolean) => ReactNode
  left: string
  right: string
  onChoose: (item: T, side: Side) => void
  empty: ReactNode
}) {
  const top = items[0]
  const card = useRef<HTMLDivElement>(null)
  const grab = useRef<{ id: number; x: number; y: number; dx: number; held: boolean; trail: { at: number; dx: number }[] } | null>(null)
  /** The card on its way out. Until it has gone, nothing else can be chosen. */
  const [leaving, setLeaving] = useState<{ key: string; side: Side } | null>(null)
  const busy = useRef(false)
  const [novice, setNovice] = useState(() => !load('swiped', false))

  const lean = (dx: number, dy = 0) => {
    const el = card.current
    if (!el) return
    el.style.setProperty('--dx', `${dx}px`)
    el.style.setProperty('--dy', `${dy}px`)
    el.style.setProperty('--turn', `${Math.max(-14, Math.min(14, dx / 18))}deg`)
    el.style.setProperty('--yes', String(Math.max(0, Math.min(1, (dx - 16) / (FAR - 16)))))
    el.style.setProperty('--no', String(Math.max(0, Math.min(1, (-dx - 16) / (FAR - 16)))))
  }

  function send(side: Side) {
    if (busy.current || !top) return
    busy.current = true
    navigator.vibrate?.(12)
    const el = card.current
    el?.classList.remove('held')
    if (calm() || !el) return gone(side)
    setLeaving({ key: keyOf(top), side })
    lean((side === 'right' ? 1 : -1) * (window.innerWidth * 0.75 + 220), 30)
    setTimeout(() => gone(side), 260)
  }

  function gone(side: Side) {
    busy.current = false
    setLeaving(null)
    onChoose(top, side)
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (busy.current || e.button || (e.target as HTMLElement).closest('a,button')) return
    grab.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, held: false, trail: [{ at: e.timeStamp, dx: 0 }] }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = grab.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.held) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return
      g.held = true
      if (novice) {
        setNovice(false)
        save('swiped', true)
      }
      card.current?.classList.add('held')
      card.current?.setPointerCapture(e.pointerId)
    }
    g.dx = dx
    g.trail.push({ at: e.timeStamp, dx })
    lean(dx, dy * 0.25)
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const g = grab.current
    grab.current = null
    if (!g?.held) return
    card.current?.classList.remove('held')
    // A finger that rests sends nothing, so the last point before the window is where it still was when the window began.
    const from = g.trail.findLast((t) => e.timeStamp - t.at >= LAST_MS) ?? g.trail[0]
    const speed = (g.dx - from.dx) / Math.max(1, Math.min(LAST_MS, e.timeStamp - from.at))
    // Thrown the way it already leans: a flick back to the middle is a change of mind.
    const thrown = Math.abs(speed) > 0.25 && Math.sign(speed) === Math.sign(g.dx) && Math.abs(g.dx) > 30
    if (e.type !== 'pointercancel' && (Math.abs(g.dx) > FAR || thrown)) send(g.dx > 0 ? 'right' : 'left')
    else lean(0)
  }

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return
      if (e.key === 'ArrowLeft') send('left')
      if (e.key === 'ArrowRight') send('right')
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  })

  if (!top) return <div className="grid min-h-[20rem] place-items-center py-8">{empty}</div>
  return (
    <div className="deck-row flex min-h-0 flex-1 flex-col">
      <div className="deck relative" role="group" aria-label="Cards. Swipe, or use the buttons below.">
        {items.slice(0, 3).map((item, i) => {
          const first = i === 0
          return (
            <div
              key={keyOf(item)}
              ref={first ? card : undefined}
              className={`deck-card ${first && novice ? 'nudge' : ''}`}
              data-depth={leaving && !first ? i - 1 : i}
              aria-hidden={!first || undefined}
              inert={!first}
              {...(first ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } : {})}
            >
              {draw(item, first)}
              {first && (
                <>
                  <span className="stamp left-5 -rotate-12 bg-go text-go-ink" style={{ opacity: 'var(--yes)' }} aria-hidden="true">{right}</span>
                  <span className="stamp right-5 rotate-12 bg-ink text-bg" style={{ opacity: 'var(--no)' }} aria-hidden="true">{left}</span>
                </>
              )}
            </div>
          )
        }).reverse()}
      </div>
      <p className="sr-only" aria-live="polite">{nameOf(top)}</p>
      <div className="deck-choices mt-5 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => send('left')} className="flex min-h-14 items-center justify-center gap-2 rounded-ui bg-panel text-[1.125rem] font-bold hover:bg-press active:scale-[0.97] active:bg-press motion-safe:transition-transform">
          <X className="size-5" strokeWidth={3} aria-hidden="true" /> {left}
        </button>
        <button type="button" onClick={() => send('right')} className="flex min-h-14 items-center justify-center gap-2 rounded-ui bg-go text-[1.125rem] font-extrabold text-go-ink hover:brightness-[1.04] active:scale-[0.97] motion-safe:transition-transform">
          <Check className="size-5" strokeWidth={3} aria-hidden="true" /> {right}
        </button>
      </div>
    </div>
  )
}
