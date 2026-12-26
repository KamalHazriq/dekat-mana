import { useId, useState } from 'react'
import { readConnectCode, type Connection } from '../data/bridge'
import { Button, field } from './ui'

export function ConnectForm({ onConnect }: { onConnect: (c: Connection) => void }) {
  const id = useId()
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)

  function connect() {
    const c = readConnectCode(text)
    if (c) onConnect(c)
    else setWrong(true)
  }

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block">Connect code</label>
      <textarea
        id={id}
        rows={3}
        className={`${field} block py-2.5 break-all`}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setWrong(false)
        }}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-invalid={wrong}
      />
      <p aria-live="polite" className="mt-1.5 text-[0.9375rem] text-warn empty:hidden">
        {wrong && 'That is not a connect code. Copy all of it: it starts with “dekat:”.'}
      </p>
      <p className="mt-1.5 text-[0.9375rem] text-muted">
        In your Google Sheet, open the Dekat menu and choose “Show connect code”. The code stays on this phone.
      </p>
      <Button look="main" className="mt-4 w-full" disabled={!text.trim()} onClick={connect}>Connect my sheet</Button>
    </div>
  )
}
