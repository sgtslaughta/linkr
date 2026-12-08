const EVENT = 'linkr:welcome'

/** Ask App to open Welcome ("Get started") from anywhere, e.g. a toast action. */
export const requestWelcome = () => window.dispatchEvent(new Event(EVENT))
export const onWelcomeRequest = (fn: () => void) => {
  window.addEventListener(EVENT, fn)
  return () => window.removeEventListener(EVENT, fn)
}

const UNLOCK = 'linkr:unlock'

/** Ask Shell to open the passphrase dialog from anywhere (sidebar, stats, header of a locked library). */
export const requestUnlock = () => window.dispatchEvent(new Event(UNLOCK))
export const onUnlockRequest = (fn: () => void) => {
  window.addEventListener(UNLOCK, fn)
  return () => window.removeEventListener(UNLOCK, fn)
}

const APPEARANCE = 'linkr:appearance'

/** Ask Shell to open the Appearance panel over the library (Settings → Appearance: "Open the Appearance panel"). */
export const requestAppearance = () => window.dispatchEvent(new Event(APPEARANCE))
export const onAppearanceRequest = (fn: () => void) => {
  window.addEventListener(APPEARANCE, fn)
  return () => window.removeEventListener(APPEARANCE, fn)
}
