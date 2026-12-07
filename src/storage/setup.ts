import { emptyCollection, type Collection } from '../model/types'
import { useLibrary } from '../store/library'
import { activate, activeSource, encode, explain, openDraft, openFileCopy, remember, saveDraftHere, unlock, type Draft } from './connect'
import { setFileHandle, type FileHandle } from './file'
import { createAdapter } from './registry'
import { listSources, writeCache } from './sources'
import { flush } from './sync'
import type { SourceConfig, SyncSettings } from './types'

/**
 * How the first sync goes. merge: 3-way with an empty base (the union of both). use: open what is there.
 * replace: write the current library there. create: the source is empty; write a new, empty library there.
 */
export type FirstSync = 'merge' | 'use' | 'replace' | 'create'

export interface FinishOpts {
  /** File kind with File System Access: the picked handle. */
  handle?: FileHandle
  /** File kind without it: the picked file's name and text (opened as a browser copy). */
  file?: { name: string; text: string; created?: boolean }
  /** 'use': switch without saving the open library's unsaved edits (they stay in this device's cache). */
  leaveUnsaved?: boolean
}

const isNew = (cfg: SourceConfig) => (cfg.kind === 'gist' && !cfg.gistId) || (cfg.kind === 'gitlab-snippet' && !cfg.snippetId)

/** Write `seed` where nothing is yet (never over something: version null), then open it. */
async function createAt(d: Draft, seed: Collection) {
  if (isNew(d.cfg)) return openDraft(d, seed)
  try {
    await createAdapter(d.cfg, d.token ?? null).save(await encode(seed, d.passphrase), null)
  } catch (e) {
    throw new Error(explain(e, d.cfg), { cause: e })
  }
  await openDraft(d)
}

/**
 * Merge: the current library becomes an unsaved draft on an empty base in the new source's device copy, so
 * opening it 3-way merges with what the source holds (conflicts go to the usual dialog) and saves the result.
 */
async function mergeInto(d: Draft) {
  const mine = useLibrary.getState().collection
  await flush()
  await remember(d.cfg, d.token, d.passphrase)
  await writeCache(d.cfg.id, await encode(mine, d.passphrase), null, await encode(emptyCollection(), d.passphrase))
  await activate(d.cfg)
}

/** Finish the setup wizard: store the source and run the chosen first sync. Throws a token-free message. */
export async function finishSetup(d: Draft, how: FirstSync, opts: FinishOpts = {}): Promise<void> {
  if (opts.file) {
    await openFileCopy(opts.file.name, opts.file.text, undefined, opts.leaveUnsaved, opts.file.created)
    // an encrypted copy opens locked: unlock it with the passphrase Check verified (kept for this session only)
    if (d.passphrase) await unlock(d.passphrase, false)
    return
  }
  if (opts.handle) await setFileHandle(d.cfg.id, opts.handle)
  if (how === 'merge') return mergeInto(d)
  if (how === 'use') return openDraft(d, undefined, opts.leaveUnsaved)
  if (how === 'replace') return saveDraftHere(d)
  return createAt(d, emptyCollection())
}

/** Change a saved source's sync settings; the active one reopens with them (pending edits are saved first). */
export async function setSourceSync(cfg: SourceConfig, sync: SyncSettings): Promise<void> {
  // the stored config, not the caller's copy: it may have learned something meanwhile (e.g. encrypted)
  const now = (await listSources()).find((s) => s.id === cfg.id) ?? cfg
  const next = { ...now, sync: now.readOnly ? { ...sync, autosave: false } : sync }
  await remember(next)
  if (activeSource()?.id === cfg.id) await activate(next)
}

/** Rename a saved source on this device. */
export const renameSource = (cfg: SourceConfig, name: string): Promise<void> => remember({ ...cfg, name: name.trim() || cfg.name })

/** "Sync now" for the active source: save pending edits, then reload and merge what it holds. */
export async function syncActiveNow(): Promise<void> {
  const cfg = activeSource()
  if (cfg) await activate(cfg)
}

