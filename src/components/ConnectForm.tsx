import { ClipboardPaste } from 'lucide-react'
import { useId, useState } from 'react'
import { readConnectCode, type Connection } from '../data/bridge'
import { Button, field } from './ui'

export function ConnectForm({ onConnect }: { onConnect: (c: Connection) => void }) {
  const id = useId()
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState('')

  function connect(code: string) {
    const c = readConnectCode(code)
    if (c) onConnect(c)
    else setWrong('That is not a connect code. Copy all of it: it starts with “dekat:”.')
  }

  async function paste() {
    setWrong('')
    try {
      const got = await navigator.clipboard.readText()
      setText(got.slice(0, 2000))
      connect(got)
    } catch {
      setWrong('Your phone did not allow pasting. Press and hold in the box below, then choose Paste.')
    }
  }

  return (
    <div>
      <p className="text-muted">
        On a computer, open your Google Sheet and choose Dekat, then Connect a phone, in the top menu. It gives you a code to scan or copy.
      </p>
      {'clipboard' in navigator && (
        <Button look="main" className="mt-4 w-full" onClick={paste}>
          <ClipboardPaste className="size-5" aria-hidden="true" /> Paste the code
        </Button>
      )}
      <label htmlFor={id} className="mt-5 mb-1.5 block font-semibold">Connect code</label>
      <textarea
        id={id}
        rows={3}
        className={`${field} block py-2.5 break-all`}
        value={text}
        placeholder="dekat:…"
        onChange={(e) => {
          setText(e.target.value)
          setWrong('')
        }}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={wrong !== ''}
      />
      <p role="alert" className="mt-1.5 text-[0.9375rem] text-warn empty:hidden">{wrong}</p>
      <Button className="mt-3 w-full" disabled={!text.trim()} onClick={() => connect(text)}>Connect my sheet</Button>
    </div>
  )
}
