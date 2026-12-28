import { useSyncExternalStore, type PointerEvent } from 'react'

/**
 * The place the mouse rests on, in the list or on the map, so the two can point at each other.
 * It lives outside the page, and lines are marked by hand, so that moving a mouse draws nothing else again.
 */
let hot = ''
const hearers = new Set<() => void>()
const lineOf = (id: string) => (id ? document.querySelector(`[data-place="${CSS.escape(id)}"]`) : null)
export function setHot(id: string) {
  if (id === hot) return
  lineOf(hot)?.removeAttribute('data-hot')
  hot = id
  lineOf(hot)?.setAttribute('data-hot', '')
  hearers.forEach((fn) => fn())
}
function onHot(fn: () => void) {
  hearers.add(fn)
  return () => {
    hearers.delete(fn)
  }
}
export const useHot = () => useSyncExternalStore(onHot, () => hot)

/** A list that scrolls under a still mouse passes many lines by. Only the one it rests on counts. */
const REST = 90
let wait: ReturnType<typeof setTimeout> | undefined
let over = ''
function rest(id: string) {
  if (id === over) return
  over = id
  clearTimeout(wait)
  setHot('')
  if (id) wait = setTimeout(() => setHot(id), REST)
}
/** Given to the list once, for all its lines. A finger has no resting place, so only a mouse counts. */
export const pointing = {
  onPointerOver: (e: PointerEvent) => e.pointerType === 'mouse' && rest((e.target as Element).closest<HTMLElement>('[data-place]')?.dataset.place ?? ''),
  onPointerLeave: () => rest(''),
}
