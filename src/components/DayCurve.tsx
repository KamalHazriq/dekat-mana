import { useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { ENDS, type Moment } from '../lib/insights'
import { sayTime } from '../lib/hours'

const TOP = 12
const FOOT = 22
const STEP = 10

/** "6 pm" on a scale has less room than in a sentence. */
const short = (at: number) => sayTime(at).replace('midnight', '12 am').replace('noon', '12 pm')

/**
 * How many places are in reach through the day, and the handle that chooses when to leave.
 * A finger slides it sideways and still scrolls the page up and down. Keys and screen readers have an ordinary slider.
 */
export function DayCurve({ curve, at, n, now, high, onAt }: {
  curve: Moment[]
  at: number
  /** How many are in reach then. */
  n: number
  /** Where the day has got to, or null when it is another day. */
  now: number | null
  /** Pixels from the scale to the top of the busiest hour. */
  high: number
  onAt: (at: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [wide, setWide] = useState(0)
  /** The size of ordinary letters, which a phone can be set to make larger. */
  const [em, setEm] = useState(16)
  const id = useId()
  // Measured before the first picture, or the page would be seen without its curve for a moment.
  useLayoutEffect(() => {
    const fit = () => {
      setWide(box.current!.clientWidth)
      setEm(parseFloat(getComputedStyle(document.documentElement).fontSize))
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])
  const from = curve[0].at
  const most = Math.max(1, ...curve.map((m) => m.n))
  const x = (t: number) => ((t - from) / (ENDS - from)) * wide
  const y = (n: number) => TOP + (1 - n / most) * (high - TOP)
  // The handle rides on the line, which is straight between two of its points.
  const after = curve.findIndex((m) => m.at > at)
  const [a, b] = after < 1 ? [curve.at(-2)!, curve.at(-1)!] : [curve[after - 1], curve[after]]
  const height = y(a.n + ((b.n - a.n) * (at - a.at)) / (b.at - a.at))
  const line = curve.map((m, j) => `${j ? 'L' : 'M'}${x(m.at).toFixed(1)} ${y(m.n).toFixed(1)}`).join('')
  // A day that is looked at after midnight starts then, and has more hours to fit in.
  const tight = x(from + 180) < 3.6 * em
  // With very large letters there is room for the ends and the middle, no more.
  const few = x(from + 360) < 3.9 * em
  const hours = (few ? (from < 360 ? [0, 12, 24] : [6, 15, 24]) : from < 360 || tight ? [0, 6, 12, 18, 24] : [6, 9, 12, 15, 18, 21, 24]).map((h) => h * 60).filter((t) => t >= from)

  /** Where a finger came down, until it is plain whether it slides or scrolls. */
  const start = useRef<{ x: number; y: number; held: boolean } | null>(null)
  const put = (clientX: number) => {
    const line = box.current!.getBoundingClientRect()
    const t = from + ((clientX - line.left) / line.width) * (ENDS - from)
    onAt(Math.max(from, Math.min(ENDS, Math.round(t / STEP) * STEP)))
  }
  const down = (e: PointerEvent) => {
    if (e.button || !e.isPrimary) return
    const held = e.pointerType === 'mouse'
    start.current = { x: e.clientX, y: e.clientY, held }
    if (held) {
      box.current!.setPointerCapture(e.pointerId)
      put(e.clientX)
    }
  }
  const move = (e: PointerEvent) => {
    const s = start.current
    if (!s) return
    const [dx, dy] = [Math.abs(e.clientX - s.x), Math.abs(e.clientY - s.y)]
    if (!s.held && dx > 5 && dx > dy) {
      s.held = true
      box.current!.setPointerCapture(e.pointerId)
    }
    if (s.held) put(e.clientX)
  }
  const up = (e: PointerEvent) => {
    if (start.current && !start.current.held) put(e.clientX)
    start.current = null
  }
  const handle = x(at)
  return (
    <div className="relative rounded-thumb has-focus-visible:outline-3 has-focus-visible:outline-offset-4 has-focus-visible:outline-white">
      <input
        type="range" aria-label="When you leave" min={from} max={ENDS} step={STEP} value={at}
        aria-valuetext={`${sayTime(at)}, ${n} in reach`} onChange={(e) => onAt(Number(e.target.value))} className="pointer-events-none absolute inset-0 opacity-0"
      />
      <div
        ref={box} data-slides aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => (start.current = null)}
        className="relative cursor-ew-resize touch-pan-y select-none" style={{ height: high + FOOT }}
      >
        {wide > 0 && (
          <svg width={wide} height={high + FOOT} className="block overflow-visible">
            <clipPath id={`${id}a`}><rect x="0" y="0" width={now === null ? 0 : x(now)} height={high} /></clipPath>
            <path d={`${line}V${high}H0Z`} className="fill-white/22" />
            {/* The hours that are over. */}
            {now !== null && <path d={`${line}V${high}H0Z`} clipPath={`url(#${id}a)`} className="fill-board" />}
            <path d={line} fill="none" stroke="#fff" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
            <path d={`M0 ${high}H${wide}`} stroke="#fff" strokeOpacity="0.4" />
            {hours.map((t) => (
              <text key={t} x={x(t)} y={high + 17} textAnchor={t === from ? 'start' : 'middle'} className="fill-board-soft text-[0.875rem]">{short(t)}</text>
            ))}
            <path d={`M${handle} ${height}V${high}`} stroke="#fff" strokeWidth="2" />
            <circle cx={handle} cy={height} r="10" className="fill-white" />
            <circle cx={handle} cy={height} r="4.5" className="fill-board-ink" />
          </svg>
        )}
      </div>
    </div>
  )
}
