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
/** How many of the nearest are tried for a name. In a crowd none of them has room, and trying hundreds takes long. */
const TRIED = 40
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
    /** Each mark is drawn once and then stamped, because a few hundred of them move at the same time. */
    const stamps = new Map<string, HTMLCanvasElement>()
    const stamp = (sort: Sort, near: boolean, shut: boolean, dpr: number) => {
      const k = `${sort}${near}${shut}${dpr}`
      let made = stamps.get(k)
      if (made) return made
      made = document.createElement('canvas')
      made.width = made.height = Math.ceil(20 * dpr)
      const s = made.getContext('2d')!
      s.setTransform(dpr, 0, 0, dpr, made.width / 2, made.height / 2)
      const path = new Path2D(SHAPE[sort](near ? 5.5 : 4))
      s.lineJoin = 'round'
      s.strokeStyle = paint.ring
      s.lineWidth = 3.5
      s.stroke(path)
      s.fillStyle = shut ? paint.ring : paint[sort]
      s.fill(path)
      if (shut) {
        s.strokeStyle = paint[sort]
        s.lineWidth = 1.75
        s.stroke(path)
      }
      stamps.set(k, made)
      return made
    }
    const widths = new Map<string, number>()
    const NAMED = `700 14px ${FACE}`
    const widthOf = (words: string) => {
      let w = widths.get(words)
      if (w === undefined) {
        g.font = NAMED
        widths.set(words, (w = g.measureText(words).width))
      }
      return w
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let before = 0
    let size = 0
    let gone = false

    interface Name { d: Dot; words: string; dx: number; dy: number }
    let named: { dots: Dot[]; limit: number; lit: Dot | undefined; names: Name[] } | null = null
    /**
     * Names for the nearest that have room, and for the one that is pointed at. Their places are chosen for where the dots
     * are going and not for where they are, so it is done once, and no name jumps from side to side on the way.
     */
    function nameThem(dots: Dot[], limit: number, lit: Dot | undefined, R: number): Name[] {
      const half = size / 2
      const end = limit / REACH
      const inside = dots.filter((d) => d.to <= end)
      const spot = (d: Dot): [number, number] => { const r = (d.to / end) * R; return [d.sin * r, -d.cos * r] }
      const stand = inside.map(spot)
      const taken: Box[] = [[-14, -14, 28, 28], [-26, -REACH * R - 11, 52, 22], [-R - 20, -10, 22, 20], [R - 2, -10, 22, 20], [-10, -R - 20, 20, 20], [-10, R, 20, 20]]
      // The nearest come last, because they are drawn on top.
      const wanted = inside.filter((d) => d !== lit && d.to <= limit).slice(-TRIED).reverse()
      const out: Name[] = []
      const most = size > 400 ? 7 : 4
      for (const d of lit ? [lit, ...wanted] : wanted) {
        if (out.length >= most) break
        const [x, y] = spot(d)
        const words = d.name.length > 20 ? `${d.name.slice(0, 18).trimEnd()}…` : d.name
        const w = widthOf(words)
        const gap = d === lit ? 16 : 10
        const sides: Box[] = [[x + gap, y - 8, w, 16], [x - gap - w, y - 8, w, 16], [x - w / 2, y - gap - 16, w, 16], [x - w / 2, y + gap, w, 16]]
        // A name that would cover its neighbours is left out: the list has it. The one that is pointed at always has its name.
        let [best, least] = [null as Box | null, d === lit ? Infinity : 1]
        for (const b of sides) {
          if (b[0] <= -half + 2 || b[0] + w >= half - 2 || !clear(b, taken)) continue
          let n = 0
          for (const [sx, sy] of stand) if (sx > b[0] - 8 && sx < b[0] + w + 8 && sy > b[1] - 6 && sy < b[1] + 22 && ++n >= least) break
          if (n < least) [best, least] = [b, n]
          if (!n) break
        }
        if (!best) continue
        out.push({ d, words, dx: best[0] - x, dy: best[1] + 8 - y })
        taken.push(best)
      }
      return out
    }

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
        const mark = stamp(d.sort, near, d.shut, dpr)
        const wide = mark.width / dpr
        g!.globalAlpha = near ? 1 : 0.4
        g!.drawImage(mark, d.sin * far(m) - wide / 2, -d.cos * far(m) - wide / 2, wide, wide)
      }
      g!.globalAlpha = 1

      // You, in the middle.
      disc(9, paint.ring)
      disc(6, paint.me)

      const mark = far(limit)
      say(`${limit} min`, 0, -mark, paint.key, `800 14px ${FACE}`)

      const lit = dots.find((d) => d.id === hot && d.to <= limit / REACH)
      const stands = (d: Dot): [number, number] => { const r = far(at.current.get(d.id)!); return [d.sin * r, -d.cos * r] }
      if (lit) {
        const [x, y] = stands(lit)
        g!.strokeStyle = paint.text
        g!.lineWidth = 2.5
        g!.beginPath()
        g!.arc(x, y, 11, 0, 7)
        g!.stroke()
      }
      if (named?.dots !== dots || named.limit !== limit || named.lit !== lit) named = { dots, limit, lit, names: nameThem(dots, limit, lit, R) }
      g!.textAlign = 'left'
      for (const { d, words, dx, dy } of named.names) {
        const [x, y] = stands(d)
        say(words, x + dx, y + dy, paint.text, NAMED)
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
      named = null
      c.width = c.height = Math.round(w * Math.min(window.devicePixelRatio, 2))
      next()
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(c)
    void document.fonts?.load(NAMED).then(() => {
      widths.clear()
      named = null
      next()
    }, () => {})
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
