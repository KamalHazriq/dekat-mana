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
  if (!ready) return null
  return (
    <div className="on-page mx-auto max-w-[560px] px-4 pt-3">
      <button type="button" onClick={() => void updateServiceWorker(true)} className="min-h-12 w-full rounded-ui bg-panel px-4 text-left text-link">
        A new version is ready. Tap to update.
      </button>
    </div>
  )
}
