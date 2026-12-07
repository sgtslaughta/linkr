export interface Loaded {
  text: string
  version: string | null
}

export interface StorageAdapter {
  label: string
  canWrite: boolean
  /** false → only explicit saves write (e.g. a file that can only be downloaded). Default true. */
  autosave?: boolean
  load(): Promise<Loaded>
  save(text: string, baseVersion: string | null): Promise<{ version: string | null }>
  /** Current remote version without loading it, or null when unknown. Present → sync watches for outside changes. */
  peek?(): Promise<string | null>
  /** Ask for write access; call only from a user gesture (click, Ctrl+S). */
  requestAccess?(): Promise<boolean>
}

export type StorageErrorCode =
  | 'auth'
  | 'not-found'
  | 'network'
  | 'conflict'
  | 'readonly'
  | 'unsupported'
  /** the browser needs the user's OK (a click) before reading or writing a local file */
  | 'permission'

export class StorageError extends Error {
  constructor(
    public readonly code: StorageErrorCode,
    message: string,
    /** The HTTP status behind it, when one answered. */
    public readonly status?: number,
  ) {
    super(message)
    this.name = 'StorageError'
  }
}

/** Per-source sync choices, kept with the device's source list (never in the YAML). Absent → the defaults. */
export interface SyncSettings {
  /** false → only Ctrl+S / the save button writes. Default true. */
  autosave?: boolean
  /** Seconds between checks for outside changes; 0 → off. Default 30. */
  watch?: 0 | 30 | 60 | 300
}

interface Base {
  id: string
  name: string
  encrypted?: boolean
  sync?: SyncSettings
  /** Added read-only (Linkr may read it but not write): never written, the library opens read-only. */
  readOnly?: boolean
}

export type SourceConfig =
  | (Base & { kind: 'idb' })
  | (Base & { kind: 'file' })
  | (Base & { kind: 'url'; url: string })
  | (Base & { kind: 'gist'; gistId: string })
  | (Base & { kind: 'github-file'; owner: string; repo: string; path: string; branch: string })
  | (Base & { kind: 'gitlab-snippet'; host: string; snippetId: string })
  | (Base & { kind: 'gitlab-file'; host: string; projectId: string; path: string; branch: string })
  /** S3-compatible object storage (AWS, MinIO, Ceph RGW). Keys live in the token slot, never here. */
  | (Base & { kind: 's3'; endpoint: string; bucket: string; key: string; region: string; pathStyle: boolean })
