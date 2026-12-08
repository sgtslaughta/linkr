import type { Conflict } from '../model/merge'
import type { Collection } from '../model/types'
import type { SourceConfig, StorageAdapter } from './types'

export interface Session {
  cfg: SourceConfig
  passphrase?: string
  adapter: StorageAdapter
  /** cfg.encrypted, or anything we loaded was an envelope: never write it back as plaintext. */
  encrypted: boolean
  /** Last-synced collection = merge base. null → nothing trustworthy loaded yet; never save. */
  base: Collection | null
  /** `base` exactly as the source stores it (maybe encrypted); null → serialize `base`. */
  raw: string | null
  version: string | null
  syncedRev: number
  /** An encrypted write reached the source: the session may never fall back to plain. */
  sealed?: boolean
  /** The cached entry was unreadable and couldn't be set aside: leave it untouched. */
  keepCache?: boolean
}
export interface Pending {
  merged: Collection
  conflicts: Conflict[]
  base: Collection
  theirs: Collection
  theirsRaw: string
  version: string | null
  rev: number
  chosen: Record<string, 'mine' | 'theirs'>
}
