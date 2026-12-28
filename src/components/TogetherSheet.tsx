import { Send } from 'lucide-react'
import { useContext, useEffect, useMemo, useState } from 'react'
import { Hours } from '../hooks/useHours'
import { load } from '../lib/device'
import { signOf } from '../lib/hours'
import { directionsUrl } from '../lib/maps'
import { placeFrom, roundLink, sentFrom, type Round } from '../lib/pack'
import { appeal, hourly, shuffled } from '../lib/pick'
import { hasLocation, type Place } from '../lib/places'
import { tell } from '../lib/tell'
import { isKind, KindPill } from './Chooser'
import { Deck } from './Deck'
import { DeckCard } from './DeckCard'
import type { Option } from './DecideSheet'
import { there } from '../lib/visits'
import { minutesAway, PlaceRow, type Away } from './PlaceCard'
import { myName, NameField, useLink } from './SendSheet'
import { Button, Pill, Sheet } from './ui'

const MANY = 10
type Reach = '10' | '20' | '40' | 'any'
const REACH: { value: Reach; label: string }[] = [
  { value: '10', label: 'Within 10 min' },
  { value: '20', label: 'Within 20 min' },
  { value: '40', label: 'Within 40 min' },
  { value: 'any', label: 'Any distance' },
]

type Step = 'deal' | 'mine' | 'sent' | 'give' | 'theirs' | 'invited' | 'both'

/**
 * Two people, the same few cards, and what they both liked. On one phone it is passed
 * over. On two, a link carries the cards one way and the answer back, so nobody needs
 * an account.
 */
export function TogetherSheet({ options, round, awayOf, mineOf, onAhead, onOpen, onSay, onClose }: {
  options: Option[]
  /** What a link brought. */
  round: Round | null
  awayOf: (p: Place) => Away | null
  /** The same place on this person's own list. */
  mineOf: (p: Place) => Place | undefined
  /** These cards are coming up, so their driving times are worth having. */
  onAhead: (places: Place[]) => void
  onOpen: (p: Place) => void
  onSay: (text: string) => void
  onClose: () => void
}) {
  const clock = useContext(Hours)
  const [kind, setKind] = useState('all')
  const [reach, setReach] = useState<Reach>(() => load<Reach>('reach', '20'))
  const [me, setMe] = useState(myName)
  const [seen, setSeen] = useState<string[]>([])
  const [cards, setCards] = useState<Place[]>(() => round?.parcel.places.map(placeFrom) ?? [])
  const [step, setStep] = useState<Step>(round ? (round.kind === 'ask' ? 'invited' : 'both') : 'deal')
  const [at, setAt] = useState(0)
  const [first, setFirst] = useState<number[]>(round?.yes ?? [])
  const [second, setSecond] = useState<number[]>(round?.kind === 'answer' ? round.yes : [])
  const from = round?.parcel.from ?? ''
  const guest = round?.kind === 'ask'

  const inReach = useMemo(() => options.filter((o) => isKind(o.place, kind) && (reach === 'any' || o.minutes <= Number(reach))), [options, kind, reach])
  const left = inReach.filter((o) => !seen.includes(o.place.ids[0]))
  // The cards came shuffled, and the answer reads like any other list: nearest first.
  const far = (p: Place) => { const a = awayOf(p); return a ? minutesAway(a) : Infinity }
  const both = cards.filter((_, i) => first.includes(i) && second.includes(i)).sort((a, b) => far(a) - far(b) || 0)

  useEffect(() => onAhead(cards), [cards])

  function deal() {
    const hour = there().getHours()
    const shut = (o: Option) => (signOf(clock.of(o.place), o.minutes)?.state === 'closed' ? 1 : 0)
    // Once everything has been seen, it starts over.
    const from = left.length >= 3 ? left : inReach
    const next = shuffled(from, (o) => appeal(o.minutes, o.place.googleRating, o.place.googleReviews) * hourly(o.place.category, hour)).sort((a, b) => shut(a) - shut(b)).slice(0, MANY).map((o) => o.place)
    setCards(next)
    setSeen((s) => [...s, ...next.map((p) => p.ids[0])])
    setFirst([])
    setSecond([])
    setAt(0)
    setStep('mine')
  }

  const ask = useLink(async () => (step === 'sent' ? roundLink({ kind: 'ask', parcel: { from: me.trim(), places: cards.map((p) => sentFrom({ ...p, hours: clock.of(p) })) }, yes: first }) : ''), [step, me, cards, first])
  const answer = useLink(async () => (step === 'both' && guest && both.length ? roundLink({ kind: 'answer', parcel: { from: me.trim(), places: both.map(sentFrom) }, yes: both.map((_, i) => i) }) : ''), [step, me, both.length])
  async function share(words: string, link: string) {
    const r = await tell(words, link)
    if (r !== 'shared') onSay(r === 'copied' ? 'Link copied, ready to paste' : 'That could not be shared')
  }

  const swiping = step === 'mine' || step === 'theirs'
  if (swiping) {
    const liked = step === 'mine' ? setFirst : setSecond
    return (
      <Sheet tall title={`${cards.length - at} ${cards.length - at === 1 ? 'card' : 'cards'} to go`} onClose={onClose}>
        <div className="flex flex-col">
          <Deck
            items={cards.slice(at)}
            keyOf={(p) => p.ids[0]}
            nameOf={(p) => p.name}
            left="No"
            right="Yes"
            draw={(p) => <DeckCard place={p} away={awayOf(p)} />}
            onChoose={(_, side) => {
              if (side === 'right') liked((l) => [...l, at])
              if (at + 1 < cards.length) return setAt(at + 1)
              setAt(0)
              setStep(step === 'mine' ? 'sent' : 'both')
            }}
            empty={null}
          />
        </div>
      </Sheet>
    )
  }

  if (step === 'deal') {
    return (
      <Sheet
        title="Choose together" onClose={onClose}
        footer={<Button look="main" className="w-full text-[1.1875rem]" disabled={inReach.length < 2} onClick={deal}>{inReach.length < 2 ? 'Not enough places that close' : `Deal ${Math.min(MANY, inReach.length)} cards`}</Button>}
      >
        <p>You swipe first, then the other person swipes the same cards. Dekat shows what you both said yes to.</p>
        <div className="mt-4 mb-1 flex flex-wrap gap-2">
          <KindPill places={options.map((o) => o.place)} value={kind} onChange={setKind} />
          <Pill label="How far" value={reach} options={REACH} onChange={setReach} />
        </div>
      </Sheet>
    )
  }

  if (step === 'sent') {
    return (
      <Sheet title={`You said yes to ${first.length}`} onClose={onClose}>
        {first.length ? (
          <>
            <p>Now the other person. They will not see what you chose until they are done.</p>
            <Button look="main" className="mt-4 mb-6 w-full text-[1.1875rem]" onClick={() => setStep('give')}>Pass them this phone</Button>
            <div className="border-t border-rule pt-5">
              <NameField value={me} onChange={setMe} />
              <Button className="w-full" disabled={!ask} onClick={() => void share(me.trim() ? `${me.trim()} wants to choose a place with you. Swipe these ${cards.length}` : `Let’s choose a place. Swipe these ${cards.length}`, ask)}><Send className="size-5" aria-hidden="true" /> Send them the cards</Button>
              <p className="mt-2 text-[0.9375rem] text-muted">For when they are not next to you. Their answer comes back as a link.</p>
            </div>
          </>
        ) : (
          <>
            <p>Then there is nothing to agree on yet.</p>
            <Button look="main" className="mt-4 mb-3 w-full" onClick={deal}>Deal other cards</Button>
          </>
        )}
      </Sheet>
    )
  }

  if (step === 'give' || step === 'invited') {
    return (
      <Sheet
        title={step === 'give' ? 'Pass the phone over' : from ? `${from} wants to choose together` : 'Choose a place together'} onClose={onClose}
        footer={<Button look="main" className="w-full text-[1.1875rem]" onClick={() => { setAt(0); setStep('theirs') }}>{step === 'give' ? 'I have the phone' : `Start with ${cards.length} cards`}</Button>}
      >
        <p>{step === 'give' ? 'The same cards, from the start. Swipe right on the ones you like.' : `${from || 'They'} already went through these ${cards.length} places. Swipe right on the ones you like, then see what you both chose.`}</p>
      </Sheet>
    )
  }

  const n = both.length
  return (
    <Sheet title={n ? (n === 1 ? 'You both said yes to one' : `You both said yes to ${n}`) : 'Nothing you both liked'} onClose={onClose}>
      {n > 0 && (
        <ul className="card -mx-3 overflow-clip">
          {both.map((p, i) => {
            const mine = mineOf(p)
            const go = () => (mine ? onOpen(mine) : hasLocation(p) && window.open(directionsUrl(p), '_blank', 'noopener'))
            return <PlaceRow key={i} place={mine ?? p} away={awayOf(p)} lead={i === 0} onOpen={go} />
          })}
        </ul>
      )}
      {guest ? (
        n > 0 ? (
          <div className="pt-5 pb-3">
            <NameField value={me} onChange={setMe} />
            <Button look="main" className="w-full text-[1.1875rem]" disabled={!answer} onClick={() => void share(`We both said yes to ${n === 1 ? both[0].name : `${n} places`}`, answer)}><Send className="size-5" aria-hidden="true" /> Tell {from || 'them'}</Button>
          </div>
        ) : <p className="pb-4">Tell {from || 'them'}, and ask for ten other cards.</p>
      ) : (
        <div className="flex flex-col gap-2.5 pt-4 pb-3">
          {!n && <p>It happens. Try again with other cards.</p>}
          {options.length > 1 && <Button look={n ? 'plain' : 'main'} className="w-full" onClick={() => setStep('deal')}>{round ? 'Choose together again' : 'Deal other cards'}</Button>}
        </div>
      )}
    </Sheet>
  )
}
