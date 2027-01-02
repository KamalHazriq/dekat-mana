import { ExternalLink, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type { Find, Topic } from '../data/finds'
import type { Around, useTrending } from '../hooks/useTrending'
import { distance, formatDistance, type Point } from '../lib/geo'
import type { Place } from '../lib/places'
import { dayKey, sayDay } from '../lib/visits'
import { Deck } from './Deck'
import { DeckCard } from './DeckCard'
import { FindRow } from './FindRow'
import type { Away } from './PlaceCard'
import { Band, Button, heading, Sheet } from './ui'

const WORDS: Record<Topic, string> = { food: 'makan viral', cafe: 'cafe viral', activity: 'things to do', date: 'date ideas' }

/** What there is to say when nothing is listed around. */
const NONE: Record<Topic, string> = { food: 'No places to eat', cafe: 'No cafes', activity: 'Nothing to do', date: 'Nothing for a date' }

/** The shape of lines that are on their way. */
const Coming = () => [0, 1, 2].map((i) => <div key={i} className="flex gap-3 px-5 py-4" aria-hidden="true"><div className="waiting h-12 w-12 rounded-thumb" /><div className="flex-1 space-y-2"><div className="waiting h-5 rounded-ui" /><div className="waiting h-4 w-2/3 rounded-ui" /></div></div>)

/** With more areas than this the row has only the nearest ones, and the rest is one tap further. */
const ALL = 4
const NEAREST = 2

/** Here, and the other parts of the country that have a list. One tap there, and one back. */
function Where({ trend, from }: { trend: ReturnType<typeof useTrending>; from: Point | null }) {
  const [more, setMore] = useState(false)
  const all = trend.elsewhere
  if (!all.length) return null
  const now = trend.there
  const near = all.length > ALL ? all.slice(0, NEAREST) : all
  // One that was chosen further away has a place in the row, in front.
  const row = now && !near.includes(now) ? [now, ...near.slice(0, -1)] : near
  const look = (on: boolean) => `min-h-11 shrink-0 rounded-full px-3.5 font-bold ${on ? 'bg-ink text-bg' : 'bg-panel hover:bg-press active:bg-press'}`
  return (
    <>
      <div role="group" aria-label="Where" className="flex gap-1.5 px-3 pt-2.5">
        {/* Long names can be pushed along. More stands still, or it would be off the screen with them. */}
        <div className="no-bar flex min-w-0 gap-1.5 overflow-x-auto rounded-full">
        <button type="button" aria-pressed={!now} onClick={() => trend.go('')} className={look(!now)}>Here</button>
        {row.map((e) => <button key={e.name} type="button" aria-pressed={now === e} onClick={() => trend.go(e.name)} className={look(now === e)}>{e.name}</button>)}
        </div>
        {all.length > row.length && <button type="button" aria-haspopup="dialog" onClick={() => setMore(true)} className={look(false)}>More</button>}
      </div>
      {more && (
        <Sheet title="Look at another area" onClose={() => setMore(false)}>
          <ul className="divide-y divide-rule">
            {all.map((e) => (
              <li key={e.name} className="@container">
                <button
                  type="button" aria-pressed={now === e} onClick={() => { trend.go(e.name); setMore(false) }}
                  className="flex min-h-12 w-full items-center justify-between gap-4 text-left @max-[15rem]:flex-wrap @max-[15rem]:gap-y-0 @max-[15rem]:py-2 active:bg-press"
                >
                  <span className={now === e ? 'font-bold' : ''}>{e.name}</span>
                  {from && <span className="tnum text-muted">{formatDistance(distance(from, e.middle))}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  )
}

/**
 * Places people are talking about, and below them what else there is around. The newest look is kept on the phone, and a new one is
 * made only when asked. Away from every list there are only the places around, and the page never says that anybody talks about those.
 */
export function Discover({ topic, trend, finds, around, others, gone, area, nearWhat, place, connected, guest, awayOf, from, savedAs, onOpen, onSave, onConnect, onArea, onRetry }: {
  topic: Topic
  trend: ReturnType<typeof useTrending>
  finds: Find[]
  around: Around
  /** What is around and was not passed on, in the order it is shown. */
  others: Find[]
  /** What was passed on. */
  gone: Find[]
  /** What the town is called, or the area that is being looked at. '' when nobody knows. */
  area: string
  /** What the places around are near to: "you", or the name of an area. */
  nearWhat: string
  /** Whether it is known where they are. */
  place: 'known' | 'finding' | 'unknown'
  connected: boolean
  /** On a friend's list, the search is theirs to turn on. */
  guest: boolean
  awayOf: (f: Find) => Away | null
  /** Where they are. */
  from: Point | null
  savedAs: (f: Find) => Place | undefined
  onOpen: (f: Find) => void
  onSave: (f: Find) => void
  onConnect: () => void
  onArea: () => void
  /** Asks the phone again. Missing where there is no location to ask for. */
  onRetry?: () => void
}) {
  const { look, mine, worth } = trend.shelf[topic]
  const fresh = finds.filter((f) => !f.before && !worth.has(f.ids[0]))
  const before = finds.filter((f) => f.before)
  const sights = finds.filter((f) => worth.has(f.ids[0]))
  const busy = trend.busy.includes(topic)
  const problem = trend.problem[topic]
  const moved = mine && look !== undefined && area !== '' && look.area !== area
  const row = (f: Find) => <FindRow key={f.ids[0]} find={f} away={awayOf(f)} saved={Boolean(savedAs(f))} onOpen={() => onOpen(f)} onSave={() => onSave(f)} />

  return (
    <>
      <Where trend={trend} from={from} />
      {place === 'finding' && !trend.there && (
        <>
          <p role="status" className="px-5 pt-5 pb-1 text-muted">What is around you shows here as soon as your phone knows where you are.</p>
          <Coming />
        </>
      )}
      {place === 'unknown' && !trend.there && (
        <div className="card mx-2 mt-2 px-4 pt-3.5 pb-4">
          <p className="text-[1.25rem] leading-tight font-extrabold">See what is around you</p>
          <p className="mt-1 text-muted">{onRetry ? 'Turn on location, or choose an area.' : 'Choose the area you are in.'}</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Button className="!bg-ink !text-bg" onClick={onArea}>Choose an area</Button>
            {onRetry && <Button onClick={onRetry}>Try again</Button>}
          </div>
        </div>
      )}
      {busy ? (
        <div role="status" className="card mx-2 mt-2 px-4 py-4">
          <p className="text-[1.25rem] leading-tight font-extrabold">Claude Haiku is searching the web</p>
          <p className="mt-1 text-muted">It reads food guides, news and posts{area && ` about ${area}`}. This takes a minute or two. You can close the app and come back.</p>
          <div className="waiting mt-3 h-1.5 rounded-full" />
        </div>
      ) : trend.search === 'on' && !trend.there && place === 'known' ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 card mx-2 mt-2 py-1.5 pr-2 pl-4">
          <p className="min-w-0 flex-1 basis-40 py-1.5 text-[1rem] leading-snug">
            {problem ?? (moved ? `You are near ${area} now.` : look && mine ? `Claude Haiku looked ${sayDay(dayKey(new Date(look.at)))}.` : 'See what people are talking about now.')}
          </p>
          <Button look="quiet" className="shrink-0" onClick={() => (area ? void trend.look(topic, area, mine && !moved) : onArea())}>{!area ? 'Choose an area' : problem ? 'Try again' : mine && !moved ? 'Look again' : `Look near ${area.length > 14 ? 'here' : area}`}</Button>
        </div>
      ) : null}

      {[fresh, before, sights].map((list, i) => list.length > 0 && (
        <section key={i}>
          {(i > 0 || before.length > 0) && <Band label={['New', 'Found before', 'Worth a trip'][i]} count={list.length} />}
          <ul className="card mx-2 mt-2 overflow-clip">
            {list.map(row)}
          </ul>
        </section>
      ))}
      {!finds.length && !busy && look && <p className="px-5 pt-5 pb-3 text-muted">{gone.length ? 'You have been through all of these.' : 'Nothing here yet.'}</p>}
      {busy && !finds.length && !others.length && <Coming />}

      {(trend.there ? !look || look.sights : place === 'known') && (
        <section>
          {around.state === 'loading' && !others.length ? (
            <>
              <p role="status" className="px-5 pt-5 pb-1 text-muted">Looking around {nearWhat}…</p>
              {!busy && <Coming />}
            </>
          ) : around.state === 'no signal' ? (
            <div role="status" className="card mx-2 mt-2 flex flex-wrap items-center justify-between gap-x-3 py-1.5 pr-2 pl-4">
              <p className="min-w-0 flex-1 basis-40 py-1.5 leading-snug">There is no signal to fetch what is around {nearWhat}.</p>
              <Button look="quiet" className="shrink-0" onClick={around.again}>Try again</Button>
            </div>
          ) : others.length > 0 ? (
            <>
              <Band label={`Near ${nearWhat}`} count={others.length} />
              <p className="px-5 pb-0.5 text-[0.9375rem] leading-snug text-muted">{trend.there ? 'Places around its middle on the map.' : 'The nearest places on the map.'} Nobody has picked them.</p>
              <ul className="card mx-2 mt-2 overflow-clip">{others.map(row)}</ul>
            </>
          ) : around.finds.length === 0 ? (
            <p className="px-5 pt-5 pb-3 text-muted">{NONE[topic]} that we know of within 25 km of {nearWhat}.</p>
          ) : !look && gone.length > 0 && <p className="px-5 pt-5 pb-3 text-muted">You have been through all of these.</p>}
        </section>
      )}

      {gone.length > 0 && (
        <Button look="quiet" className="ml-1" onClick={() => trend.unpass(gone.map((f) => f.ids[0]))}>
          <RotateCcw className="size-4.5" aria-hidden="true" /> Bring back the {gone.length === 1 ? 'one' : gone.length} you passed on
        </Button>
      )}
      <a
        href={`https://www.tiktok.com/search?${new URLSearchParams({ q: `${WORDS[topic]} ${area}`.trim() })}`} target="_blank" rel="noopener noreferrer"
        className="card mx-2 mt-2 flex min-h-15 items-center gap-3.5 px-4 py-3 active:opacity-70"
      >
        <ExternalLink className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <span className="leading-snug"><b>See “{`${WORDS[topic]} ${area}`.trim()}” on TikTok</b><span className="block text-[0.9375rem] text-muted">Copy a link there, then tap Add</span></span>
      </a>
      {trend.search !== 'on' && !guest && (
        <section className="card mx-2 mt-2 px-4 pt-4 pb-5">
          <h2 className={heading}>Get a fresh list whenever you like</h2>
          <TurnOn connected={connected} onConnect={onConnect} />
        </section>
      )}
    </>
  )
}

/** What the search does, what it costs, and the steps that turn it on. */
export function TurnOn({ connected, onConnect }: { connected: boolean; onConnect?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <p className="mt-1 text-muted">Claude Haiku can search the web for what is trending where you are. You need your own key, and each look costs about 5 US cents.</p>
      {!connected ? (
        onConnect ? <Button className="mt-3 w-full" onClick={onConnect}>Connect my Google Sheet first</Button> : <p className="mt-1.5">Connect your Google Sheet first.</p>
      ) : open ? (
        <ol className="mt-3 list-decimal space-y-2 pl-5 leading-snug">
          <li>Go to <a className="font-bold underline underline-offset-4" href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">platform.claude.com</a>, add a little credit, and create a key.</li>
          <li>In your Google Sheet on a computer, open the menu Dekat, then Find trending places.</li>
          <li>Paste the key there. Then come back here.</li>
        </ol>
      ) : (
        <Button className="mt-3 w-full" onClick={() => setOpen(true)}>Show me how</Button>
      )}
    </>
  )
}

/** The same finds as cards, for going through them with a thumb. */
export function SwipeSheet({ finds, noun, awayOf, onSave, onPass, onClose }: {
  finds: Find[]
  noun: string
  awayOf: (f: Find) => Away | null
  onSave: (f: Find) => void
  onPass: (f: Find) => void
  onClose: () => void
}) {
  // Dealt once, so saving one does not move the rest.
  const [pile, setPile] = useState(finds)
  const [saved, setSaved] = useState(0)
  return (
    <Sheet tall title={pile.length ? `${pile.length} ${pile.length === 1 ? 'card' : 'cards'} to go` : 'All done'} onClose={onClose}>
      <div className="flex flex-col">
        <Deck
          items={pile}
          keyOf={(f) => f.ids[0]}
          nameOf={(f) => f.name}
          left="Not for me"
          right="Save"
          draw={(f) => <DeckCard place={f} away={awayOf(f)} />}
          onChoose={(f, side) => {
            setPile((p) => p.slice(1))
            if (side === 'right') {
              setSaved((n) => n + 1)
              onSave(f)
            } else onPass(f)
          }}
          empty={
            <div className="max-w-72 text-center">
              <p className="text-[1.5rem] leading-tight font-extrabold">{saved ? `You saved ${saved} ${saved === 1 ? 'place' : 'places'}` : 'Nothing saved this time'}</p>
              <p className="mt-1.5 text-muted">{saved ? 'They are on your list now, nearest first.' : `You have seen all the ${noun}.`}</p>
              <Button className="mt-4 w-full !bg-ink !text-bg" onClick={onClose}>Done</Button>
            </div>
          }
        />
      </div>
    </Sheet>
  )
}
