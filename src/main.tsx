import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { App, type Mode } from './App'
import { needsHomeScreen, PhoneSheet } from './components/PhoneSheet'
import { Button, Sheet } from './components/ui'
import { UpdateNotice } from './components/UpdateNotice'
import { artifactSheet } from './data/artifact'
import { goHome, isGuest, visit } from './data/aside'
import type { Backend, NewRow } from './data/backend'
import { bridge, connectLink, readConnectCode, takeConnectLink, type Connection } from './data/bridge'
import { keepDirectory } from './data/directory'
import { loadPictures, useTikTokCovers } from './data/pictures'
import { carryTryout, fileBackend, SAMPLE, tryout } from './data/sample'
import { beginList, clearSaved, ListStore, replaceSaved } from './data/store'
import { deviceStorage, load, save } from './lib/device'
import { watchBack } from './lib/layers'
import { readArrival, takeArrival, type Arrival } from './lib/pack'
import { replaces, type Replaces } from './lib/replace'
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

/** Opens a connection on this phone. A friend's list goes beside one's own; places saved while trying the app only ever go to one's own. */
function enter(c: Connection): string {
  if (isGuest(c)) {
    if (storage) visit(storage, c)
    return `This is ${c.owner || 'your friend'}’s list`
  }
  if (storage && isGuest(load<Connection | null>('connection', null))) goHome(storage)
  save('connection', c)
  return greet(storage ? carryTryout(storage) : 0)
}
const greet = (n: number) => (n ? `Connected. ${n} ${n === 1 ? 'place' : 'places'} you saved will be in your sheet too` : 'Connected to your sheet')
interface Question extends Replaces {
  link: Connection
}
/** A link never takes the place of one's own sheet or list unasked. */
const questionOn = (link: Connection): Question | null => {
  const r = replaces(storage, link)
  return r && { ...r, link }
}
const asked = linked && questionOn(linked)
const welcome = linked && !asked ? enter(linked) : ''
/** A place shared to the app. */
const shared = import.meta.env.MODE === 'artifact' ? '' : takeSharedLink()

function Root({ starter, brought }: { starter: Cell[][] | null; brought: Arrival | 'broken' | null }) {
  const [connection, setConnection] = useState<Connection | null>(() => (starter ? null : load('connection', null)))
  const [phone, setPhone] = useState(linked !== null && !asked && (!isGuest(linked) || needsHomeScreen()))
  const [question, setQuestion] = useState<Question | null>(asked)
  const [fromFile, setFromFile] = useState<number>(() => load('fromFile', 0))
  const [hello, setHello] = useState(welcome || (brought === 'broken' ? BROKEN : ''))
  const [arrival, setArrival] = useState<Arrival | null>(brought === 'broken' ? null : brought)
  const parts = useMemo(() => setup(connection, fromFile > 0, starter), [connection, fromFile, starter])
  const store = useRef(parts.store)
  store.current = parts.store

  const [start, setStart] = useState(shared)

  // A connect link opened while the app is already open in this tab.
  useEffect(() => {
    const onHash = () => {
      const link = takeSharedLink()
      if (link) return setStart(link)
      void takeArrival().then((a) => a && a !== 'broken' && setArrival(a))
      const c = takeConnectLink()
      if (!c) return
      const q = questionOn(c)
      if (q) return setQuestion(q)
      follow(c)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function follow(c: Connection) {
    change(c)
    setPhone(!isGuest(c) || needsHomeScreen())
  }

  function change(next: Connection | null) {
    store.current.close()
    // A new code keeps the list and any unsent changes: the script's address changes when it is deployed again.
    if (next) setHello(enter(next))
    else {
      setHello('')
      if (storage) clearSaved(storage)
      save('fromFile', null)
      save('connection', null)
    }
    setFromFile(load('fromFile', 0))
    setConnection(next)
  }

  function home() {
    store.current.close()
    const mine = storage ? goHome(storage) : { connection: null, fromFile: 0 }
    setHello('Back on your own list')
    setFromFile(mine.fromFile)
    setConnection(mine.connection)
  }

  /** Someone with no list yet keeps what a friend sent, and that is where their list begins. */
  function begin(rows: NewRow[]) {
    if (!storage) return setHello('This phone does not let Dekat keep places')
    store.current.close()
    beginList(storage, rows)
    carryTryout(storage)
    const stamp = Date.now()
    save('fromFile', stamp)
    setHello(`Saved ${rows.length === 1 ? rows[0].name : `${rows.length} places`}. This list is yours`)
    setFromFile(stamp)
  }

  async function openLink(text: string): Promise<string> {
    const c = readConnectCode(text)
    if (c) {
      const q = questionOn(c)
      if (q) setQuestion(q)
      else change(c)
      return ''
    }
    const m = text.match(/#(?:list|pick)=\S+/)
    const got = m && (await readArrival(m[0]))
    if (!got) return m ? BROKEN : 'What you copied is not a Dekat link. Copy the whole message, then tap here again.'
    setArrival(got)
    return ''
  }

  function open(values: Cell[][], count: number) {
    store.current.close()
    if (storage) {
      replaceSaved(storage, values)
      carryTryout(storage)
    }
    const stamp = Date.now()
    save('fromFile', stamp)
    setHello(`${count} ${count === 1 ? 'place' : 'places'} opened`)
    setFromFile(stamp)
  }

  return (
    <>
      {!starter && <UpdateNotice />}
      <App key={`${connection ? connection.url + connection.key.slice(0, 6) : `${parts.mode}${fromFile}`}${start}`} start={start} {...parts} onConnect={change} onDisconnect={() => change(null)} onImport={open} onPhone={() => setPhone(true)} hello={hello}
        arrival={arrival} onArrived={() => setArrival(null)} onLink={openLink} onBegin={begin} onHome={home} guestOf={isGuest(connection) ? connection!.owner! : null}
        linkFor={(key, owner) => (connection ? connectLink({ url: connection.url, key, owner }) : '')}
      />
      {phone && connection && <PhoneSheet connection={connection} onClose={() => setPhone(false)} />}
      {question && <Switch question={question} onStay={() => setQuestion(null)} onSwitch={() => { setQuestion(null); follow(question.link) }} />}
    </>
  )
}

/** Asked when a link would connect another sheet. Closing it changes nothing. */
function Switch({ question: { waiting, sheet }, onStay, onSwitch }: { question: Question; onStay: () => void; onSwitch: () => void }) {
  return (
    <Sheet
      title={sheet ? 'Change to another sheet?' : 'Connect this sheet?'} onClose={onStay}
      footer={
        <div className="grid gap-2">
          <Button look="main" className="w-full" onClick={onStay}>{sheet ? 'Keep my sheet' : 'Not now'}</Button>
          <Button className="w-full" onClick={onSwitch}>{sheet ? 'Change to the other sheet' : 'Connect it'}</Button>
        </div>
      }
    >
      <p>{sheet ? 'The link you opened is for another sheet than the one connected now. That one would take its place on this phone.' : 'The link you opened connects a sheet. It would take the place of the list on this phone.'}</p>
      {waiting > 0 && <p className="mt-3 font-bold">{waiting === 1 ? '1 change on this phone has not been sent yet. It would go' : `${waiting} changes on this phone have not been sent yet. They would go`} to {sheet ? 'the other' : 'that'} sheet.</p>}
      <p className="mt-3 text-muted">Only do this if you made the link yourself, with the Dekat menu in your own sheet.</p>
    </Sheet>
  )
}

const BROKEN = 'That link is not complete. Ask for it again'

async function start() {
  let starter: Cell[][] | null = null
  if (import.meta.env.MODE === 'artifact') {
    starter = await fetch('./places.json').then((r) => r.json()).catch(() => [])
  }
  void loadPictures()
  const brought = starter ? null : await takeArrival()
  if (!starter) setTimeout(() => void keepDirectory().catch(() => {}), 8_000)
  watchBack()
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root starter={starter} brought={brought} />
    </StrictMode>,
  )
}
void start()
