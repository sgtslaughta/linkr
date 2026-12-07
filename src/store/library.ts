import { create } from 'zustand'
import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer'
import { emptyCollection, type Collection, type Id } from '../model/types'
import { purgeExpired } from '../model/trash'
import { toast } from '../ui/kit/toastStore'

enablePatches()

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'unsaved' | 'offline' | 'conflict' | 'error' | 'locked'

interface Entry {
  patches: Patch[]
  inverse: Patch[]
}

const CAP = 200

export interface LibraryState {
  collection: Collection
  readOnly: boolean
  rev: number
  selection: { groupId: Id | null; linkId: Id | null }
  status: SaveStatus
  statusMessage: string
  /** A source is opening with no copy on this device yet: the list is a skeleton until it loads. */
  loading: boolean
  /** Opening the source failed and there is no copy to show: edits wait until it opens. */
  openFailed: boolean
  canUndo: boolean
  canRedo: boolean
  load(c: Collection, readOnly?: boolean): void
  edit(recipe: (draft: Collection) => void): void
  undo(): void
  redo(): void
  /** The undo history's length now: a mark for squash and rollback (staged edits, e.g. a group's appearance). */
  mark(): number
  /** Every edit since `mark` becomes one undo step. */
  squash(mark: number): void
  /** Reverts every edit since `mark`, leaving no redo for them. */
  rollback(mark: number): void
  select(sel: Partial<LibraryState['selection']>): void
  setStatus(s: SaveStatus, message?: string): void
  setLoading(on: boolean): void
  setOpenFailed(on: boolean): void
}

let told = false
let past: Entry[] = []
let future: Entry[] = []
const flags = () => ({ canUndo: past.length > 0, canRedo: future.length > 0 })

export const useLibrary = create<LibraryState>((set, get) => ({
  collection: emptyCollection(),
  readOnly: false,
  rev: 0,
  selection: { groupId: null, linkId: null },
  status: 'idle',
  statusMessage: '',
  loading: false,
  openFailed: false,
  canUndo: false,
  canRedo: false,
  load(c, readOnly = false) {
    past = []
    future = []
    told = false
    // expired Trash entries go on load; not an undo step, saved with the next save
    set({ collection: purgeExpired(c, new Date()), readOnly, loading: false, openFailed: false, ...flags() })
  },
  edit(recipe) {
    const { readOnly, collection, rev, loading, openFailed } = get()
    if (loading || openFailed) {
      // nothing to edit until the source has opened: say so once, so programmatic edits are not silent
      if (!told) {
        told = true
        toast.info(`${BLOCKED}.`)
      }
      return
    }
    if (readOnly) return
    const [next, patches, inverse] = produceWithPatches(collection, recipe)
    if (!patches.length) return
    past.push({ patches, inverse })
    if (past.length > CAP) past.shift()
    future = []
    set({ collection: next, rev: rev + 1, ...flags() })
  },
  undo() {
    const e = past.pop()
    if (!e) return
    future.push(e)
    const { collection, rev } = get()
    set({ collection: applyPatches(collection, e.inverse), rev: rev + 1, ...flags() })
  },
  redo() {
    const e = future.pop()
    if (!e) return
    past.push(e)
    const { collection, rev } = get()
    set({ collection: applyPatches(collection, e.patches), rev: rev + 1, ...flags() })
  },
  mark: () => past.length,
  squash(mark) {
    if (past.length - mark < 2) return
    const run = past.splice(mark)
    const patches = run.flatMap((e) => e.patches)
    const inverse = run.reverse().flatMap((e) => e.inverse)
    past.push({ patches, inverse })
    set(flags())
  },
  rollback(mark) {
    if (past.length <= mark) return
    const run = past.splice(mark)
    const { collection, rev } = get()
    const back = run.reverse().flatMap((e) => e.inverse)
    set({ collection: applyPatches(collection, back), rev: rev + 1, ...flags() })
  },
  select: (sel) => set((s) => ({ selection: { ...s.selection, ...sel } })),
  setStatus: (status, message = '') => set({ status, statusMessage: message }),
  setLoading(loading) {
    if (!loading) told = false
    set({ loading })
  },
  setOpenFailed(openFailed) {
    if (!openFailed) told = false
    set({ openFailed })
  },
}))

/** The source has not opened (loading, or failed with no copy): nothing shows or edits until it does. */
export const useBlocked = () => useLibrary((s) => s.loading || s.openFailed)
export const BLOCKED = 'Available once your library has opened'
