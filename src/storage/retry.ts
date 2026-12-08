/** Save retries after a network failure: when the browser comes online, and with backoff while it claims to be. */
const RETRY_MS = 30_000
const RETRY_MAX_MS = 5 * 60_000

let timer: ReturnType<typeof setTimeout> | undefined
let retries = 0
let onlineHooked = false
let onlineRetry: () => void = () => {}

/** A retry armed for one session must never fire a save on the next. */
export function stopRetry(): void {
  clearTimeout(timer)
  retries = 0
}

/** Run `retry` later (replacing any armed one). */
export function retryLater(retry: () => void): void {
  clearTimeout(timer)
  if (navigator.onLine) timer = setTimeout(retry, Math.min(RETRY_MS * 2 ** retries++, RETRY_MAX_MS))
  onlineRetry = retry
  if (onlineHooked) return
  onlineHooked = true
  window.addEventListener(
    'online',
    () => {
      onlineHooked = false
      clearTimeout(timer)
      onlineRetry()
    },
    { once: true },
  )
}
