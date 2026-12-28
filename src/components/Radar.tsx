import { useEffect, useMemo, useRef, type MouseEvent, type PointerEvent } from 'react'
import { setHot, useHot } from '../map/hot'
import type { Spot } from '../lib/insights'
import { sortOf, type Sort } from '../lib/kinds'

/** Each kind has a shape as well as a colour, because red and brown look the same to some people. */
const SHAPE: Record<Sort, (r: number) => string> = {
  food: (r) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`,
  cafe: (r) => { const s = r * 0.9; return `M${-s} ${-s}H${s}V${s}H${-s}Z` },
  activity: (r) => `M0 ${-r * 1.2}L${r * 1.15} ${r * 0.85}H${-r * 1.15}Z`,
  date: (r) => `M0 ${-r * 1.3}L${r * 1.3} 0L0 ${r * 1.3}L${-r * 1.3} 0Z`,
}
/** Its middle is at 0, 0. */
export const Outline = ({ sort }: { sort: Sort }) => <path d={SHAPE[sort](5.6)} />
export function Shape({ sort, className = 'size-4' }: { sort: Sort; className?: string }) {
  return <svg viewBox="-8 -8 16 16" className={`shrink-0 fill-current ${className}`} aria-hidden="true"><Outline sort={sort} /></svg>
}

/** The ring that is chosen lies here, so what is in reach has most of the room. */
const REACH = 0.7
/** Room around the outside for the four winds. */
const RIM = 20
/** How close a tap or a mouse has to come. */
const TOUCH = 30
const MOUSE = 20
const FACE = '"Sofia Sans Semi Condensed Variable", "Arial Narrow", sans-serif'

type Box = [x: number, y: number, w: number, h: number]
const clear = ([x, y, w, h]: Box, taken: Box[]) => taken.every(([a, b, c, d]) => x > a + c || x + w < a || y > b + d || y + h < b)

interface Dot {
  id: string
  name: string
  sort: Sort
  /** Straight up is north. */
  sin: number
  cos: number
  to: number
  shut: boolean
}

/**
 * Everything on the list around you: which way it is, and how many minutes. It is drawn on a canvas, because a few
 * hundred dots move at once while the time of day is dragged.
 */
export function Radar({ spots, minutes, shut, limit, look, chosen, label, onOpen, onPick }: {
  spots: Spot[]
  /** To each of them, in the same order. */
  minutes: number[]
  /** Those known to be closed by then. */
  shut: Set<string>
  limit: number
  /** Changes with the colours of the page. */
  look: string
  /** The one a finger tapped. A mouse marks its own. */
  chosen: string
  /** What it shows, for somebody who cannot see it. */
  label: string
  onOpen: (id: string) => void
  /** A finger chooses first, and opens from the line underneath. */
  onPick: (id: string) => void
}) {
  const box = useRef<HTMLCanvasElement>(null)
  const hot = useHot() || chosen
  // The farthest first, so the near ones are drawn on top of them.
  const dots = useMemo<Dot[]>(
    () => spots.map((s, i) => {
      const turn = (s.bearing * Math.PI) / 180
      return { id: s.place.ids[0], name: s.place.name, sort: sortOf(s.place), sin: Math.sin(turn), cos: Math.cos(turn), to: minutes[i], shut: shut.has(s.place.ids[0]) }
    }).sort((a, b) => b.to - a.to),
    [spots, minutes, shut],
  )
  /** Where each dot stands now, in minutes. They glide to where they should be. */
  const at = useRef(new Map<string, number>())
  const scale = useRef(limit)
  const now = useRef({ dots, limit, hot })
  now.current = { dots, limit, hot }
  const wake = useRef(() => {})

  useEffect(() => {
    const c = box.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    const page = getComputedStyle(c)
    const ink = (name: string) => page.getPropertyValue(`--c-${name}`).trim()
    const root = document.documentElement
    // A dark card of glass is nearer to the page than to the colour of a card.
    const under = root.hasAttribute('data-glass') && root.dataset.theme === 'dark' ? 'page' : 'bg'
    const paint = { food: ink('food'), cafe: ink('cafe'), activity: ink('activity'), date: ink('date'), ring: ink(under), rule: ink('press'), text: ink('ink'), soft: ink('muted'), key: ink('key'), me: ink('me') }
    const paths = new Map<string, Path2D>()
    const shape = (s: Sort, r: number) => {
      const k = `${s}${r}`
      if (!paths.has(k)) paths.set(k, new Path2D(SHAPE[s](r)))
      return paths.get(k)!
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let before = 0
    let size = 0
    let gone = false

    function draw(time: number) {
      frame = 0
      const { dots, limit, hot } = now.current
      const half = size / 2
      const R = half - RIM
      if (R < 40) return
      // The same speed on a screen that draws twice as often.
      const part = 1 - Math.exp(-Math.min(40, time - before || 16) / 70)
      before = time
      let moving = false
      const glide = (from: number | undefined, to: number) => {
        if (calm || from === undefined || Math.abs(to - from) < 0.05) return to
        moving = true
        return from + (to - from) * part
      }
      scale.current = glide(scale.current, limit)
      const most = scale.current / REACH
      const far = (min: number) => (Math.min(min, most) / most) * R
      const dpr = c!.width / size
      g!.setTransform(dpr, 0, 0, dpr, half * dpr, half * dpr)
      g!.clearRect(-half, -half, size, size)
      const ring = (r: number, colour: string, width: number) => {
        g!.strokeStyle = colour
        g!.lineWidth = width
        g!.beginPath()
        g!.arc(0, 0, r, 0, 7)
        g!.stroke()
      }
      const disc = (r: number, colour: string) => {
        g!.fillStyle = colour
        g!.beginPath()
        g!.arc(0, 0, r, 0, 7)
        g!.fill()
      }

      // The part in reach, and a ring for every few minutes.
      g!.globalAlpha = 0.07
      disc(far(limit), paint.key)
      g!.globalAlpha = 1
      const step = limit <= 10 ? 5 : limit <= 30 ? 10 : limit <= 45 ? 15 : 20
      for (let m = step; m <= most; m += step) if (m !== limit) ring(far(m), paint.rule, 1)
      ring(R, paint.rule, 1)
      ring(far(limit), paint.key, 2)

      const say = (words: string, x: number, y: number, colour: string, font: string) => {
        g!.font = font
        g!.lineJoin = 'round'
        g!.lineWidth = 4
        g!.strokeStyle = paint.ring
        g!.strokeText(words, x, y)
        g!.fillStyle = colour
        g!.fillText(words, x, y)
      }
      g!.textBaseline = 'middle'
      g!.textAlign = 'center'
      for (const [w, x, y] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]] as const) say(w, x * (R + 11), y * (R + 11), paint.soft, `700 13px ${FACE}`)

      for (const d of dots) {
        const m = glide(at.current.get(d.id), d.to)
        at.current.set(d.id, m)
        if (d.to > most && m >= most) {
          // Beyond the edge a short stroke says which way.
          g!.globalAlpha = 0.45
          g!.strokeStyle = paint[d.sort]
          g!.lineWidth = 2
          g!.beginPath()
          g!.moveTo(d.sin * (R - 6), -d.cos * (R - 6))
          g!.lineTo(d.sin * R, -d.cos * R)
          g!.stroke()
          continue
        }
        const near = d.to <= limit
        const path = shape(d.sort, near ? 5.5 : 4)
        g!.save()
        g!.translate(d.sin * far(m), -d.cos * far(m))
        g!.globalAlpha = near ? 1 : 0.4
        g!.lineJoin = 'round'
        g!.strokeStyle = paint.ring
        g!.lineWidth = 3.5
        g!.stroke(path)
        g!.fillStyle = d.shut ? paint.ring : paint[d.sort]
        g!.fill(path)
        if (d.shut) {
          g!.strokeStyle = paint[d.sort]
          g!.lineWidth = 1.75
          g!.stroke(path)
        }
        g!.restore()
      }
      g!.globalAlpha = 1

      // You, in the middle.
      disc(9, paint.ring)
      disc(6, paint.me)

      const mark = far(limit)
      say(`${limit} min`, 0, -mark, paint.key, `800 14px ${FACE}`)

      // Names for the nearest that have room, and for the one that is pointed at. Their places are chosen for where the dots
      // are going and not for where they are, or a name would jump from side to side on the way.
      const end = limit / REACH
      const spot = (d: Dot, m: number, over: number): [number, number] => { const r = (Math.min(m, over) / over) * R; return [d.sin * r, -d.cos * r] }
      const taken: Box[] = [[-14, -14, 28, 28], [-26, -REACH * R - 11, 52, 22], [-R - 20, -8, 18, 16], [R + 2, -8, 18, 16]]
      const stand = dots.filter((d) => d.to <= end).map((d) => spot(d, d.to, end))
      const lit = dots.find((d) => d.id === hot && d.to <= end)
      let names = size > 400 ? 7 : 4
      g!.textAlign = 'left'
      for (let i = lit ? dots.length : dots.length - 1; i >= 0 && names > 0; i--) {
        const d = i === dots.length ? lit! : dots[i]
        if (i < dots.length && (d === lit || d.to > limit)) continue
        const [x, y] = spot(d, d.to, end)
        const [nx, ny] = spot(d, at.current.get(d.id)!, most)
        if (d === lit) {
          g!.strokeStyle = paint.text
          g!.lineWidth = 2.5
          g!.beginPath()
          g!.arc(nx, ny, 11, 0, 7)
          g!.stroke()
        }
        const words = d.name.length > 20 ? `${d.name.slice(0, 18).trimEnd()}…` : d.name
        g!.font = `700 14px ${FACE}`
        const w = g!.measureText(words).width
        const gap = d === lit ? 16 : 10
        const sides: Box[] = [[x + gap, y - 8, w, 16], [x - gap - w, y - 8, w, 16], [x - w / 2, y - gap - 16, w, 16], [x - w / 2, y + gap, w, 16]]
        const hides = ([bx, by, bw, bh]: Box) => stand.filter(([sx, sy]) => sx > bx - 5 && sx < bx + bw + 5 && sy > by - 4 && sy < by + bh + 4).length
        const best = sides.filter((b) => b[0] > -half + 2 && b[0] + w < half - 2 && clear(b, taken)).map((b) => ({ b, n: hides(b) })).sort((p, q) => p.n - q.n)[0]
        // A name that would cover its neighbours is left out: the list has it.
        if (!best || (best.n > 1 && d !== lit)) continue
        say(words, best.b[0] + nx - x, best.b[1] + 8 + ny - y, paint.text, `700 14px ${FACE}`)
        taken.push(best.b)
        names--
      }
      if (moving) next()
    }
    const next = () => {
      if (!gone) frame ||= requestAnimationFrame(draw)
    }
    wake.current = next
    const fit = () => {
      const w = Math.round(c.clientWidth)
      if (!w || w === size) return
      size = w
      c.width = c.height = Math.round(w * Math.min(window.devicePixelRatio, 2))
      next()
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(c)
    void document.fonts?.load(`700 14px ${FACE}`).then(next, () => {})
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      watch.disconnect()
      wake.current = () => {}
    }
  }, [look])
  useEffect(() => wake.current(), [dots, limit, hot])
  // Nothing stays pointed at once this is gone.
  useEffect(() => () => setHot(''), [])

  /** The dot nearest to a finger or a mouse. */
  function find(e: { clientX: number; clientY: number }, reach: number): string {
    const b = box.current!.getBoundingClientRect()
    const half = b.width / 2
    const [px, py] = [e.clientX - b.left - half, e.clientY - b.top - half]
    const most = limit / REACH
    let best = { id: '', d: reach }
    for (const s of dots) {
      if (s.to > most) continue
      const r = (s.to / most) * (half - RIM)
      // Of two that are as close, the one in reach is meant.
      const d = Math.hypot(s.sin * r - px, -s.cos * r - py) + (s.to > limit ? 6 : 0)
      if (d < best.d) best = { id: s.id, d }
    }
    return best.id
  }
  const kind = useRef('mouse')
  return (
    <canvas
      ref={box}
      role="img"
      aria-label={label}
      className="block aspect-square w-full cursor-pointer select-none"
      onPointerDown={(e: PointerEvent) => { kind.current = e.pointerType }}
      onPointerMove={(e: PointerEvent) => e.pointerType === 'mouse' && setHot(find(e, MOUSE))}
      onPointerLeave={(e: PointerEvent) => e.pointerType === 'mouse' && setHot('')}
      onClick={(e: MouseEvent) => {
        if (kind.current !== 'mouse') return onPick(find(e, TOUCH))
        const id = find(e, MOUSE)
        if (id) onOpen(id)
      }}
    />
  )
}
