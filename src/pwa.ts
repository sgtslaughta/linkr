import { registerSW } from 'virtual:pwa-register'

let apply: (() => Promise<void>) | undefined

/** Register the service worker (production only); `onUpdate` fires when a new version is waiting. */
export function registerPwa(onUpdate: () => void): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  apply = registerSW({ onNeedRefresh: onUpdate })
}

/** Activate the waiting worker and reload. */
export const reloadForUpdate = () => void apply?.()
