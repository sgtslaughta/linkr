import { create } from 'zustand'
import { navigate } from '../app/route'

export type DialogId =
  | 'sources' | 'import' | 'export' | 'duplicates' | 'passphrase' | 'conflict' | 'appearance' | 'settings'
  | 'autogroup' | 'move-to' | 'link-form' | 'group-form' | 'palette' | 'popup-guide' | 'open-tabs-confirm'

export interface UiState {
  /** The one open library dialog, if any. */
  dialog: { id: DialogId; arg?: unknown } | null
  help: { open: boolean; topicId: string | null }
  openDialog(id: DialogId, arg?: unknown): void
  closeDialog(): void
  /** Show the help page, at a topic when given (`#/help/<id>`). */
  openHelp(topicId?: string): void
  closeHelp(): void
}

export const useUi = create<UiState>()((set) => ({
  dialog: null,
  help: { open: false, topicId: null },
  openDialog: (id, arg) => set({ dialog: { id, arg } }),
  closeDialog: () => set({ dialog: null }),
  openHelp: (topicId) => {
    set({ help: { open: true, topicId: topicId ?? null } })
    navigate(topicId ? `#/help/${topicId}` : '#/help')
  },
  closeHelp: () => set({ help: { open: false, topicId: null } }),
}))
