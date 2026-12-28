import { useRegisterSW } from 'virtual:pwa-register/react'

/** A new version waits until it is asked for, so the page never reloads under a half-typed place. */
export function UpdateNotice() {
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void reg?.update().catch(() => {})
      })
    },
  })
  // The box is there before the words are, or a screen reader does not say them.
  return (
    <div role="status">{ready && <button
      type="button"
      onClick={() => void updateServiceWorker(true)}
      className="lift arrive fixed left-1/2 z-30 min-h-12 -translate-x-1/2 w-max max-w-[calc(100vw-1.5rem)] rounded-ui bg-ink px-5 font-bold text-bg"
      style={{ top: 'calc(max(0.75rem, env(safe-area-inset-top)) + 4.25rem)' }}
    >
      New version ready. Tap to update
    </button>}</div>
  )
}
