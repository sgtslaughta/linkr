const EVENT = 'linkr:welcome'

/** Ask App to open Welcome ("Get started") from anywhere, e.g. a toast action. */
export const requestWelcome = () => window.dispatchEvent(new Event(EVENT))
export const onWelcomeRequest = (fn: () => void) => {
  window.addEventListener(EVENT, fn)
  return () => window.removeEventListener(EVENT, fn)
}
