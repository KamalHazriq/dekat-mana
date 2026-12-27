import { ClipboardPaste, House, Layers, Route, Send, Users } from 'lucide-react'
import { useState } from 'react'
import { Line } from './PlacePanel'
import { Sheet } from './ui'

export type Doing = 'together' | 'dayout' | 'send' | 'people'

/** Everything that is done with somebody else, or for a whole day. */
export function WithOthers({ guestOf, canShare, onDo, onHome, onLink, onClose }: {
  /** Whose list is open, when it is not one's own. */
  guestOf: string | null
  canShare: boolean
  onDo: (d: Doing) => void
  onHome: () => void
  /** Gives back what is wrong with a pasted link, or '' when it opened. */
  onLink: (text: string) => Promise<string>
  onClose: () => void
}) {
  const [wrong, setWrong] = useState('')
  async function paste() {
    let text = ''
    try {
      text = await navigator.clipboard.readText()
    } catch {
      return setWrong('Your phone did not allow pasting. Open the link itself instead.')
    }
    setWrong(await onLink(text))
  }
  const small = 'block text-[0.9375rem] text-muted'
  return (
    <Sheet title="Plan and share" onClose={onClose}>
      <ul className="-mt-2 divide-y divide-rule">
        <Line icon={<Layers className="size-6" />} onClick={() => onDo('together')}><b>Choose together</b><span className={small}>Swipe the same cards, and see what you both like</span></Line>
        <Line icon={<Route className="size-6" />} onClick={() => onDo('dayout')}><b>Plan a day out</b><span className={small}>A few places, in the order with the least driving</span></Line>
        <Line icon={<Send className="size-6" />} onClick={() => onDo('send')}><b>Send places</b><span className={small}>A copy for a friend to keep</span></Line>
        {canShare && <Line icon={<Users className="size-6" />} onClick={() => onDo('people')}><b>Share this list</b><span className={small}>One list for all of you, each with your own stars</span></Line>}
        {guestOf !== null && <Line icon={<House className="size-6" />} onClick={onHome}><b>Back to my own list</b><span className={small}>This one is {guestOf ? `${guestOf}’s` : 'a friend’s'}. You can open it again with the same link</span></Line>}
        <Line icon={<ClipboardPaste className="size-6" />} onClick={() => void paste()}><b>Open a link I was sent</b><span className={small}>Copy it first, then tap here</span></Line>
      </ul>
      <p role="alert" className="pt-1 pb-3 text-warn empty:hidden">{wrong}</p>
    </Sheet>
  )
}
