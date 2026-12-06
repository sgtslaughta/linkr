/** Polls the active source for outside changes while the tab is visible (shared files, buckets). */
export const POLL_MS = 30_000
/** After this many failed checks in a row, poll less often until one succeeds. */
const BACKOFF_AFTER = 3
export const BACKOFF_MS = 120_000

/** Resolves false when the check failed (network, auth, …): failures are counted, never shown. */
type Check = () => Promise<boolean>

let check: Check | null = null
let timer: ReturnType<typeof setInterval> | undefined
let period = 0
let failures = 0

const visible = () => document.visibilityState === 'visible'

function arm() {
  clearInterval(timer)
  timer = undefined
  period = failures >= BACKOFF_AFTER ? BACKOFF_MS : POLL_MS
  if (check && visible()) timer = setInterval(run, period)
}

function run() {
  const c = check
  if (!c) return
  void c().then(
    (ok) => {
      if (c !== check) return
      failures = ok ? 0 : failures + 1
      const want = failures >= BACKOFF_AFTER ? BACKOFF_MS : POLL_MS
      if (want !== period) arm()
    },
    () => {},
  )
}

// once per page, even when this module is hot-reloaded
const g = globalThis as { linkrWatchHooked?: boolean; linkrWatchRun?: () => void; linkrWatchArm?: () => void }
g.linkrWatchRun = run
g.linkrWatchArm = arm
if (!g.linkrWatchHooked) {
  g.linkrWatchHooked = true
  document.addEventListener('visibilitychange', () => {
    g.linkrWatchArm?.()
    if (visible()) g.linkrWatchRun?.()
  })
  window.addEventListener('focus', () => g.linkrWatchRun?.())
}

/** Watch with `c` from now on (replacing any earlier watch); null stops watching. */
export function watchRemote(c: Check | null): void {
  check = c
  failures = 0
  arm()
}
