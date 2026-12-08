import { useCallback } from 'react'
import { useLibrary } from '../../store/library'
import { effectiveView, isViewId, rememberView, routeView, type ViewId } from '../../views/registry'
import { currentLib, setViewPrefs, useCurrentPrefs } from '../../views/viewPrefs'

/**
 * The library-wide view: the stored choice, else cards. Choosing writes one store.edit (one undo step) and
 * clears older per-group views; a read-only library keeps the choice on this device (viewPrefs) and is never
 * marked dirty.
 */
export function useViewMode() {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const prefs = useCurrentPrefs()
  const view: ViewId = readOnly && isViewId(prefs.view) ? prefs.view : effectiveView(collection)
  const choose = useCallback((v: ViewId) => {
    if (useLibrary.getState().readOnly) setViewPrefs(currentLib(), { view: v })
    else useLibrary.getState().edit((d) => rememberView(d, v))
  }, [])
  return { view, shown: routeView(view), choose }
}
