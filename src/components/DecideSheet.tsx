import { Navigation, RotateCcw } from 'lucide-react'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Hours } from '../hooks/useHours'
import { load, save } from '../lib/device'
import { foodOf, foodsIn } from '../lib/foods'
import { signOf } from '../lib/hours'
import { directionsUrl, wazeUrl } from '../lib/maps'
import { hasLocation, type Place } from '../lib/places'
import { appeal, because, hourly, liking, shuffled } from '../lib/pick'
import { startTrip } from '../lib/trips'
import { dayKey, there } from '../lib/visits'
import { Deck } from './Deck'
import { DeckCard } from './DeckCard'
import { priceOf, type Away } from './PlaceCard'
import { Button, LinkButton, Pill, Sheet } from './ui'

export interface Option {
  place: Place
  away: Away
  minutes: number
  /** No road goes there, so the minutes are only for putting it in order. */
  cut: boolean
}
/** Whether somebody gets there in that many minutes. An island close by is not in reach of a car. */
export const inReachOf = (o: Option, reach: string) => reach === 'any' || (!o.cut && o.minutes <= Number(reach))

type Reach = '10' | '20' | '40' | 'any'
const REACH: { value: Reach; label: string }[] = [
  { value: '10', label: 'Within 10 min' },
  { value: '20', label: 'Within 20 min' },
  { value: '40', label: 'Within 40 min' },
  { value: 'any', label: 'Any distance' },
]
const KINDS = [
  { value: 'all', label: 'Anything' },
  { value: 'food', label: 'Food' },
  { value: 'cafe', label: 'A cafe' },
  { value: 'activity', label: 'An activity' },
  { value: 'date', label: 'A date' },
]
const isKind = (p: Place, kind: string) => kind.startsWith('is:') ? foodOf(p) === kind.slice(3) : kind === 'all' || p.category === kind || (kind === 'date' && p.category === 'travel')
const TITLE: Record<string, string> = { food: 'Where to eat?', cafe: 'Which cafe?', activity: 'What to do?', date: 'Where for a date?' }

/** "Not today" is remembered until midnight, so closing and opening again does not start over. */
const today = () => load<{ day: string; ids: string[] }>('notToday', { day: '', ids: [] })

/** For when nobody can decide: one place at a time from the list, until one is right. */
export function DecideSheet({ options: every, rated, kind: asked, onAhead, onOpen, onPlan, onClose }: {
  /** Everything on the wishlist that has a place on the map. */
  options: Option[]
  /** Places they have given stars, which say what they like. */
  rated: Place[]
  /** What the list was showing. */
  kind: string
  /** These cards are coming up, so their driving times are worth having. */
  onAhead: (places: Place[]) => void
  onOpen: (p: Place) => void
  onPlan: (p: Place) => void
  onClose: () => void
}) {
  // The pile is dealt once: driving times that arrive later must not reshuffle it under a finger.
  const clock = useContext(Hours)
  const [pile] = useState(() => {
    const hour = there().getHours()
    const shut = (o: Option) => (signOf(clock.of(o.place), o.minutes)?.state === 'closed' ? 1 : 0)
    return shuffled(every, (o) => appeal(o.minutes, o.place.googleRating, o.place.googleReviews) * hourly(o.place.category, hour) * liking(o.place, rated))
      // Closed ones come last, and say so.
      .sort((a, b) => shut(a) - shut(b))
  })
  const foods = useMemo(() => foodsIn(every.map((o) => o.place)), [every])
  const [kind, setKind] = useState(asked)
  const options = every.filter((o) => isKind(o.place, kind))
  const fresh = useMemo(() => new Map(every.map((o) => [o.place.ids[0], o])), [every])
  const [passed, setPassed] = useState<string[]>(() => (today().day === dayKey() ? today().ids : []))
  const [reach, setReach] = useState<Reach>(() => {
    const kept = load<Reach>('reach', '20')
    const near = (r: Reach) => options.filter((o) => inReachOf(o, r)).length
    // Starting on an empty pile helps nobody, so it opens as wide as it has to.
    return REACH.map((r) => r.value).find((r) => (r === 'any' || kept === 'any' ? r === 'any' : Number(r) >= Number(kept)) && near(r) >= 3) ?? 'any'
  })
  // A driving time that comes in longer than the guess must not whisk away the card being read.
  const shown = useRef('')
  const sent = useRef(new Set<string>())
  const [chosen, setChosen] = useState<Option | null>(null)

  const within = pile.map((o) => fresh.get(o.place.ids[0]) ?? o).filter((o) => isKind(o.place, kind) && (inReachOf(o, reach) || shown.current === o.place.ids[0]))
  const left = within.filter((o) => !passed.includes(o.place.ids[0]))
  const top = left[0]?.place.ids[0] ?? ''
  useEffect(() => {
    shown.current = top
    const lacks = (o: Option) => !o.away.drive && !sent.current.has(o.place.ids[0])
    if (!left.slice(0, 3).some(lacks)) return
    const ahead = left.slice(0, 12).filter(lacks).map((o) => o.place)
    for (const p of ahead) sent.current.add(p.ids[0])
    onAhead(ahead)
  }, [top])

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
            <LinkButton look="main" href={directionsUrl(place)} onClick={() => startTrip(place.ids[0])} className="min-h-14 flex-1 basis-40 text-[1.1875rem]"><Navigation className="size-5 fill-current" aria-hidden="true" /> Directions</LinkButton>
            <LinkButton href={wazeUrl(place)} onClick={() => startTrip(place.ids[0])} className="min-h-14 px-6 text-[1.1875rem]">Waze</LinkButton>
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between max-[359px]:text-[0.9375rem] max-[359px]:[&>button]:px-2">
            <Button look="quiet" className="-ml-4 max-[359px]:-ml-2" onClick={() => setChosen(null)}>Keep looking</Button>
            <Button look="quiet" onClick={() => onPlan(place)}>Another day</Button>
            <Button look="quiet" className="-mr-4 max-[359px]:-mr-2" onClick={() => onOpen(place)}>More about it</Button>
          </div>
        </div>
      </Sheet>
    )
  }
  return (
    <Sheet tall title={TITLE[kind === 'is:coffee' ? 'cafe' : kind.startsWith('is:') ? 'food' : kind] ?? 'Where to?'} onClose={onClose}>
      <div className="flex flex-col">
        <div className="flex flex-wrap gap-2">
          <Pill label="What for" value={kind} options={[...KINDS.filter((k) => k.value === kind || every.some((o) => isKind(o.place, k.value))), ...foods.map((f) => ({ value: `is:${f.value}`, label: f.label, group: 'Kind of food' }))]} onChange={setKind} />
          <Pill label="How far" value={reach} options={REACH} onChange={(r) => { shown.current = ''; setReach(r); save('reach', r) }} />
        </div>
        <div className="mt-4 flex min-h-0 flex-1 flex-col">
          <Deck
            items={left}
            keyOf={(o) => o.place.ids[0]}
            nameOf={(o) => `${o.place.name}, ${priceOf(o.away).spoken}`}
            left="Not today"
            right="Let’s go"
            draw={(o) => <DeckCard place={o.place} away={o.away} because={because(o, within, rated)} />}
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
