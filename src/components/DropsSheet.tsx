import { Bookmark, Check, ExternalLink, MapPin, Play, SquarePlay, Trash2 } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Point } from '../lib/geo'
import { SITE, type Site } from '../lib/links'
import { sayDay } from '../lib/visits'
import type { Candidate, Drop } from '../data/backend'
import type { Filled } from '../data/autofill'
import { farOf, PickList, whereOf } from './PickList'
import { Button, heading, RoundButton, Sheet } from './ui'

/** A shared link that needs a person. */
export interface Asking {
  drop: Drop
  site: Site
  /** What was read. Null when the post could not be read, and then only a name typed by hand helps. */
  filled: Filled | null
  /** How the post begins, so that whoever shared it knows which one it was. */
  about?: string
  /** Its cover picture, when there is one. */
  cover?: string
}

/** A shared link that went on the list by itself. */
export interface Settled {
  drop: Drop
  /** The place it became, or the one that was on the list already. */
  id: string
  name: string
  area: string
  /** It was on the list before, so nothing was added. */
  before: boolean
}

export interface Pick {
  name: string
  spot: Candidate | null
}

/** A line on this sheet. It keeps its place and its height until the sheet closes, whatever becomes of it. */
type Line = { key: string; late: boolean } & ({ ask: Asking } | { done: Settled })

const keyOf = (s: Settled) => `${s.drop.id}|${s.id}`
const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`

/** Links shared from other apps: what became of them, and what is still to be picked. */
export function DropsSheet({ reading, asking, settled, near, onAdd, onType, onSkip, onUndo, onOpen, onClose }: {
  /** How many are still being read. */
  reading: number
  asking: Asking[]
  settled: Settled[]
  near: Point | null
  /** Puts one place, or several of one post, on the list. */
  onAdd: (a: Asking, picks: Pick[]) => void
  /** Opens the form with this link, to type the name. */
  onType: (a: Asking) => void
  /** Throws the link away. */
  onSkip: (a: Asking) => void
  onUndo: (s: Settled) => void
  onOpen: (id: string) => void
  onClose: () => void
}) {
  // Nothing may move under a finger, so a line that is dealt with stays, and what is read meanwhile comes after the last one.
  const [lines, setLines] = useState<Line[]>([])
  const [opened, setOpened] = useState(false)
  const known = new Set(lines.map((l) => l.key))
  const asked = new Set([...lines.flatMap((l) => ('ask' in l ? [l.ask.drop.id] : [])), ...asking.map((a) => a.drop.id)])
  const fresh: Line[] = [
    ...asking.filter((a) => !known.has(a.drop.id)).map((ask) => ({ key: ask.drop.id, late: opened, ask })),
    // What was picked here says so in its own line.
    ...settled.filter((s) => !known.has(keyOf(s)) && !asked.has(s.drop.id)).map((done) => ({ key: keyOf(done), late: opened, done })),
  ]
  if (fresh.length || !opened) {
    setLines([...lines, ...fresh])
    setOpened(true)
  }

  /** What was picked in a line, or that it was thrown away. */
  const [said, setSaid] = useState<ReadonlyMap<string, string>>(new Map())
  /** Lines whose places were taken off again. One link's only place is asked about anew then, in the same line. */
  const [undone, setUndone] = useState<ReadonlySet<string>>(new Set())
  const say = (key: string, text: string | null) =>
    setSaid((old) => {
      const next = new Map(old)
      if (text === null) next.delete(key)
      else next.set(key, text)
      return next
    })
  // A link is thrown away when the sheet closes. Until then it can be taken back.
  const bin = useRef(new Map<string, Asking>())
  const skip = useRef(onSkip)
  skip.current = onSkip
  useEffect(() => {
    const thrown = bin.current
    return () => {
      for (const a of thrown.values()) skip.current(a)
      thrown.clear()
    }
  }, [])

  // While links are being read the sheet has its full height from the start, because it stands on the foot of the screen and would push its lines up as it grows.
  const [tall] = useState(reading > 0)
  const waiting = new Set(asking.map((a) => a.drop.id))
  const draw = (l: Line) => {
    if ('done' in l) return <SettledLine key={l.key} item={settled.find((s) => keyOf(s) === l.key) ?? l.done} gone={said.has(l.key)} onOpen={onOpen} onUndo={(s) => { say(l.key, ''); onUndo(s) }} />
    const ask = asking.find((a) => a.drop.id === l.key) ?? l.ask
    const made = settled.filter((s) => s.drop.id === l.key)
    return (
      <AskLine
        key={l.key} ask={ask} near={near} said={said.get(l.key) ?? (waiting.has(l.key) ? null : undone.has(l.key) ? 'Taken off your list again' : 'This one is dealt with')}
        onAdd={(picks) => { say(l.key, picks.length === 1 ? `${picks[0].name} is on your list` : `${places(picks.length)} are on your list`); onAdd(ask, picks) }}
        onType={() => onType(ask)}
        onSkip={() => { bin.current.set(l.key, ask); say(l.key, 'Thrown away') }}
        onBack={bin.current.has(l.key) ? () => { bin.current.delete(l.key); say(l.key, null) } : made.length ? () => { say(l.key, null); setUndone(new Set([...undone, l.key])); made.forEach(onUndo) } : undefined}
      />
    )
  }
  const group = (title: string, of: Line[]) => of.length > 0 && (
    <section className="mb-7 last:mb-2">
      <h3 className={`mb-2 ${heading}`}>{title}</h3>
      <ul className="@container divide-y divide-rule border-y border-rule">{of.map(draw)}</ul>
    </section>
  )
  const now = lines.filter((l) => !l.late)
  return (
    <Sheet title="From your links" onClose={onClose}>
      <div className={tall ? 'drops-tall' : undefined}>
        {group('These need you', now.filter((l) => 'ask' in l))}
        {group('Done for you', now.filter((l) => 'done' in l))}
        {group('Just read', lines.filter((l) => l.late))}
        <p role="status" className="text-muted empty:hidden">{reading > 0 ? `Still reading ${reading} ${reading === 1 ? 'link' : 'links'}` : !lines.length && 'Nothing is waiting here.'}</p>
      </div>
    </Sheet>
  )
}

const ICON: Record<Site, typeof Play> = { tiktok: Play, youtube: SquarePlay, instagram: SquarePlay, maps: MapPin }

/** Its cover, by which someone knows which post it was. Without one, a quiet drawing. */
function Cover({ ask }: { ask: Asking }) {
  const [broken, setBroken] = useState('')
  const Icon = ICON[ask.site]
  const box = 'h-20 w-15 shrink-0 rounded-thumb bg-panel'
  return ask.cover && ask.cover !== broken
    ? <img src={ask.cover} alt="" referrerPolicy="no-referrer" onError={() => setBroken(ask.cover!)} className={`${box} object-cover`} />
    : <span aria-hidden="true" className={`${box} grid place-items-center text-muted`}><Icon className="size-6" /></span>
}

/** One link with its question. Once answered, what became of it stands in the same room. */
function AskLine({ ask, near, said, onAdd, onType, onSkip, onBack }: {
  ask: Asking
  near: Point | null
  /** What became of it. Null while it waits. */
  said: string | null
  onAdd: (picks: Pick[]) => void
  onType: () => void
  onSkip: () => void
  onBack?: () => void
}) {
  const line = useRef<HTMLLIElement>(null)
  const answer = useRef<HTMLParagraphElement>(null)
  const [room, setRoom] = useState<number>()
  const { filled, site, drop } = ask
  const several = filled?.several ?? []
  const [chosen, setChosen] = useState<ReadonlySet<number>>(() => new Set(several.keys()))
  const options: Pick[] = filled?.name ? [{ name: filled.name, spot: filled.spot }, ...filled.others.filter((o) => o.name !== filled.name)] : []
  const day = sayDay(drop.at)
  // Its height is taken while the question is still there. The button that was pressed is gone afterwards, so whoever uses keys goes on from the answer.
  const hold = (then: () => void) => () => {
    setRoom(line.current?.getBoundingClientRect().height)
    then()
  }
  const was = useRef(said)
  useLayoutEffect(() => {
    if (said !== null && was.current === null) answer.current?.focus({ preventScroll: true })
    was.current = said
  }, [said])

  let body: ReactNode
  if (said !== null) {
    body = (
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4">
        <p ref={answer} tabIndex={-1} className="flex min-h-12 min-w-0 items-center gap-2 font-bold outline-none [overflow-wrap:anywhere]"><Check className="size-5 shrink-0" strokeWidth={3} aria-hidden="true" /><span>{said}</span></p>
        {onBack && <Button look="quiet" className="-ml-4" onClick={onBack}>Undo</Button>}
      </div>
    )
  } else if (several.length > 0) {
    const picks = several.filter((_, i) => chosen.has(i))
    body = (
      <>
        <p className="mt-2.5 mb-2 leading-snug">This post names {places(several.length)}. Untick any you do not want.</p>
        <PickList options={several} chosen={chosen} onChange={setChosen} near={near} />
        <Button className="tnum mt-3 w-full !bg-ink !text-bg disabled:!bg-panel disabled:!text-muted" disabled={!picks.length} onClick={hold(() => onAdd(picks))}>{picks.length ? `Save ${places(picks.length)}` : 'Tick a place to save it'}</Button>
      </>
    )
  } else if (options.length > 0) {
    body = (
      <>
        <ul className="mt-3 divide-y divide-rule overflow-hidden rounded-ui border-2 border-rule">
          {options.map((o, i) => (
            <li key={i}>
              <button type="button" onClick={hold(() => onAdd([o]))} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left @max-[12rem]:px-2 hover:bg-panel active:bg-press">
                <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
                  <span className="sr-only">Save </span><span className="block font-bold">{o.name}</span>
                  <span className="tnum block text-[0.9375rem] text-muted">{[whereOf(o), farOf(o, near)].filter(Boolean).join(', ')}</span>
                </span>
                <Bookmark className="size-5.5 shrink-0 @max-[12rem]:hidden" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        <Button look="quiet" className="-ml-4" onClick={onType}>{options.length > 1 ? 'None of these' : 'Another place'}</Button>
      </>
    )
  } else {
    body = (
      <>
        <p className="mt-2.5 leading-snug">{site === 'instagram' ? 'Instagram does not let other apps read its posts.' : filled ? 'It does not say which place it is.' : `${SITE[site]} did not say what this is.`}</p>
        <Button className="mt-2.5 w-full !bg-ink !text-bg" onClick={onType}>Type the name</Button>
      </>
    )
  }
  return (
    <li ref={line} style={said !== null ? { minHeight: room } : undefined} className="py-4" aria-label={`${SITE[site]} link sent ${day}`}>
      <div className="flex items-center gap-3 @max-[12rem]:flex-wrap @max-[12rem]:justify-between">
        <Cover ask={ask} />
        <div className="min-w-0 flex-1 leading-snug @max-[12rem]:order-last @max-[12rem]:basis-full">
          <a href={drop.link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 font-bold underline decoration-current/35 decoration-2 underline-offset-4 active:opacity-60">
            <span><span className="sr-only">Open it in </span>{SITE[site]}</span><ExternalLink className="size-4.5 shrink-0" aria-hidden="true" />
          </a>
          {day && <span className="block text-[0.9375rem] text-muted">Sent {day}</span>}
        </div>
        {said === null && <RoundButton label={`Throw away this ${SITE[site]} link`} onClick={hold(onSkip)} className="self-start text-muted hover:bg-panel active:bg-press"><Trash2 className="size-5" /></RoundButton>}
      </div>
      {ask.about && <p className="mt-2.5 line-clamp-2 leading-snug [overflow-wrap:anywhere]">“{ask.about}”</p>}
      {body}
    </li>
  )
}

/** A link that needed nobody. */
function SettledLine({ item, gone, onOpen, onUndo }: { item: Settled; gone: boolean; onOpen: (id: string) => void; onUndo: (s: Settled) => void }) {
  const about = gone ? (item.before ? 'Asked again below' : 'Taken off your list. Asked again below') : [item.before ? 'Already on your list' : 'Added', item.area].filter(Boolean).join(', ')
  const words = <><span className="block font-bold">{item.name}</span><span className="block text-[0.9375rem] text-muted">{about}</span></>
  return (
    <li className="flex items-center gap-x-2 @max-[12rem]:flex-wrap">
      {gone
        ? <p role="status" className="flex min-h-14 min-w-0 flex-1 flex-col justify-center py-2 leading-snug [overflow-wrap:anywhere] @max-[12rem]:basis-full">{words}</p>
        : <button type="button" onClick={() => onOpen(item.id)} className="min-h-14 min-w-0 flex-1 py-2 text-left leading-snug [overflow-wrap:anywhere] active:opacity-70 @max-[12rem]:basis-full">{words}</button>}
      {/* It keeps its room, so that no name wraps anew. */}
      <Button look="quiet" className={`-mr-4 shrink-0 @max-[12rem]:mr-0 @max-[12rem]:-ml-4 ${gone ? 'invisible' : ''}`} aria-label={item.before ? `Not ${item.name}` : `Undo ${item.name}`} onClick={() => onUndo(item)}>{item.before ? 'Not this' : 'Undo'}</Button>
    </li>
  )
}
