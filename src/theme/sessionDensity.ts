import { create } from 'zustand'
import { useLibrary } from '../store/library'
import type { Layout } from './types'

/** A read-only library can't store density: the choice lives here, for this session, over the resolved theme. */
export const useSessionDensity = create<{ density: Layout['density'] | null }>(() => ({ density: null }))

// Another library loading (a load keeps `rev`) drops it, as tableState's session copy.
useLibrary.subscribe((s, prev) => {
  if (s.collection !== prev.collection && s.rev === prev.rev) useSessionDensity.setState({ density: null })
})
