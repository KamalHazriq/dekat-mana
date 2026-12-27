import { ExternalLink, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type { Find, Topic } from '../data/finds'
import type { useTrending } from '../hooks/useTrending'
import type { Place } from '../lib/places'
import { dayKey, sayDay } from '../lib/visits'
import { Deck } from './Deck'
import { DeckCard } from './DeckCard'
import { FindRow } from './FindRow'
import type { Away } from './PlaceCard'
import { Band, Button, heading, Sheet } from './ui'

const WORDS: Record<Topic, string> = { food: 'makan viral', cafe: 'cafe viral', activity: 'things to do', date: 'date ideas' }

/** Places people are talking about. The newest look is kept on the phone, and a new one is made only when asked. */
export function Discover({ topic, trend, finds, area, connected, guest, awayOf, savedAs, onOpen, onSave, onConnect }: {
  topic: Topic
  trend: ReturnType<typeof useTrending>
  finds: Find[]
  area: string
  connected: boolean
  /** On a friend's list, the search is theirs to turn on. */
  guest: boolean
  awayOf: (f: Find) => Away | null
  savedAs: (f: Find) => Place | undefined
  onOpen: (f: Find) => void
  onSave: (f: Find) => void
  onConnect: () => void
}) {
  const { look, mine } = trend.shelf[topic]
  const fresh = finds.filter((f) => !f.before)
  const before = finds.filter((f) => f.before)
  const busy = trend.busy.includes(topic)
  const problem = trend.problem[topic]
  const gone = trend.shelf[topic].finds.filter((f) => trend.passed.includes(f.ids[0]))
  const moved = mine && look !== undefined && look.area !== area

  return (
    <>
      {busy ? (
        <div role="status" className="border-b border-rule px-5 py-4">
          <p className="text-[1.25rem] leading-tight font-extrabold">Claude Haiku is searching the web</p>
          <p className="mt-1 text-muted">It reads food guides, news and posts about {area}. This takes a minute or two. You can close the app and come back.</p>
          <div className="waiting mt-3 h-1.5 rounded-full" />
        </div>
      ) : trend.search === 'on' ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-rule bg-panel py-1.5 pr-2 pl-5">
          <p className="min-w-0 flex-1 basis-40 py-1.5 text-[1rem] leading-snug">
            {problem ?? (moved ? `You are near ${area} now.` : look && mine ? `Claude Haiku looked ${sayDay(dayKey(new Date(look.at)))}.` : 'See what people are talking about now.')}
          </p>
          <Button look="quiet" className="shrink-0" onClick={() => void trend.look(topic, area, mine && !moved)}>{problem ? 'Try again' : mine && !moved ? 'Look again' : `Look near ${area.length > 14 ? 'here' : area}`}</Button>
        </div>
      ) : null}

      {[fresh, before].map((list, i) => list.length > 0 && (
        <section key={i}>
          {before.length > 0 && <Band label={i ? 'Found before' : 'New'} count={list.length} />}
          <ul>
            {list.map((f) => (
              <FindRow key={f.ids[0]} find={f} away={awayOf(f)} saved={Boolean(savedAs(f))} onOpen={() => onOpen(f)} onSave={() => onSave(f)} />
            ))}
          </ul>
        </section>
      ))}
      {!finds.length && !busy && look && <p className="px-5 py-6 text-muted">{gone.length ? 'You have been through all of these.' : 'Nothing here yet.'}</p>}
      {busy && !finds.length && [0, 1, 2].map((i) => <div key={i} className="flex gap-3 px-5 py-4" aria-hidden="true"><div className="waiting h-12 w-12 rounded-thumb" /><div className="flex-1 space-y-2"><div className="waiting h-5 rounded-ui" /><div className="waiting h-4 w-2/3 rounded-ui" /></div></div>)}

      {gone.length > 0 && (
        <Button look="quiet" className="ml-1" onClick={() => trend.unpass(gone.map((f) => f.ids[0]))}>
          <RotateCcw className="size-4.5" aria-hidden="true" /> Bring back the {gone.length === 1 ? 'one' : gone.length} you passed on
        </Button>
      )}
      <a
        href={`https://www.tiktok.com/search?${new URLSearchParams({ q: `${WORDS[topic]} ${area}` })}`} target="_blank" rel="noopener noreferrer"
        className="flex min-h-15 items-center gap-3.5 border-t border-rule px-5 py-3 hover:bg-panel active:bg-panel"
      >
        <ExternalLink className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <span className="leading-snug"><b>See “{WORDS[topic]} {area}” on TikTok</b><span className="block text-[0.9375rem] text-muted">Copy a link there, then tap Add</span></span>
      </a>
      {trend.search !== 'on' && !guest && (
        <section className="border-t border-rule bg-panel px-5 pt-4 pb-5 [&_button]:!bg-ink [&_button]:!text-bg">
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
