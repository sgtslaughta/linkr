import { KIND_LABEL } from '../../storage/connect'
import { supportsFileAccess } from '../../storage/file'
import type { FirstSync } from '../../storage/setup'
import { SYNCS } from '../../storage/syncPrefs'
import type { SourceConfig } from '../../storage/types'
import type { AddKind } from '../sourceForm'

export type StepId = 'where' | 'connect' | 'check' | 'sync' | 'done'
export const STEP_LABEL: Record<StepId, string> = { where: 'Where', connect: 'Connect', check: 'Check', sync: 'Sync', done: 'Done' }

const SYNCS_DEVICES = 'Syncs across devices'
const fileBadge = () => (supportsFileAccess() ? 'Saves to the same file (Chrome/Edge)' : KIND_LABEL.file)

/** The kind tiles: order, one line, capability badges (as text). */
export const KIND_TILES = (): { kind: AddKind; desc: string; badges: string[] }[] => [
  { kind: 'gist', desc: 'A secret Gist in your GitHub account.', badges: [SYNCS_DEVICES] },
  { kind: 'github-file', desc: 'A linkr.yaml in a GitHub repository.', badges: [SYNCS_DEVICES] },
  { kind: 'gitlab-snippet', desc: 'A private snippet on GitLab or your own GitLab.', badges: [SYNCS_DEVICES] },
  { kind: 'gitlab-file', desc: 'A linkr.yaml in a GitLab project.', badges: [SYNCS_DEVICES] },
  { kind: 's3', desc: 'An object in AWS S3, MinIO or Ceph.', badges: [SYNCS_DEVICES] },
  { kind: 'idb', desc: 'Kept in this browser. Nothing leaves this device.', badges: ['This device only'] },
  { kind: 'file', desc: supportsFileAccess() ? 'A linkr.yaml on this computer or a shared drive.' : 'Open a linkr.yaml as a copy; saving downloads it.', badges: [fileBadge()] },
  { kind: 'url', desc: 'A linkr.yaml anyone can read on the web.', badges: ['Read-only'] },
]

/** Local: on this device (or a drive it sees). Remote: reachable from any device. */
export type Scope = 'local' | 'remote'
const LOCAL: AddKind[] = ['idb', 'file']
export const inScope = (kind: AddKind, scope?: Scope) => !scope || LOCAL.includes(kind) === (scope === 'local')

/** The source keeps a remote copy in sync (a file only with a File System Access handle). */
export const syncsWith = (kind: AddKind, hasHandle: boolean) => SYNCS.includes(kind) && (kind !== 'file' || hasHandle)

export const stepsFor = (kind: AddKind, hasHandle: boolean): StepId[] =>
  ['where', 'connect', 'check', ...(syncsWith(kind, hasHandle) ? (['sync'] as const) : []), 'done']

export const WATCH_LABEL: Record<number, string> = { 0: 'Off', 30: '30 s', 60: '1 min', 300: '5 min' }

/** Where a saved source lives, for lists and summaries. */
export const whereOf = (s: SourceConfig) =>
  'url' in s ? s.url : 'gistId' in s ? (s.gistId ? `gist ${s.gistId}` : 'a new secret Gist') : 'repo' in s ? `${s.owner}/${s.repo}/${s.path}` : 'snippetId' in s ? `${s.host} snippet ${s.snippetId || '(new)'}` : 'projectId' in s ? `${s.host} ${s.projectId}/${s.path}` : 'bucket' in s ? `${s.endpoint} ${s.bucket}/${s.key}` : s.kind === 'file' ? s.name : 'this device only'

/**
 * The first sync when nothing is chosen: `fresh` (no real library yet: the sample, or first run) opens what is there
 * or creates an empty one; otherwise this library is merged with what is there, or saved there.
 */
export function defaultFirstSync(kind: AddKind, remoteExists: boolean, fresh: boolean, readOnly: boolean): FirstSync {
  if (kind === 'url' || readOnly) return 'use'
  if (remoteExists) return fresh ? 'use' : 'merge'
  return fresh ? 'create' : 'replace'
}
