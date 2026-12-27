import { Send } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { load, save } from '../lib/device'
import { listLink, MOST, placeFrom, sentFrom, type Parcel, type Sent } from '../lib/pack'
import type { Place } from '../lib/places'
import { tell } from '../lib/tell'
import { Chooser, TickRow, type Item } from './Chooser'
import type { Away } from './PlaceCard'
import { Button, field, Sheet } from './ui'

export const myName = () => load('myName', '')
export const say = (n: number) => `${n} ${n === 1 ? 'place' : 'places'}`

/** Who a link is from. It is kept for the next time, and then only shown. */
export function NameField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const id = useId()
  const [known, setKnown] = useState(value !== '')
  if (known) {
    return (
      <p className="mb-2 flex min-h-11 items-center justify-between gap-3">
        <span className="min-w-0 truncate">From <b>{value}</b></span>
        <button type="button" className="min-h-11 shrink-0 font-bold underline decoration-current/35 decoration-2 underline-offset-4 active:opacity-60" onClick={() => setKnown(false)}>Change the name</button>
      </p>
    )
  }
  return (
    <div className="mb-4">
      <label htmlFor={id} className="mb-1.5 block font-bold">Your name</label>
      <input id={id} className={field} value={value} maxLength={30} autoComplete="given-name" placeholder="So they know who it is from" onChange={(e) => { onChange(e.target.value); save('myName', e.target.value.trim()) }} />
    </div>
  )
}

/** A link is made before the button is pressed: a phone only opens its share menu straight after a tap. */
export function useLink(make: () => Promise<string>, on: unknown[]): string {
  const [link, setLink] = useState('')
  useEffect(() => {
    let off = false
    setLink('')
    make().then((l) => !off && setLink(l), () => {})
    return () => {
      off = true
    }
  }, on)
  return link
}

/** A few places, or many, sent as a copy. */
export function SendSheet({ items, onSay, onClose }: { items: Item[]; onSay: (text: string) => void; onClose: () => void }) {
  const [ids, setIds] = useState<string[]>([])
  const [me, setMe] = useState(myName)
  const chosen = useMemo(() => ids.flatMap((id) => items.find((i) => i.place.ids[0] === id)?.place ?? []), [ids, items])
  const link = useLink(async () => (chosen.length ? listLink({ from: me.trim(), places: chosen.map(sentFrom) }) : ''), [chosen, me])
  async function send() {
    const r = await tell(`${chosen.length === 1 ? chosen[0].name : say(chosen.length)}${me.trim() ? ` from ${me.trim()}` : ''}, on Dekat`, link)
    if (r === 'no') return onSay('That could not be shared')
    if (r === 'copied') onSay('Link copied, ready to paste')
    onClose()
  }
  return (
    <Sheet
      title="Send places" onClose={onClose}
      footer={<Button look="main" className="w-full text-[1.1875rem]" disabled={!link} onClick={() => void send()}><Send className="size-5" aria-hidden="true" /> {chosen.length ? `Send ${say(chosen.length)}` : 'Choose some places'}</Button>}
    >
      <Chooser
        items={items} value={ids} most={MOST} onChange={setIds}
        above={
          <>
            <p className="mb-4 text-muted">They get a copy to keep. Your notes, stars and visits are left out, and your own list does not change.</p>
            <NameField value={me} onChange={setMe} />
          </>
        }
      />
    </Sheet>
  )
}

/** Places somebody sent. Everything that is new is ticked already. */
export function ParcelSheet({ parcel, awayOf, has, onAhead, onSave, onClose }: {
  parcel: Parcel
  /** These are on the screen, so their driving times are worth having. */
  onAhead: (places: Place[]) => void
  awayOf: (p: Place) => Away | null
  /** Whether it is on the list already. */
  has: (p: Place) => boolean
  onSave: (places: Sent[]) => void
  onClose: () => void
}) {
  const all = useMemo(() => parcel.places.map((sent, i) => ({ sent, place: placeFrom(sent, i) })), [parcel])
  const [off, setOff] = useState<Set<number>>(new Set())
  const fresh = all.map((a, i) => ({ ...a, i })).filter((a) => !has(a.place))
  const take = fresh.filter((a) => !off.has(a.i))
  const { from } = parcel
  useEffect(() => onAhead(all.map((a) => a.place)), [all])
  return (
    <Sheet
      title={from ? `${from} sent you ${say(all.length)}` : `${say(all.length)} for you`} onClose={onClose}
      footer={
        fresh.length
          ? <Button look="main" className="w-full text-[1.1875rem]" disabled={!take.length} onClick={() => onSave(take.map((a) => a.sent))}>{take.length ? `Save ${take.length === 1 ? 'it' : say(take.length)} to my list` : 'Tick what you like'}</Button>
          : <Button className="w-full" onClick={onClose}>Close</Button>
      }
    >
      <p className="mb-2 text-muted">{fresh.length ? 'This is your own copy. What you change is not seen by anyone else.' : `You have ${all.length === 1 ? 'it' : 'all of them'} on your list already.`}</p>
      <ul className="divide-y divide-rule border-t border-rule">
        {all.map(({ place }, i) => {
          const mine = has(place)
          return (
            <TickRow
              key={i} item={{ place, away: awayOf(place) }} on={mine || !off.has(i)} disabled={mine} note={mine ? 'On your list' : undefined}
              onChange={(yes) => setOff((s) => { const n = new Set(s); if (yes) n.delete(i); else n.add(i); return n })}
            />
          )
        })}
      </ul>
    </Sheet>
  )
}
