import { useCallback, useMemo, useState } from 'react'
import { produce } from 'immer'
import type { Id } from '../../model/types'
import { useLibrary } from '../../store/library'
import { effectiveView, rememberView, routeView, type ViewId } from '../../views/registry'

/**
 * The view for a group (or the library with none): the stored choice, else cards.
 * Choosing writes one store.edit (one undo step); a read-only library keeps the choice
 * for this session only, so it is never marked dirty.
 */
export function useViewMode(groupId: Id | null) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const [session, setSession] = useState<[Id | null, ViewId][]>([])
  const view = useMemo(() => {
    const c = session.length ? produce(collection, (d) => void session.forEach(([g, v]) => rememberView(d, g, v))) : collection
    return effectiveView(c, groupId)
  }, [collection, session, groupId])
  const choose = useCallback(
    (v: ViewId) => {
      if (readOnly) setSession((s) => [...s, [groupId, v]])
      else useLibrary.getState().edit((d) => rememberView(d, groupId, v))
    },
    [readOnly, groupId],
  )
  return { view, shown: routeView(view), choose }
}
