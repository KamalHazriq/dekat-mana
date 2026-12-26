import { useId, useState } from 'react'
import { readConnectCode, type Connection } from '../data/bridge'
import { Button, field, Sheet } from './ui'

export function ConnectForm({ onConnect }: { onConnect: (c: Connection) => void }) {
  const id = useId()
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const c = readConnectCode(text)
        if (c) onConnect(c)
        else setWrong(true)
      }}
    >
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
      <Button type="submit" look="go" className="mt-4 min-h-13 w-full" disabled={!text.trim()}>Connect my sheet</Button>
    </form>
  )
}

export function ConnectSheet({
  connected, waiting, onConnect, onDisconnect, onClose,
}: {
  connected: boolean
  waiting: number
  onConnect: (c: Connection) => void
  onDisconnect: () => void
  onClose: () => void
}) {
  const [sure, setSure] = useState(false)
  return (
    <Sheet title={connected ? 'Your sheet' : 'Connect your sheet'} onClose={onClose}>
      <ConnectForm onConnect={onConnect} />
      {connected && (
        <div className="mt-6 border-t border-rule pt-4">
          <p className="text-muted">
            Disconnecting removes the code and the saved list from this phone. Your sheet is not changed.
            {waiting > 0 && ` ${waiting} ${waiting === 1 ? 'change has' : 'changes have'} not been sent yet and will be lost.`}
          </p>
          <Button className="mt-3 w-full" onClick={() => (sure ? onDisconnect() : setSure(true))}>
            {sure ? 'Tap again to disconnect' : 'Disconnect this phone'}
          </Button>
        </div>
      )}
    </Sheet>
  )
}
