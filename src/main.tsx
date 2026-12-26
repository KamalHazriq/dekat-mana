import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { App, type Mode } from './App'
import { PhoneSheet } from './components/PhoneSheet'
import { UpdateNotice } from './components/UpdateNotice'
import { artifactSheet } from './data/artifact'
import type { Backend } from './data/backend'
import { bridge, takeConnectLink, type Connection } from './data/bridge'
import { keepDirectory } from './data/directory'
import { loadPictures, useTikTokCovers } from './data/pictures'
import { carryTryout, fileBackend, SAMPLE, tryout } from './data/sample'
import { clearSaved, ListStore, replaceSaved } from './data/store'
import { deviceStorage, load, save } from './lib/device'
import { takeSharedLink } from './lib/share'
import type { Cell } from './lib/places'
import './index.css'

const storage = deviceStorage()

function setup(connection: Connection | null, fromFile: boolean, starter: Cell[][] | null): { mode: Mode; backend: Backend; store: ListStore } {
  if (starter) {
    const backend = artifactSheet()
    return { mode: 'preview', backend, store: new ListStore(backend, storage, starter) }
  }
  if (connection) {
    const backend = bridge(connection)
    useTikTokCovers(backend.tiktok ?? null)
    return { mode: 'sheet', backend, store: new ListStore(backend, storage) }
  }
  // Changes wait on the phone, and go to the sheet if it is ever connected.
  if (fromFile) return { mode: 'file', backend: fileBackend, store: new ListStore(null, storage) }
  return { mode: 'sample', backend: fileBackend, store: new ListStore(null, storage && tryout(storage), SAMPLE) }
}

/** From the link in the sheet's Dekat menu. Read once, before anything is drawn. */
const linked = import.meta.env.MODE === 'artifact' ? null : takeConnectLink()
if (linked) save('connection', linked)
const carried = linked && storage ? carryTryout(storage) : 0
const greet = (n: number) => (n ? `Connected. ${n} ${n === 1 ? 'place' : 'places'} you saved will be in your sheet too` : 'Connected to your sheet')
/** A place shared to the app. */
const shared = import.meta.env.MODE === 'artifact' ? '' : takeSharedLink()

function Root({ starter }: { starter: Cell[][] | null }) {
  const [connection, setConnection] = useState<Connection | null>(() => (starter ? null : load('connection', null)))
  const [phone, setPhone] = useState(linked !== null)
  const [fromFile, setFromFile] = useState<number>(() => load('fromFile', 0))
  const [hello, setHello] = useState(linked ? greet(carried) : '')
  const parts = useMemo(() => setup(connection, fromFile > 0, starter), [connection, fromFile, starter])
  const store = useRef(parts.store)
  store.current = parts.store

  const [start, setStart] = useState(shared)

  // A connect link opened while the app is already open in this tab.
  useEffect(() => {
    const onHash = () => {
      const link = takeSharedLink()
      if (link) return setStart(link)
      const c = takeConnectLink()
      if (!c) return
      change(c)
      setPhone(true)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function change(next: Connection | null) {
    store.current.close()
    setHello(next ? greet(storage ? carryTryout(storage) : 0) : '')
    // A new code keeps the list and any unsent changes: the script's address changes when it is deployed again.
    if (storage && !next) clearSaved(storage)
    if (!next) {
      save('fromFile', null)
      setFromFile(0)
    }
    save('connection', next)
    setConnection(next)
  }

  function open(values: Cell[][], count: number) {
    store.current.close()
    if (storage) {
      replaceSaved(storage, values)
      carryTryout(storage)
    }
    const stamp = Date.now()
    save('fromFile', stamp)
    setHello(`${count} places opened`)
    setFromFile(stamp)
  }

  return (
    <>
      {!starter && <UpdateNotice />}
      <App key={`${connection ? connection.url + connection.key.slice(0, 6) : `${parts.mode}${fromFile}`}${start}`} start={start} {...parts} onConnect={change} onDisconnect={() => change(null)} onImport={open} onPhone={() => setPhone(true)} hello={hello} />
      {phone && connection && <PhoneSheet connection={connection} onClose={() => setPhone(false)} />}
    </>
  )
}

async function start() {
  let starter: Cell[][] | null = null
  if (import.meta.env.MODE === 'artifact') {
    starter = await fetch('./places.json').then((r) => r.json()).catch(() => [])
  }
  void loadPictures()
  if (!starter) setTimeout(() => void keepDirectory().catch(() => {}), 8_000)
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root starter={starter} />
    </StrictMode>,
  )
}
void start()
