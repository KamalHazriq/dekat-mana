import { useSyncExternalStore } from 'react'

/** The list stands beside the map, not over it. index.css asks the same question. */
export const BESIDE = '(min-width: 860px), (min-width: 560px) and (max-height: 500px)'
const listen = (fn: () => void) => {
  const q = matchMedia(BESIDE)
  q.addEventListener('change', fn)
  return () => q.removeEventListener('change', fn)
}
export const useBeside = () => useSyncExternalStore(listen, () => matchMedia(BESIDE).matches)
