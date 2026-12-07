import { create } from 'zustand'
import { syncHelpHash } from '../ui/help/helpHash'

export type DialogId = 'import' | 'export' | 'duplicates' | 'autogroup' | 'settings' | 'keyboard'

export interface UiState {
  /** The one open dialog behind the Library menu, palette and Settings, if any. */
  dialog: { id: DialogId; arg?: unknown } | null
  openDialog(id: DialogId, arg?: unknown): void
  closeDialog(): void
  /** The docked help panel: open, and the topic it shows (null: the search results). */
  help: { open: boolean; topicId: string | null }
  /** Open the panel on a topic, or on the results with no id. */
  openHelp(topicId?: string): void
  closeHelp(): void
}

export const useUi = create<UiState>()((set) => ({
  dialog: null,
  openDialog: (id, arg) => set({ dialog: { id, arg } }),
  closeDialog: () => set({ dialog: null }),
  help: { open: false, topicId: null },
  openHelp: (topicId) => {
    syncHelpHash(topicId ?? null)
    set({ help: { open: true, topicId: topicId ?? null } })
  },
  closeHelp: () => {
    syncHelpHash(null)
    set({ help: { open: false, topicId: null } })
  },
}))
