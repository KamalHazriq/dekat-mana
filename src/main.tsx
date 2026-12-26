import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { App, type Mode } from './App'
import { UpdateNotice } from './components/UpdateNotice'
import { artifactSheet } from './data/artifact'
import type { Backend } from './data/backend'
import { bridge, type Connection } from './data/bridge'
import { SAMPLE, sampleBackend } from './data/sample'
import { clearSaved, ListStore } from './data/store'
import { deviceStorage, load, save } from './lib/device'
import type { Cell } from './lib/places'
import './index.css'

const storage = deviceStorage()

function setup(connection: Connection | null, starter: Cell[][] | null): { mode: Mode; backend: Backend; store: ListStore } {
  if (starter) {
    const backend = artifactSheet()
    return { mode: 'preview', backend, store: new ListStore(backend, storage, starter) }
  }
  if (connection) {
    const backend = bridge(connection)
    return { mode: 'sheet', backend, store: new ListStore(backend, storage) }
  }
  const backend = sampleBackend()
  // Sample places are never saved to the phone, so they cannot mix with a real list.
  return { mode: 'sample', backend, store: new ListStore(backend, null, SAMPLE) }
}

function Root({ starter }: { starter: Cell[][] | null }) {
  const [connection, setConnection] = useState<Connection | null>(() => (starter ? null : load('connection', null)))
  const parts = useMemo(() => setup(connection, starter), [connection, starter])

  function change(next: Connection | null) {
    // The same sheet with a new key keeps its list and any unsent changes. Another sheet starts clean.
    if (storage && next?.url !== connection?.url) clearSaved(storage)
    save('connection', next)
    setConnection(next)
  }

  return (
    <>
      {!starter && <UpdateNotice />}
      <App key={connection ? connection.url + connection.key.slice(0, 6) : parts.mode} {...parts} onConnect={change} onDisconnect={() => change(null)} />
    </>
  )
}

async function start() {
  let starter: Cell[][] | null = null
  if (import.meta.env.MODE === 'artifact') {
    starter = await fetch('./places.json').then((r) => r.json()).catch(() => [])
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root starter={starter} />
    </StrictMode>,
  )
}
void start()
