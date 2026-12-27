import { useEffect, useRef } from 'react'

/*
 * What Back closes. A place, a form and a form on top of a form each take one
 * step in the phone's history, so Back closes the top one and never leaves the
 * app with something still open.
 *
 * Several can open and close in the same moment (a menu that turns into a
 * form), so the history is brought in line once, just after.
 */
const open: { close: () => void }[] = []
let due = false
let ours = false

const depth = () => Number((history.state as { dekat?: number } | null)?.dekat) || 0

function settle() {
  due = false
  if (ours) return
  const over = depth() - open.length
  if (over > 0) {
    ours = true
    history.go(-over)
  }
  for (let n = depth() + 1; n <= open.length; n++) history.pushState({ dekat: n }, '')
}

function later() {
  if (due) return
  due = true
  setTimeout(settle, 0)
}

/** Call once, before anything opens. */
export function watchBack() {
  // Opened again on a step that was left behind: nothing is open now, so that step is the ground.
  if (depth()) history.replaceState(null, '')
  window.addEventListener('popstate', () => {
    if (ours) {
      ours = false
      return later()
    }
    while (open.length > depth()) open.pop()?.close()
  })
}

/** While `on`, Back calls `close` instead of leaving. */
export function useBack(on: boolean, close: () => void) {
  const now = useRef(close)
  now.current = close
  useEffect(() => {
    if (!on) return
    const layer = { close: () => now.current() }
    open.push(layer)
    later()
    return () => {
      const at = open.indexOf(layer)
      if (at < 0) return
      open.splice(at, 1)
      later()
    }
  }, [on])
}
