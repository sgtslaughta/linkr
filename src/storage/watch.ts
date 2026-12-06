import { StorageError } from './types'

/** Polls the active source for outside changes while the tab is visible (shared files, buckets). */
export const POLL_MS = 30_000
/** After this many failed checks in a row, poll less often until one succeeds. */
const BACKOFF_AFTER = 3
export const BACKOFF_MS = 120_000
/** A peek slower than this counts as failed (a stalled share or endpoint). */
export const PEEK_TIMEOUT_MS = 10_000
/** Focus and visibility checks: at most one per this long since the last peek. */
const NUDGE_MS = 10_000
/** The source is reported missing after this many not-found peeks in a row. */
const LOST_AFTER = 3

/** What the watcher needs from a session. Peeks run outside the save queue: they never block a save. */
export interface WatchTarget {
  peek(): Promise<string | null>
  /** The version we hold; undefined → don't check now (nothing loaded, conflict open, …). */
  known(): string | null | undefined
  /** The source moved to `version`: bring it in (load, merge, save). */
  changed(version: string): void
  /** The source has been missing for several checks. */
  lost(message: string): void
}

let target: WatchTarget | null = null
let timer: ReturnType<typeof setInterval> | undefined
let period = 0
let failures = 0
let missing = 0
let busy = false
let lastPeek = -Infinity

const visible = () => document.visibilityState === 'visible'
const want = () => (failures >= BACKOFF_AFTER ? BACKOFF_MS : POLL_MS)

function arm() {
  clearInterval(timer)
  timer = undefined
  period = want()
  if (target && visible()) timer = setInterval(run, period)
}

function withTimeout<T>(p: Promise<T>): Promise<T> {
  let id: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    id = setTimeout(() => reject(new StorageError('network', 'Timed out')), PEEK_TIMEOUT_MS)
  })
  return Promise.race([p, late]).finally(() => clearTimeout(id))
}

/** One check: quiet on failure, counted toward backoff (and not-found toward `lost`). */
async function check(t: WatchTarget) {
  if (t.known() === undefined) return
  busy = true
  lastPeek = Date.now()
  let now: string | null = null
  let error: unknown = null
  try {
    now = await withTimeout(t.peek())
  } catch (e) {
    error = e ?? new Error('Peek failed')
  }
  if (t !== target) return
  busy = false
  const gone = error instanceof StorageError && error.code === 'not-found'
  failures = error ? failures + 1 : 0
  missing = gone ? missing + 1 : 0
  if (want() !== period) arm()
  if (gone && missing === LOST_AFTER) return t.lost((error as Error).message)
  const known = t.known()
  if (!error && now !== null && known !== undefined && now !== known) t.changed(now)
}

function run(nudge = false) {
  if (!target || busy || (nudge && Date.now() - lastPeek < NUDGE_MS)) return
  void check(target)
}

// once per page, even when this module is hot-reloaded
const g = globalThis as { linkrWatchHooked?: boolean; linkrWatchRun?: typeof run; linkrWatchArm?: () => void }
g.linkrWatchRun = run
g.linkrWatchArm = arm
if (!g.linkrWatchHooked) {
  g.linkrWatchHooked = true
  document.addEventListener('visibilitychange', () => {
    g.linkrWatchArm?.()
    if (visible()) g.linkrWatchRun?.(true)
  })
  window.addEventListener('focus', () => g.linkrWatchRun?.(true))
}

/** Watch `t` from now on (replacing any earlier watch); null stops watching. */
export function watchRemote(t: WatchTarget | null): void {
  target = t
  failures = missing = 0
  busy = false
  lastPeek = -Infinity
  arm()
}
