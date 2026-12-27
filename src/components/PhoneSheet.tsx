import { Check, Copy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { renderSVG } from 'uqr'
import { connectLink, writeConnectCode, type Connection } from '../data/bridge'
import { Button, Sheet } from './ui'

const onPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600
export const installed = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** After connecting on one device: how to bring in the phone, or the app on its Home Screen. */
export const needsHomeScreen = () => onPhone() && !installed()

export function PhoneSheet({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  return needsHomeScreen() ? <ToHomeScreen connection={connection} onClose={onClose} /> : <ScanMe connection={connection} onClose={onClose} />
}

function ScanMe({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const svg = useMemo(() => renderSVG(connectLink(connection), { ecc: 'L', border: 2 }), [connection])
  return (
    <Sheet title="Connect a phone" onClose={onClose}>
      <p>Point the phone’s camera at this and open the link.</p>
      <div className="mx-auto my-5 w-full max-w-72 overflow-hidden rounded-ui bg-white [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" role="img" aria-label="Code to scan" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="text-[0.9375rem] text-muted">Anyone who scans it can read and change your list, so only show it to people you share the list with.</p>
      <CopyCode connection={connection} className="mt-4 w-full" />
    </Sheet>
  )
}

/** On an iPhone, the app on the Home Screen keeps its own storage, so Safari's connection does not carry over. */
function ToHomeScreen({ connection, onClose }: { connection: Connection; onClose: () => void }) {
  const step = 'flex gap-3.5 py-3.5'
  const no = 'tnum w-5 shrink-0 text-right font-bold text-muted'
  return (
    <Sheet title={connection.owner === undefined ? 'Connected. One more thing' : `You are on ${connection.owner || 'your friend'}’s list`} onClose={onClose}>
      <p>{connection.owner === undefined ? 'Dekat works best from your Home Screen, and it has to be connected there too.' : 'Add places, and give your own stars. To keep it on your Home Screen, it has to be connected there too.'}</p>
      <ol className="mt-3 divide-y divide-rule">
        <li className={step}><span className={no}>1</span><div className="flex-1">Copy your connect code.<CopyCode main connection={connection} className="mt-2.5 w-full" /></div></li>
        <li className={step}><span className={no}>2</span><p className="flex-1">If Dekat is not on your Home Screen yet, tap Share, then Add to Home Screen.</p></li>
        <li className={step}><span className={no}>3</span><p className="flex-1">Open Dekat from the Home Screen, tap Connect my Google Sheet, then Paste.</p></li>
      </ol>
    </Sheet>
  )
}

function CopyCode({ connection, main = false, className }: { connection: Connection; main?: boolean; className: string }) {
  const [state, setState] = useState<'' | 'copied' | 'failed'>('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(writeConnectCode(connection))
      setState('copied')
    } catch {
      setState('failed')
    }
  }
  return (
    <>
      <Button look={main ? 'main' : 'plain'} className={className} onClick={copy}>
        {state === 'copied' ? <><Check className="size-5" aria-hidden="true" /> Copied</> : <><Copy className="size-5" aria-hidden="true" /> Copy the code</>}
      </Button>
      {state === 'failed' && (
        <textarea readOnly rows={3} aria-label="Connect code" onFocus={(e) => e.target.select()} value={writeConnectCode(connection)} className="mt-2.5 w-full rounded-ui bg-panel p-3 text-[0.875rem] break-all" />
      )}
    </>
  )
}
