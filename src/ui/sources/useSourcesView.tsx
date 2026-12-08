import { useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { useSources } from '../../storage/connect'
import type { SourceConfig } from '../../storage/types'
import { AsideCopies } from './AsideCopies'
import { CheckPanel, SyncPanel } from './Panels'
import { SourceList } from './SourceList'
import { useDiscard } from './useDiscard'
import { Wizard } from './Wizard'
import { Tooltip } from '../tooltip/Tooltip'

type View = { mode: 'list' } | { mode: 'add' } | { mode: 'check' | 'sync'; s: SourceConfig }

const TITLE = (v: View) => (v.mode === 'list' ? 'Sources' : v.mode === 'add' ? 'Add a source' : v.mode === 'check' ? `Check ${v.s.name}` : `Sync settings: ${v.s.name}`)

/**
 * The saved sources (list, check, sync settings) and "Add a source" (the setup wizard): one content for the Sources
 * dialog and Settings → Storage. `onClose` closes the surface it sits in; `requestClose` asks first when the wizard holds input.
 */
export function useSourcesView(start: 'list' | 'add', onClose: () => void) {
  const [view, setView] = useState<View>({ mode: start })
  const { touched, guard, confirm, reset } = useDiscard()
  const fresh = useSources((s) => s.sample || !s.activeId)
  const close = () => {
    reset()
    setView({ mode: 'list' })
    onClose()
  }
  const toList = () => guard(() => (reset(), setView({ mode: 'list' })))
  const body = (
    <>
      {(view.mode === 'check' || view.mode === 'sync') && (
        <Tooltip label="Back to the list of sources">
          <button type="button" className="btn wz-back" onClick={toList}>
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
            All sources
          </button>
        </Tooltip>
      )}
      {view.mode === 'list' && (
        <>
          <SourceList onDone={close} onPanel={setView} />
          <AsideCopies />
          <div className="form-acts src-add">
            <Tooltip label="Set up a new place for the library, step by step">
              <button type="button" className="btn pri" onClick={() => setView({ mode: 'add' })}>
                <Plus size={16} strokeWidth={1.5} aria-hidden />
                Add a source
              </button>
            </Tooltip>
          </div>
        </>
      )}
      {view.mode === 'add' && <Wizard fresh={fresh} touchedRef={touched} onDone={close} onExit={{ tip: 'Back to the list of sources', run: toList }} />}
      {view.mode === 'check' && <CheckPanel s={view.s} />}
      {view.mode === 'sync' && <SyncPanel s={view.s} onDone={() => setView({ mode: 'list' })} />}
    </>
  )
  return {
    title: TITLE(view),
    /** On the list (not inside the wizard or a source's panel). */
    listing: view.mode === 'list',
    body,
    /** The "Discard this source?" confirm, rendered beside the surface. */
    confirm,
    /** Close the surface; a touched wizard asks first. */
    requestClose: () => (view.mode === 'add' ? guard(close) : close()),
    /** Leave for elsewhere in the same surface (another Settings section): a touched wizard asks first. */
    leave: (go: () => void) => guard(() => (reset(), setView({ mode: 'list' }), go())),
    /** Back to the list, dropping any input: only once the surface is already gone (it closed some other way). */
    reset: () => (reset(), setView({ mode: 'list' })),
  }
}
