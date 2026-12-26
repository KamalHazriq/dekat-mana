import { Navigation, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { load, save } from '../lib/device'
import { directionsUrl, wazeUrl } from '../lib/maps'
import { hasLocation, type Place } from '../lib/places'
import { appeal, shuffled } from '../lib/pick'
import { dayKey } from '../lib/visits'
import { Deck } from './Deck'
import { DeckCard } from './DeckCard'
import type { Away } from './PlaceCard'
import { Button, Choice, LinkButton, Sheet } from './ui'

export interface Option {
  place: Place
  away: Away
  minutes: number
}

type Reach = '10' | '20' | '40' | 'any'
const REACH: { value: Reach; label: string }[] = [
  { value: '10', label: '10 min' },
  { value: '20', label: '20 min' },
  { value: '40', label: '40 min' },
  { value: 'any', label: 'Any' },
]
const TITLE: Record<string, string> = { food: 'Where to eat?', cafe: 'Which cafe?', activity: 'What to do?', date: 'Where for a date?' }

/** "Not today" is remembered until midnight, so closing and opening again does not start over. */
const today = () => load<{ day: string; ids: string[] }>('notToday', { day: '', ids: [] })

/** For when nobody can decide: one place at a time from the list, until one is right. */
export function DecideSheet({ options, kind, onOpen, onPlan, onClose }: {
  options: Option[]
  kind: string
  onOpen: (p: Place) => void
  onPlan: (p: Place) => void
  onClose: () => void
}) {
  // The pile is dealt once: driving times that arrive later must not reshuffle it under a finger.
  const [pile] = useState(() => shuffled(options, (o) => appeal(o.minutes, o.place.googleRating, o.place.googleReviews)))
  const fresh = useMemo(() => new Map(options.map((o) => [o.place.ids[0], o])), [options])
  const [passed, setPassed] = useState<string[]>(() => (today().day === dayKey() ? today().ids : []))
  const [reach, setReach] = useState<Reach>(() => {
    const kept = load<Reach>('reach', '20')
    const near = (r: Reach) => options.filter((o) => r === 'any' || o.minutes <= Number(r)).length
    // Starting on an empty pile helps nobody, so it opens as wide as it has to.
    return REACH.map((r) => r.value).find((r) => (r === 'any' || kept === 'any' ? r === 'any' : Number(r) >= Number(kept)) && near(r) >= 3) ?? 'any'
  })
  const [chosen, setChosen] = useState<Option | null>(null)

  const within = pile.map((o) => fresh.get(o.place.ids[0]) ?? o).filter((o) => reach === 'any' || o.minutes <= Number(reach))
  const left = within.filter((o) => !passed.includes(o.place.ids[0]))

  function pass(ids: string[]) {
    setPassed(ids)
    save('notToday', { day: dayKey(), ids })
  }

  if (chosen && hasLocation(chosen.place)) {
    const place = chosen.place
    return (
      <Sheet tall title="Let’s go" onClose={onClose}>
        <div className="flex flex-col">
          <div className="landed deck"><DeckCard place={place} away={chosen.away} /></div>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <LinkButton look="main" href={directionsUrl(place)} className="min-h-14 flex-1 basis-40 text-[1.1875rem]"><Navigation className="size-5 fill-current" aria-hidden="true" /> Directions</LinkButton>
            <LinkButton href={wazeUrl(place)} className="min-h-14 px-6 text-[1.1875rem]">Waze</LinkButton>
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between">
            <Button look="quiet" className="-ml-4" onClick={() => setChosen(null)}>Keep looking</Button>
            <Button look="quiet" onClick={() => onPlan(place)}>Another day</Button>
            <Button look="quiet" className="-mr-4" onClick={() => onOpen(place)}>More about it</Button>
          </div>
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet tall title={TITLE[kind] ?? 'Where to?'} onClose={onClose}>
      <div className="flex flex-col">
        <Choice label="How far" value={reach} options={REACH} onChange={(r) => { setReach(r); save('reach', r) }} />
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <Deck
            items={left}
            keyOf={(o) => o.place.ids[0]}
            nameOf={(o) => `${o.place.name}, ${o.minutes} minutes`}
            left="Not today"
            right="Let’s go"
            draw={(o) => <DeckCard place={o.place} away={o.away} />}
            onChoose={(o, side) => (side === 'right' ? setChosen(o) : pass([...passed, o.place.ids[0]]))}
            empty={
              <div className="max-w-72 text-center">
                <p className="text-[1.5rem] leading-tight font-extrabold">{within.length ? 'That was all of them' : 'Nothing that close'}</p>
                <p className="mt-1.5 text-muted">{within.length ? `You passed on ${within.length === 1 ? 'the only one' : `all ${within.length}`}.` : 'Look a little further.'}</p>
                <div className="mt-4 flex flex-col gap-2.5">
                  {reach !== 'any' && <Button className="!bg-ink !text-bg" onClick={() => { const next = REACH[REACH.findIndex((r) => r.value === reach) + 1].value; setReach(next); save('reach', next) }}>Look further</Button>}
                  {within.length > 0 && <Button onClick={() => pass(passed.filter((id) => !within.some((o) => o.place.ids[0] === id)))}><RotateCcw className="size-5" aria-hidden="true" /> Go through them again</Button>}
                </div>
              </div>
            }
          />
        </div>
      </div>
    </Sheet>
  )
}
