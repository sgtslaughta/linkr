import { registerSW } from 'virtual:pwa-register'

let apply: (() => Promise<void>) | undefined

/** Register the service worker (production only); `onUpdate` fires when a new version is waiting. */
export function registerPwa(onUpdate: () => void): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  apply = registerSW({
    onNeedRefresh: onUpdate,
    // A pinned tab or installed app is never navigated: look for a new version hourly while visible.
    onRegisteredSW: (_url, r) =>
      r && setInterval(() => document.visibilityState === 'visible' && navigator.onLine && r.update().catch(() => {}), 60 * 60 * 1000),
  })
}

/** Activate the waiting worker and reload. */
export const reloadForUpdate = () => void apply?.()
