import { create } from 'zustand'
import type { Id } from '../model/types'

/**
 * A group's appearance while its form is open (R7): shown in place of group.theme, never in the library.
 * Nothing is written, saved or added to the undo history until the form's Save.
 */
export interface GroupPreview {
  groupId: Id | null
  theme?: unknown
}

export const useGroupPreview = create<GroupPreview>(() => ({ groupId: null }))

export const clearGroupPreview = () => useGroupPreview.setState({ groupId: null, theme: undefined })
