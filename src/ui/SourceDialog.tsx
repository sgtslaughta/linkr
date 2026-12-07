import { useState } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { useSources } from '../storage/connect'
import type { SourceConfig } from '../storage/types'
import { Dialog } from './kit/Dialog'
import { AsideCopies } from './sources/AsideCopies'
import { CheckPanel, SyncPanel } from './sources/Panels'
import { SourceList } from './sources/SourceList'
import { useDiscard } from './sources/useDiscard'
import { Wizard } from './sources/Wizard'
import { Tooltip } from './tooltip/Tooltip'

type View = { mode: 'list' } | { mode: 'add' } | { mode: 'check' | 'sync'; s: SourceConfig }

const TITLE = (v: View) => (v.mode === 'list' ? 'Sources' : v.mode === 'add' ? 'Add a source' : v.mode === 'check' ? `Check ${v.s.name}` : `Sync settings: ${v.s.name}`)

/** Saved sources (manage view), and "Add a source": the setup wizard in the same dialog. */
export function SourceDialog({ open, start = 'list', onClose }: { open: boolean; start?: 'list' | 'add'; onClose(): void }) {
  const [view, setView] = useState<View>({ mode: start })
  const { touched, guard, confirm, reset } = useDiscard()
  const fresh = useSources((s) => s.sample || !s.activeId)
  const close = () => {
    reset()
    setView({ mode: 'list' })
    onClose()
  }
  const toList = () => guard(() => (reset(), setView({ mode: 'list' })))
  return (
    <>
      <Dialog open={open} wide title={TITLE(view)} onClose={() => (view.mode === 'add' ? guard(close) : close())}>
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
      </Dialog>
      {confirm}
    </>
  )
}
