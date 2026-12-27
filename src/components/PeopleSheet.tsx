import { Send } from 'lucide-react'
import { useEffect, useId, useMemo, useState } from 'react'
import { renderSVG } from 'uqr'
import type { Backend, People } from '../data/backend'
import { save } from '../lib/device'
import { tell } from '../lib/tell'
import { myName } from './SendSheet'
import { Button, Field, field, heading, Sheet } from './ui'

const why = (e: unknown) => (e instanceof Error ? e.message : 'That did not work.')

/** Who the whole list is shared with. Each person has a link of their own, so one can be stopped without the others noticing. */
export function PeopleSheet({ backend, linkFor, onSay, onClose }: {
  backend: Backend
  linkFor: (key: string, owner: string) => string
  onSay: (text: string) => void
  onClose: () => void
}) {
  const [all, setAll] = useState<People | null>(null)
  const [me, setMe] = useState(myName)
  const [them, setThem] = useState('')
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  const [made, setMade] = useState<{ name: string; me: string; link: string } | null>(null)
  const [sure, setSure] = useState('')
  const [mine, theirs] = [useId(), useId()]
  useEffect(() => {
    backend.people?.().then((p) => { setAll(p); if (p.me) setMe(p.me) }, (e) => setWrong(why(e)))
  }, [backend])

  async function invite(name: string) {
    if (busy) return
    setBusy(true)
    setWrong('')
    try {
      const got = await backend.invite!(name, me.trim())
      save('myName', got.me)
      setMade({ name: got.name, me: got.me, link: linkFor(got.key, got.me) })
      setAll((a) => ({ me: got.me, people: [...new Set([...(a?.people ?? []), got.name])] }))
      setThem('')
    } catch (e) {
      setWrong(why(e))
    } finally {
      setBusy(false)
    }
  }
  async function stop(name: string) {
    if (sure !== name) return setSure(name)
    setBusy(true)
    try {
      await backend.uninvite!(name)
      setAll((a) => a && { ...a, people: a.people.filter((p) => p !== name) })
      onSay(`${name} can no longer open your list`)
    } catch (e) {
      setWrong(why(e))
    } finally {
      setBusy(false)
      setSure('')
    }
  }

  const svg = useMemo(() => (made ? renderSVG(made.link, { ecc: 'L', border: 2 }) : ''), [made])
  if (made) {
    return (
      <Sheet
        title={`A link for ${made.name}`} onClose={onClose}
        footer={<Button look="main" className="w-full text-[1.1875rem]" onClick={() => void tell(`${made.me}’s places, on Dekat`, made.link).then((r) => r !== 'shared' && onSay(r === 'copied' ? 'Link copied, ready to paste' : 'That could not be shared'))}><Send className="size-5" aria-hidden="true" /> Send the link</Button>}
      >
        <p>Send it, or let them point their camera at this.</p>
        <div className="mx-auto my-5 w-full max-w-64 overflow-hidden rounded-ui bg-white [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label="Code to scan" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-[0.9375rem] text-muted">Only for {made.name}. Anyone who opens it can add, change and hide places as {made.name}.</p>
        <Button look="quiet" className="-ml-4" onClick={() => setMade(null)}>Back</Button>
      </Sheet>
    )
  }
  return (
    <Sheet title="Share this list" onClose={onClose}>
      <p>One list for all of you. Everyone can add places and change them. Each person has their own stars, words and visits, and you can see each other’s.</p>
      {all && all.people.length > 0 && (
        <section className="mt-5">
          <h3 className={heading}>Shared with</h3>
          <ul className="mt-1 divide-y divide-rule">
            {all.people.map((p) => (
              <li key={p} className="flex flex-wrap items-center gap-x-2 py-1">
                <b className="min-w-0 flex-1 basis-24 [overflow-wrap:anywhere]">{p}</b>
                <Button look="quiet" disabled={busy} onClick={() => void invite(p)}>Send again</Button>
                <Button look="quiet" className="-mr-4" disabled={busy} onClick={() => void stop(p)}>{sure === p ? 'Tap again to stop' : 'Stop'}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <form className="mt-5 space-y-4 border-t border-rule pt-5" onSubmit={(e) => { e.preventDefault(); if (me.trim() && them.trim()) void invite(them.trim()) }}>
        <Field label="Their name" htmlFor={theirs}><input id={theirs} className={field} value={them} maxLength={30} autoComplete="off" onChange={(e) => setThem(e.target.value)} /></Field>
        <Field label="Your name" htmlFor={mine}><input id={mine} className={field} value={me} maxLength={30} autoComplete="given-name" placeholder="How they know you" onChange={(e) => setMe(e.target.value)} /></Field>
        <p role="alert" className="text-warn empty:hidden">{wrong}</p>
        <Button type="submit" look="main" className="mb-3 w-full" disabled={busy || !me.trim() || !them.trim()}>{busy ? 'One moment…' : 'Make their link'}</Button>
      </form>
    </Sheet>
  )
}
