import type { SourceConfig, StorageAdapter, SyncSettings } from './types'
import { POLL_MS } from './watch'

export const WATCH_CHOICES = [0, 30, 60, 300] as const
export const MANUAL_SAVE = 'Save with Ctrl+S or the save button'

/** Kinds that sync with a remote copy (a file only with a kept handle, decided by the caller). */
export const SYNCS: SourceConfig['kind'][] = ['file', 'gist', 'github-file', 'gitlab-snippet', 'gitlab-file', 's3']

/** Poll interval for the watcher in ms; 0 → don't watch. */
export const pollOf = (cfg?: SourceConfig | null): number => {
  const w = cfg?.sync?.watch
  return w === undefined ? POLL_MS : w * 1000
}

/** Saves on its own: the adapter can (not a download) and the user didn't turn it off. */
export const autosaves = (me: { cfg: SourceConfig; adapter: StorageAdapter }): boolean =>
  me.adapter.autosave !== false && me.cfg.sync?.autosave !== false

/** Stored settings from an older or hand-edited list → valid ones, or undefined (the defaults). */
export function cleanSync(raw: unknown): SyncSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const out: SyncSettings = {}
  if (typeof r.autosave === 'boolean') out.autosave = r.autosave
  if ((WATCH_CHOICES as readonly unknown[]).includes(r.watch)) out.watch = r.watch as SyncSettings['watch']
  return Object.keys(out).length ? out : undefined
}
