import { Check, Moon, Smartphone, Sun } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { googleKey, looksLikeKey, saveGoogleKey } from '../data/google'
import { readListFile } from '../data/listFile'
import { hasOwnPhotos } from '../data/pictures'
import { COLOURS, type useTheme } from '../lib/theme'
import type { Cell } from '../lib/places'
import type { Search } from '../hooks/useTrending'
import type { Sort } from '../lib/kinds'
import { TurnOn } from './Discover'
import { PinGuide } from './PinGuide'
import { Button, Choice, field, heading, Sheet, Switch } from './ui'

const THEMES = [
  { value: 'auto' as const, label: 'Auto', icon: <Smartphone className="size-4.5" aria-hidden="true" /> },
  { value: 'light' as const, label: 'Light', icon: <Sun className="size-4.5" aria-hidden="true" /> },
  { value: 'dark' as const, label: 'Dark', icon: <Moon className="size-4.5" aria-hidden="true" /> },
]

export function SettingsSheet({
  mode, guest, onHome, look, status, waiting, loading, onRead, onImport, onConnect, onPhone, onShare, onDisconnect, search, onKind, onClose,
}: {
  mode: 'sheet' | 'file' | 'sample' | 'preview'
  /** This is a friend's list. */
  guest: boolean
  onHome: () => void
  look: ReturnType<typeof useTheme>
  status: string
  waiting: number
  loading: boolean
  onRead: () => void
  onImport: (values: Cell[][], count: number) => void
  onConnect: () => void
  onPhone: () => void
  onShare: () => void
  onDisconnect: () => void
  /** What the sheet says about its trending search. */
  search: Search
  /** Shows only the places of one colour. */
  onKind: (s: Sort) => void
  onClose: () => void
}) {
  const [sure, setSure] = useState(false)
  return (
    <Sheet title="Settings" onClose={onClose}>
      <section>
        <h3 className={`mb-2.5 ${heading}`}>Appearance</h3>
        <Choice label="Light or dark" value={look.choice} options={THEMES} onChange={look.setChoice} />
        {look.choice === 'auto' && <p className="mt-2 text-[0.9375rem] text-muted">Follows your phone.</p>}
        <div role="group" aria-label="Colour" className="mt-3 grid grid-cols-5">
          {COLOURS.map((c) => (
            <button key={c.value} type="button" aria-pressed={c.value === look.colour} onClick={() => look.setColour(c.value)} className="flex min-h-11 flex-col items-center gap-1 rounded-ui py-1.5 active:scale-[0.96] motion-safe:transition-transform">
              {/* Painted in its own colours: the board, with the go button on it. */}
              <span data-colour={c.value} aria-hidden="true" className={`relative grid aspect-square w-[min(3rem,80%)] place-items-center rounded-full bg-board-ink text-white ${c.value === look.colour ? 'outline-3 outline-offset-2 outline-ink' : ''}`}>
                {c.value === look.colour && <Check className="size-5.5" strokeWidth={3} />}
                <span className="absolute -right-0.5 -bottom-0.5 size-4.5 rounded-full border-2 border-page bg-go" />
              </span>
              <span className={`mt-1 text-[min(0.9375rem,17px)] ${c.value === look.colour ? 'font-extrabold' : 'text-muted'}`}>{c.label}</span>
            </button>
          ))}
        </div>
        <div className="mt-3">
          <Switch label="Glass" on={look.glass && !look.solid} disabled={look.solid} onChange={look.setGlass}>
            {look.solid ? 'Your phone asks for less transparency, so this is off.' : 'The map shows through. Turn it off if the app feels slow.'}
          </Switch>
        </div>
      </section>

      <section className="mt-7 border-t border-rule pt-5">
        <h3 className={heading}>What the pins mean</h3>
        <PinGuide onSee={onKind} />
      </section>

      {mode !== 'preview' && (
        <section className="mt-7 border-t border-rule pt-5">
          <h3 className={heading}>{guest ? 'This list' : 'Your list'}</h3>
          <p className="mt-1 text-muted">{status}</p>
          <div className="mt-3 space-y-2.5">
            {mode === 'sheet' && (
              <Button className="w-full" disabled={loading} onClick={onRead}>{loading ? 'Reading the list…' : guest ? 'Read the list again' : 'Read the sheet again'}</Button>
            )}
            {mode === 'sheet' && <Button className="w-full" onClick={onShare}>Share from other apps to Dekat</Button>}
            {mode === 'sheet' && <Button className="w-full" onClick={onPhone}>Connect another phone</Button>}
            {mode === 'sheet' && <Button look="quiet" className="-ml-4" onClick={onConnect}>Enter a new connect code</Button>}
            {mode !== 'sheet' && <Button look="main" className="w-full" onClick={onConnect}>Connect my Google Sheet</Button>}
            {mode !== 'sheet' && <ImportButton main={false} onImport={onImport} />}
          </div>
          {guest && <Button look="quiet" className="mt-4 -ml-4" onClick={onHome}>Back to my own list</Button>}
          {!guest && (mode === 'sheet' || mode === 'file') && (
            <div className="mt-4">
              <Button look="quiet" className="-ml-4" onClick={() => (sure ? onDisconnect() : setSure(true))}>
                {sure ? 'Tap again to take the list off this phone' : 'Take the list off this phone'}
              </Button>
              {sure && (
                <p className="text-[0.9375rem] text-muted">
                  Your Google Sheet is not changed.{hasOwnPhotos() && ' The photos you took stay on this phone, and come back if you connect again.'}
                  {waiting > 0 && ` ${waiting} ${waiting === 1 ? 'change has' : 'changes have'} not reached it and will be lost.`}
                </p>
              )}
            </div>
          )}
        </section>
      )}

      {mode !== 'preview' && !guest && (
        <section className="mt-7 border-t border-rule pt-5">
          <h3 className={heading}>Trending places</h3>
          {search === 'on' ? (
            <p className="mt-1 text-muted">On. In Discover, Claude Haiku searches the web when you ask it to, up to 20 times a day. Each look costs about 5 US cents on your own key.</p>
          ) : (
            <TurnOn connected={mode === 'sheet'} />
          )}
        </section>
      )}

      {mode !== 'preview' && <GooglePhotos />}

      <section className="mt-7 border-t border-rule pt-5">
        <h3 className={heading}>Where the ratings come from</h3>
        <p className="mt-1 text-muted">The one star with a number is Google’s average, as it was when the place went into your sheet. The five stars in Been are your own, and only you change them.</p>
      </section>

      <section className="mt-7 border-t border-rule pt-5 text-[0.9375rem] text-muted">
        <p>
          Map by OpenFreeMap, OpenMapTiles and OpenStreetMap contributors. Place search by Overture Maps Foundation, with data from Meta, Microsoft and Foursquare. Driving times by FOSSGIS, with the usual traffic added by Dekat. Pictures from each business’s Facebook page or website, and from Wikipedia.
        </p>
      </section>
    </Sheet>
  )
}

export function ImportButton({ main = false, quiet = false, onImport }: { main?: boolean; quiet?: boolean; onImport: (values: Cell[][], count: number) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  async function read(f: File | undefined) {
    if (!f) return
    setBusy(true)
    setWrong('')
    try {
      const { values, count } = await readListFile(f)
      onImport(values, count)
    } catch (e) {
      setWrong(e instanceof Error ? e.message : 'That file could not be read.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="List file" onChange={(e) => void read(e.target.files?.[0])} />
      <Button look={main ? 'main' : quiet ? 'quiet' : 'plain'} className={quiet ? '-ml-4' : 'w-full'} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Opening…' : 'Open my list file'}
      </Button>
      {wrong && <p role="alert" className="basis-full text-[0.9375rem] text-warn">{wrong}</p>}
    </>
  )
}

function GooglePhotos() {
  const id = useId()
  const [saved, setSaved] = useState(googleKey())
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  function keep() {
    if (!looksLikeKey(text)) return setWrong(true)
    saveGoogleKey(text)
    // Google's script can only be loaded with one key, so a new one needs a fresh start.
    location.reload()
  }
  return (
    <section className="mt-7 border-t border-rule pt-5">
      <h3 className={heading}>Google photos and live search</h3>
      {saved ? (
        <>
          <p className="mt-1 text-muted">On. Each place shows Google’s photos, opening hours and reviews, and a search shows Google’s live results.</p>
          <Button look="quiet" className="-ml-4" onClick={() => { saveGoogleKey(''); setSaved('') }}>Turn off</Button>
        </>
      ) : (
        <>
          <p className="mt-1 text-muted">
            Add your own Google Maps key to see photos, opening hours and reviews on each place, and Google’s live results with ratings when you search. The first 10,000 a month are free, then about US$1 for each 1,000. The key stays on this phone.
          </p>
          <label htmlFor={id} className="sr-only">Google Maps key</label>
          <div className="@container mt-3"><div className="flex gap-2 @max-[15rem]:flex-wrap">
            <input id={id} className={field} value={text} placeholder="AIza…" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={wrong}
              onChange={(e) => { setText(e.target.value); setWrong(false) }} />
            <Button onClick={keep} disabled={!text.trim()}>Save</Button>
          </div></div>
          {wrong && <p role="alert" className="mt-2 text-[0.9375rem] text-warn">That is not a Google Maps key. It starts with “AIza” and is 39 characters long.</p>}
          <a className="mt-1 inline-flex min-h-11 items-center font-bold underline decoration-2 decoration-current/35 underline-offset-4" href="https://github.com/KamalHazriq/dekat-mana#google-photos-and-live-search" target="_blank" rel="noopener noreferrer">How to get a key</a>
        </>
      )}
    </section>
  )
}
