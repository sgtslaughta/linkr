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
/** A problem (source missing, change unreadable) is reported after this many checks in a row hit it. */
const REPORT_AFTER = 3

/** What the watcher needs from a session. Peeks run outside the save queue: they never block a save. */
export interface WatchTarget {
  peek(): Promise<string | null>
  /** The version we hold; undefined → don't check now (nothing loaded, conflict open, …). */
  known(): string | null | undefined
  /** The source moved to `version`: bring it in (load, merge, save). Rejects when it can't be read. */
  changed(version: string): Promise<void>
  /** A problem that persisted for several checks, or null once a check succeeds again. */
  problem(message: string | null): void
}

let target: WatchTarget | null = null
let pollMs = POLL_MS
let timer: ReturnType<typeof setInterval> | undefined
let period = 0
let failures = 0
/** Checks in a row that hit a problem worth reporting (not-found, unreadable change). */
let troubled = 0
let reported = false
let busy = false
let lastPeek = -Infinity

const visible = () => document.visibilityState === 'visible'
const want = () => (failures >= BACKOFF_AFTER ? Math.max(BACKOFF_MS, pollMs) : pollMs)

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

/** Tally one check. `report` → a problem worth telling the user about once it persists. */
function settle(t: WatchTarget, ok: boolean, report?: string) {
  failures = ok ? 0 : failures + 1
  if (want() !== period) arm()
  if (report !== undefined) {
    if (++troubled !== REPORT_AFTER) return
    reported = true
    return t.problem(report)
  }
  if (!ok) return // a network blip neither reports nor clears a problem
  troubled = 0
  if (!reported) return
  reported = false
  t.problem(null)
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** One check: peek; if the source moved (and our own version didn't meanwhile), bring the change in. */
async function check(t: WatchTarget) {
  const before = t.known()
  if (before === undefined) return
  busy = true
  lastPeek = Date.now()
  try {
    let now: string | null
    try {
      now = await withTimeout(t.peek())
    } catch (e) {
      if (t !== target) return
      const gone = e instanceof StorageError && e.code === 'not-found'
      return settle(t, false, gone ? message(e) : undefined)
    }
    if (t !== target) return
    // a save of ours landed during the peek: `now` may predate it, so it says nothing (next tick will)
    if (now !== null && now !== before && t.known() === before) {
      try {
        await t.changed(now)
      } catch (e) {
        if (t === target) settle(t, false, message(e))
        return
      }
    }
    if (t === target) settle(t, true)
  } finally {
    if (t === target) busy = false
  }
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

/** Watch `t` from now on (replacing any earlier watch), polling every `every` ms; null stops watching. */
export function watchRemote(t: WatchTarget | null, every = POLL_MS): void {
  target = t
  pollMs = every
  failures = troubled = 0
  reported = busy = false
  lastPeek = -Infinity
  arm()
}
