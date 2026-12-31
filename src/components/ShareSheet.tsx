import { Check, Copy } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { BackendError } from '../data/backend'
import { Button, heading, Sheet } from './ui'

const isApple = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent)

function Steps({ of }: { of: ReactNode[] }) {
  return (
    <ol className="@container mt-3 divide-y divide-rule">
      {of.map((s, i) => (
        <li key={i} className="flex gap-x-3.5 py-3.5 @max-[12rem]:flex-wrap">
          <span className="tnum w-5 shrink-0 text-right font-bold text-muted @max-[12rem]:w-full @max-[12rem]:text-left">{i + 1}</span>
          <div className="min-w-0 flex-1 @max-[12rem]:basis-full">{s}</div>
        </li>
      ))}
    </ol>
  )
}

function CopyButton({ text, label, main = true }: { /** '' while it is on its way. */ text: string; label: string; main?: boolean }) {
  const [state, setState] = useState<'' | 'copied' | 'refused'>('')
  useEffect(() => setState(''), [text])
  return (
    <>
      {/* The address is there before the tap: an iPhone lets nothing be copied that is fetched after it. */}
      <Button look={main ? 'main' : 'plain'} className="mt-2.5 w-full text-[1.1875rem]" disabled={!text} onClick={() => void navigator.clipboard.writeText(text).then(() => setState('copied'), () => setState('refused'))}>
        {!text ? 'Getting your address…' : state === 'copied' ? <><Check className="size-5" aria-hidden="true" /> Copied</> : <><Copy className="size-5" aria-hidden="true" /> {label}</>}
      </Button>
      <p role="status" className="text-[0.9375rem] text-warn empty:hidden">{state === 'refused' && 'The phone did not let it be copied. Tap once more.'}</p>
    </>
  )
}

/** iPhones do not let a web app into the share menu, but a Shortcut can send the link on, or open the app with it. */
export function ShareSheet({ onAddress, onClose }: {
  /** Asks the sheet for the address that links are sent to. Missing where there is no such sheet. `fresh` makes a new one. */
  onAddress?: (fresh?: boolean) => Promise<string>
  onClose: () => void
}) {
  return (
    <Sheet title="Share straight to Dekat" onClose={onClose}>
      {!isApple() ? (
        <>
          <p>Dekat can be in your share menu.</p>
          <Steps of={[
            <>Install Dekat: open Chrome’s menu, then <b>Add to Home screen</b>.</>,
            <>In TikTok, YouTube, Instagram or Google Maps, tap Share, then choose <b>Dekat</b>. The place opens filled in, ready to save.</>,
          ]} />
        </>
      ) : onAddress ? <Sending onAddress={onAddress} /> : <Opening />}
    </Sheet>
  )
}

/** The Shortcut sends the link to the sheet, and the app that was open stays open. */
function Sending({ onAddress }: { onAddress: (fresh?: boolean) => Promise<string> }) {
  const [address, setAddress] = useState('')
  const [problem, setProblem] = useState('')
  const [sure, setSure] = useState(false)
  const [renewed, setRenewed] = useState<'' | 'busy' | 'done' | 'failed'>('')
  const why = (e: unknown) => (e instanceof BackendError ? e.message : 'Could not reach your sheet.')

  const get = () => {
    setProblem('')
    onAddress().then(setAddress, (e) => setProblem(why(e)))
  }
  useEffect(get, [])

  async function renew() {
    if (!sure) return setSure(true)
    setSure(false)
    setRenewed('busy')
    try {
      setAddress(await onAddress(true))
      setRenewed('done')
    } catch (e) {
      setProblem(why(e))
      setRenewed('failed')
    }
  }

  if (problem && !address) {
    return (
      <>
        <div role="alert" className="rounded-ui bg-panel px-4 py-3">
          <p className="font-bold">{problem}</p>
          <p className="mt-1 text-[0.9375rem] text-muted">Once that works, a link goes to Dekat while you stay in TikTok.</p>
          <Button look="quiet" className="-ml-4" onClick={get}>Try again</Button>
        </div>
        <h3 className={`mt-6 ${heading}`}>Until then, this works too</h3>
        <Opening />
      </>
    )
  }
  return (
    <>
      <p>Set this up once. After that you tap Share, then Dekat, and stay where you are.</p>
      <Steps of={[
        <>
          Copy your own address.
          <CopyButton text={renewed === 'busy' ? '' : address} label="Copy my address" />
          <p className="mt-2 text-[0.9375rem] text-muted">It can only add links to your list. It is yours alone, so do not pass it on.</p>
        </>,
        ...SHORTCUT,
        <>In TikTok, YouTube, Instagram or Google Maps, tap Share, then <b>Dekat</b>. If you do not see it, tap More first. Each time the iPhone asks, tap <b>Always Allow</b>, or Allow. No message appears. The next time you open Dekat, the place is there, or it asks you about it.<Aside>To have Dekat nearer the front, scroll down in the share menu, tap Edit Actions, then the green + beside Dekat.</Aside></>,
      ]} />
      <div className="mt-3"><More /></div>
      <div className="border-t border-rule pt-2">
        <Button look="quiet" className="-ml-4" disabled={!address || renewed === 'busy'} onClick={() => void renew()}>{sure ? 'Tap again to make a new address' : 'Make a new address'}</Button>
        <p role="status" className={`text-[0.9375rem] ${renewed === 'failed' ? 'text-warn' : 'text-muted'}`}>
          {renewed === 'done' ? 'Done. The old address has stopped. Copy the new one above and paste it into your shortcut.'
            : renewed === 'failed' ? `${problem} The old address still works, unless the answer got lost. Try again.`
            : 'Only if someone else has your address. The old one stops, and your shortcut needs the new one.'}
        </p>
      </div>
    </>
  )
}

const Aside = ({ children }: { children: ReactNode }) => <span className="mt-1 block text-[0.9375rem] text-muted">{children}</span>

/** Between copying the address and using it. The names are those on a phone in English. The script takes a link that is not encoded, so one action is enough. */
const SHORTCUT: ReactNode[] = [
  <>Open the Shortcuts app and tap +. Tap the name at the top, then <b>Rename</b>, call it Dekat, and tap Done.</>,
  <>Open its details, the round <b>i</b>, turn on <b>Show in Share Sheet</b>, and tap Done.<Aside>A line about what it receives appears. Leave it as it is.</Aside></>,
  <>Search for the action <b>Get Contents of URL</b> and add it.<Aside>Some iPhones have a button for it, Add Action.</Aside></>,
  <>Paste your address into it. Right behind the = at its end, with no space, choose <b>Shortcut Input</b> above the keyboard. Then tap Done.<Aside>If a blue word is in the field already, clear it first.</Aside></>,
]

/** What the short way leaves out. */
const More = () => (
  <details className="border-t border-rule">
    <summary className="min-h-12 cursor-pointer py-3 font-bold">If a link does not arrive, or you want a message</summary>
    <ul className="space-y-3 pb-3 text-[0.9375rem]">
      <li><b>A link does not arrive.</b> Add the action <b>URL Encode</b> and drag it to the top. It has to say Shortcut Input. Behind your address, put <b>URL Encoded Text</b> in place of Shortcut Input.</li>
      <li><b>A message each time.</b> Add the action <b>Show Notification</b> at the end and replace its words with <b>Contents of URL</b>.</li>
    </ul>
  </details>
)

/** The older way: the Shortcut opens the app with the link. It needs nothing from the sheet. */
function Opening() {
  return (
    <>
      <p className="mt-1">Set this up once, and you never have to copy a link again.</p>
      <Steps of={[
        <>
          Copy this address.
          <CopyButton text={`${location.origin}${location.pathname}#add=`} label="Copy the address" />
        </>,
        <>Open the Shortcuts app, tap +, and add the action <b>Open URLs</b>.</>,
        <>Paste the address into the action. Right after it, with no space, insert the variable <b>Shortcut Input</b>.</>,
        <>Tap the shortcut’s name, rename it Dekat, then open its details and turn on <b>Show in Share Sheet</b>.</>,
        <>In TikTok, tap Share, then More, then <b>Dekat</b>. The place opens filled in, ready to save.</>,
      ]} />
      <p className="mt-2 text-[0.9375rem] text-muted">It opens in Safari, so Dekat needs to be connected there as well as on your Home Screen.</p>
    </>
  )
}
