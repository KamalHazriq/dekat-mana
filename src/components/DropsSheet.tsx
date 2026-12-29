import type { Point } from '../lib/geo'
import type { Site } from '../lib/links'
import type { Candidate, Drop } from '../data/backend'
import type { Filled } from '../data/autofill'
import { Sheet } from './ui'

/** A shared link that needs a person. */
export interface Asking {
  drop: Drop
  site: Site
  /** What was read. Null when the post could not be read, and then only a name typed by hand helps. */
  filled: Filled | null
  /** Its cover picture, when there is one. */
  cover?: string
}

/** A shared link that went on the list by itself. */
export interface Settled {
  drop: Drop
  /** The place it became, or the one that was on the list already. */
  id: string
  name: string
  area: string
  /** It was on the list before, so nothing was added. */
  before: boolean
}

export interface Pick {
  name: string
  spot: Candidate | null
}

/** Links shared from other apps: what became of them, and what is still to be picked. */
export function DropsSheet(props: {
  /** How many are still being read. */
  reading: number
  asking: Asking[]
  settled: Settled[]
  near: Point | null
  /** Puts one place, or several of one post, on the list. */
  onAdd: (a: Asking, picks: Pick[]) => void
  /** Opens the form with this link, to type the name. */
  onType: (a: Asking) => void
  /** Throws the link away. */
  onSkip: (a: Asking) => void
  onUndo: (s: Settled) => void
  onOpen: (id: string) => void
  onClose: () => void
}) {
  return <Sheet title="From your links" onClose={props.onClose}>{null}</Sheet>
}
