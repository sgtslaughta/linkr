import { create } from 'zustand'

export type DialogId = 'import' | 'export' | 'duplicates' | 'autogroup' | 'settings' | 'keyboard'

export interface UiState {
  /** The one open dialog behind the Library menu, palette and Settings, if any. */
  dialog: { id: DialogId; arg?: unknown } | null
  openDialog(id: DialogId, arg?: unknown): void
  closeDialog(): void
}

export const useUi = create<UiState>()((set) => ({
  dialog: null,
  openDialog: (id, arg) => set({ dialog: { id, arg } }),
  closeDialog: () => set({ dialog: null }),
}))
