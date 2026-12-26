import { Check, Copy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, Sheet } from './ui'

const isApple = () => /iPhone|iPad|Macintosh/.test(navigator.userAgent)

/** iPhones do not let a web app into the share menu, but a Shortcut can open it with the link. */
export function ShareSheet({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const address = `${location.origin}${location.pathname}#add=`
  const steps: ReactNode[] = isApple()
    ? [
        <>Copy this address.
          <Button look="main" className="mt-2.5 w-full" onClick={() => void navigator.clipboard.writeText(address).then(() => setCopied(true), () => {})}>
            {copied ? <><Check className="size-5" aria-hidden="true" /> Copied</> : <><Copy className="size-5" aria-hidden="true" /> Copy the address</>}
          </Button>
          <span className="mt-2 block text-[0.9375rem] break-all text-muted select-all">{address}</span>
        </>,
        <>Open the Shortcuts app, tap +, and add the action <b>Open URLs</b>.</>,
        <>Paste the address into the action. Right after it, with no space, insert the variable <b>Shortcut Input</b>.</>,
        <>Tap the shortcut’s name, rename it Dekat, then open its details and turn on <b>Show in Share Sheet</b>.</>,
        <>In TikTok, tap Share, then More, then <b>Dekat</b>. The place opens filled in, ready to save.</>,
      ]
    : [
        <>Install Dekat: open Chrome’s menu, then <b>Add to Home screen</b>.</>,
        <>In TikTok or Google Maps, tap Share, then choose <b>Dekat</b>. The place opens filled in, ready to save.</>,
      ]
  return (
    <Sheet title="Share from TikTok" onClose={onClose}>
      <p>{isApple() ? 'Set this up once, and you never have to copy a link again.' : 'Dekat can be in your share menu.'}</p>
      <ol className="mt-3 divide-y divide-rule">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3.5 py-3.5">
            <span className="tnum w-5 shrink-0 text-right font-bold text-muted">{i + 1}</span>
            <div className="min-w-0 flex-1">{s}</div>
          </li>
        ))}
      </ol>
      {isApple() && <p className="mt-2 text-[0.9375rem] text-muted">It opens in Safari, so Dekat needs to be connected there as well as on your Home Screen.</p>}
    </Sheet>
  )
}
