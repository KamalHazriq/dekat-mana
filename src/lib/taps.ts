let at = { x: -1, y: -1 }
if (typeof document !== 'undefined') document.addEventListener('pointerdown', (e) => { at = { x: e.clientX, y: e.clientY } }, { capture: true, passive: true })

/**
 * Call when a tap opens or closes something, and puts something else under the finger. The second of two quick
 * taps would press whatever just appeared there, so one on the same spot is
 * dropped for a moment. A tap anywhere else is meant, and goes through.
 */
export function dropSecondTap() {
  const { x, y } = at
  const drop = (e: MouseEvent) => {
    // A key press is a click too, from nowhere.
    if (e.detail === 0 || Math.hypot(e.clientX - x, e.clientY - y) > 30) return
    e.preventDefault()
    e.stopPropagation()
  }
  document.addEventListener('click', drop, true)
  setTimeout(() => document.removeEventListener('click', drop, true), 300)
}
